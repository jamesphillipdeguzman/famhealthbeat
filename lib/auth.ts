import { betterAuth } from 'better-auth';
import { twoFactor } from 'better-auth/plugins';
import { APIError } from 'better-auth/api';
import { getPool } from './db.js';
import {
  isEmailAllowlisted,
  isInitialSignupEnabled,
  normalizeEmail,
} from './allowlist.js';

const isProd = process.env.NODE_ENV === 'production';

export const auth = betterAuth({
  database: getPool(),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:5173',
  trustedOrigins: [
    'https://famhealthbeat.vercel.app',
    'http://localhost:5173',
    'http://localhost:3000',
  ],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 12, // 12 hours server-side session expiration
    updateAge: 60 * 30, // Refresh session expiry every 30 minutes of active use
    cookieCache: {
      enabled: false, // Always validate against Neon DB so revocation is immediate
    },
  },
  advanced: {
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'strict',
      secure: isProd,
      path: '/',
    },
  },
  plugins: [
    twoFactor({
      issuer: 'FamHealthBeat',
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const email = normalizeEmail(user.email);
          if (!isEmailAllowlisted(email)) {
            throw new APIError('FORBIDDEN', {
              message: 'This email address is not authorized for FamHealthBeat.',
            });
          }

          const pool = getPool();
          const { rows } = await pool.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count FROM "user"`
          );
          const existingCount = Number.parseInt(rows[0]?.count ?? '0', 10);

          if (existingCount > 0 && !isInitialSignupEnabled()) {
            throw new APIError('FORBIDDEN', {
              message: 'Public registration is disabled for this private family workspace.',
            });
          }

          return {
            data: {
              ...user,
              email,
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const pool = getPool();
          const { rows } = await pool.query<{ email: string }>(
            `SELECT email FROM "user" WHERE id = $1`,
            [session.userId]
          );
          const email = rows[0]?.email;
          if (!isEmailAllowlisted(email)) {
            throw new APIError('FORBIDDEN', {
              message: 'Account is no longer on the family allowlist.',
            });
          }
          return { data: session };
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
