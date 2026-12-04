import { z } from 'zod';

export const RECORD_TYPES = [
  'Illness',
  'Consultation',
  'Lab Result',
  'Vaccination',
  'Medication',
] as const;

export const RECORD_STATUSES = ['Active', 'Resolved', 'Ongoing'] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const uuidSchema = z.string().uuid('Invalid UUID identifier');

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid calendar date');

const optionalDateSchema = z
  .union([isoDateSchema, z.literal(''), z.null(), z.undefined()])
  .transform((val) => (val === '' || val === undefined ? null : val));

const optionalShortText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null(), z.undefined()])
    .transform((val) => (!val ? null : val));

const optionalMedicalText = z
  .union([z.string().trim().max(15000), z.null(), z.undefined()])
  .transform((val) => (!val ? null : val));

export const createMemberSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  relationship: optionalShortText(60),
  birth_date: optionalDateSchema,
  blood_type: z
    .union([
      z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']),
      z.literal(''),
      z.null(),
      z.undefined(),
    ])
    .transform((v) => (!v ? null : v)),
  allergies: optionalShortText(1000),
  notes: optionalShortText(2000),
  avatar_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color')
    .optional()
    .default('#0284c7'),
});

export const updateMemberSchema = createMemberSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  'At least one field must be provided for update'
);

export const createRecordSchema = z.object({
  member_id: uuidSchema,
  condition_or_title: z
    .string()
    .trim()
    .min(1, 'Condition or title is required')
    .max(200),
  record_type: z.enum(RECORD_TYPES),
  consultation_date: isoDateSchema,
  follow_up_date: optionalDateSchema,
  doctor_name: optionalShortText(120),
  clinic_or_hospital: optionalShortText(160),
  symptoms: optionalMedicalText,
  diagnosis_and_notes: optionalMedicalText,
  medications: optionalMedicalText,
  status: z.enum(RECORD_STATUSES).default('Active'),
});

export const updateRecordSchema = createRecordSchema
  .omit({ member_id: true })
  .partial()
  .extend({
    member_id: uuidSchema.optional(),
  })
  .refine(
    (obj) => Object.keys(obj).length > 0,
    'At least one field must be provided for update'
  );

export const recordsQuerySchema = z.object({
  member_id: uuidSchema.optional(),
  record_type: z.enum(RECORD_TYPES).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
});

export const cloudinarySignSchema = z.object({
  record_id: uuidSchema,
  mime_type: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  file_size: z
    .number()
    .int()
    .positive()
    .max(MAX_IMAGE_SIZE_BYTES, 'File exceeds 10 MB limit'),
  caption: optionalShortText(200),
});

export const cloudinaryConfirmSchema = z.object({
  record_id: uuidSchema,
  cloudinary_public_id: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(
      /^famhealthbeat-private\/[0-9a-f-]+$/,
      'Invalid Cloudinary public ID format'
    ),
  format: z.enum(['jpg', 'jpeg', 'png', 'webp']).optional(),
  caption: optionalShortText(200),
});

export const cloudinaryUrlSchema = z.object({
  attachment_id: uuidSchema,
});

export const cloudinaryDeleteSchema = z.object({
  attachment_id: uuidSchema,
});

export const importRecordRowSchema = z.object({
  condition_or_title: z.string().trim().min(1).max(200),
  record_type: z.enum(RECORD_TYPES),
  consultation_date: isoDateSchema,
  follow_up_date: optionalDateSchema,
  doctor_name: optionalShortText(120),
  clinic_or_hospital: optionalShortText(160),
  symptoms: optionalMedicalText,
  diagnosis_and_notes: optionalMedicalText,
  medications: optionalMedicalText,
  status: z.enum(RECORD_STATUSES).optional().default('Active'),
});

export const importPayloadSchema = z.object({
  member_id: uuidSchema,
  records: z
    .array(importRecordRowSchema)
    .min(1, 'At least one record is required')
    .max(500, 'Maximum 500 records per import batch'),
});
