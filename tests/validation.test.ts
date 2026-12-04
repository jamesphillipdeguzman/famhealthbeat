import { describe, expect, it } from 'vitest';
import {
  cloudinaryConfirmSchema,
  cloudinarySignSchema,
  createMemberSchema,
  createRecordSchema,
  importPayloadSchema,
  MAX_IMAGE_SIZE_BYTES,
} from '../lib/validation';

const VALID_UUID = '11111111-1111-4111-8111-111111111111';

describe('Zod Input Validation (lib/validation.ts)', () => {
  it('validates family member creation payloads', () => {
    const ok = createMemberSchema.safeParse({
      name: 'Maya Rivera',
      relationship: 'Daughter',
      birth_date: '2018-05-12',
      blood_type: 'O+',
      allergies: 'Peanuts',
    });
    expect(ok.success).toBe(true);

    const bad = createMemberSchema.safeParse({
      name: '',
      birth_date: '05/12/2018',
    });
    expect(bad.success).toBe(false);
  });

  it('enforces record type and status enums on health records', () => {
    const ok = createRecordSchema.safeParse({
      member_id: VALID_UUID,
      condition_or_title: 'Annual Checkup',
      record_type: 'Consultation',
      consultation_date: '2026-11-01',
      status: 'Active',
    });
    expect(ok.success).toBe(true);

    const badType = createRecordSchema.safeParse({
      member_id: VALID_UUID,
      condition_or_title: 'Annual Checkup',
      record_type: 'Surgery',
      consultation_date: '2026-11-01',
    });
    expect(badType.success).toBe(false);
  });

  it('enforces Cloudinary MIME types, 10MB max size, and private folder prefix', () => {
    const okSign = cloudinarySignSchema.safeParse({
      record_id: VALID_UUID,
      mime_type: 'image/jpeg',
      file_size: 1024 * 500,
    });
    expect(okSign.success).toBe(true);

    const badMime = cloudinarySignSchema.safeParse({
      record_id: VALID_UUID,
      mime_type: 'application/pdf',
      file_size: 1024,
    });
    expect(badMime.success).toBe(false);

    const tooLarge = cloudinarySignSchema.safeParse({
      record_id: VALID_UUID,
      mime_type: 'image/png',
      file_size: MAX_IMAGE_SIZE_BYTES + 1,
    });
    expect(tooLarge.success).toBe(false);

    const badPublicId = cloudinaryConfirmSchema.safeParse({
      record_id: VALID_UUID,
      cloudinary_public_id: 'public-folder/hacked',
    });
    expect(badPublicId.success).toBe(false);
  });

  it('validates bulk import batches', () => {
    const ok = importPayloadSchema.safeParse({
      member_id: VALID_UUID,
      records: [
        {
          condition_or_title: 'Flu Shot',
          record_type: 'Vaccination',
          consultation_date: '2026-10-15',
        },
      ],
    });
    expect(ok.success).toBe(true);
  });
});
