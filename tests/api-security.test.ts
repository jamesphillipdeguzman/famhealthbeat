import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';

// Mock Better Auth session & DB before importing handlers
const mockGetSession = vi.fn();
const mockQuery = vi.fn();

vi.mock('../lib/auth.js', () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock('../lib/db.js', () => ({
  getPool: () => ({
    query: (...args: unknown[]) => mockQuery(...args),
  }),
  withTransaction: vi.fn(),
}));

import membersHandler from '../api/members/index';
import memberByIdHandler from '../api/members/[id]';
import recordsHandler from '../api/records/index';
import recordByIdHandler from '../api/records/[id]';
import cloudinarySignHandler from '../api/cloudinary/sign';
import cloudinaryUrlHandler from '../api/cloudinary/url';
import cloudinaryDeleteHandler from '../api/cloudinary/delete';

function createMockReq(
  method: string,
  body: unknown = {},
  query: Record<string, string> = {}
): VercelRequest {
  return {
    method,
    headers: {},
    body,
    query,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as VercelRequest;
}

function createMockRes() {
  const res: Partial<VercelResponse> & {
    statusCode: number;
    jsonBody: unknown;
    headers: Record<string, string>;
  } = {
    statusCode: 200,
    jsonBody: null,
    headers: {},
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this as VercelResponse;
    },
    status(code: number) {
      this.statusCode = code;
      return this as VercelResponse;
    },
    json(payload: unknown) {
      this.jsonBody = payload;
      return this as VercelResponse;
    },
  };
  return res as unknown as VercelResponse & { statusCode: number; jsonBody: unknown };
}

describe('Zero-Trust API Authorization & Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ALLOWED_EMAILS = 'parent@family.org';
  });

  it('rejects unauthenticated requests across all protected endpoints with HTTP 401', async () => {
    mockGetSession.mockResolvedValue(null);

    const endpoints: Array<{
      fn: (req: VercelRequest, res: VercelResponse) => Promise<unknown>;
      method: string;
      query?: Record<string, string>;
    }> = [
      { fn: membersHandler, method: 'GET' },
      { fn: memberByIdHandler, method: 'GET', query: { id: '11111111-1111-4111-8111-111111111111' } },
      { fn: recordsHandler, method: 'GET' },
      { fn: recordByIdHandler, method: 'GET', query: { id: '11111111-1111-4111-8111-111111111111' } },
      { fn: cloudinarySignHandler, method: 'POST' },
      { fn: cloudinaryUrlHandler, method: 'POST' },
      { fn: cloudinaryDeleteHandler, method: 'DELETE' },
    ];

    for (const ep of endpoints) {
      const req = createMockReq(ep.method, {}, ep.query);
      const res = createMockRes();
      await ep.fn(req, res);
      expect(res.statusCode).toBe(401);
    }
  });

  it('rejects non-allowlisted authenticated user with HTTP 403', async () => {
    mockGetSession.mockResolvedValue({
      session: { id: 's1' },
      user: { id: 'u1', email: 'intruder@evil.com', name: 'Intruder' },
    });

    const req = createMockReq('GET');
    const res = createMockRes();
    await recordsHandler(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('prevents cross-family UUID access on records and attachments', async () => {
    mockGetSession.mockResolvedValue({
      session: { id: 's1' },
      user: { id: 'u1', email: 'parent@family.org', name: 'Parent' },
    });

    // Rate limit check -> allowed, family lookup -> family A, record lookup -> empty (belongs to family B)
    mockQuery
      .mockResolvedValueOnce({ rows: [{ count: 1, window_start: new Date() }] }) // checkApiRateLimit
      .mockResolvedValueOnce({
        rows: [{ family_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Family A' }],
      }) // resolveAuthorizedFamily
      .mockResolvedValueOnce({ rows: [] }); // record not in Family A

    const req = createMockReq(
      'GET',
      {},
      { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }
    );
    const res = createMockRes();
    await recordByIdHandler(req, res);

    expect(res.statusCode).toBe(404);
  });
});
