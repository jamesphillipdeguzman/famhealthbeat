-- ============================================================================
-- FamHealthBeat Initial PostgreSQL Schema (Neon PostgreSQL)
-- ============================================================================
-- Includes:
--   1. Better Auth tables (user, session, account, verification, twoFactor)
--   2. Family workspace isolation (families, family_users)
--   3. Core medical tables (family_members, health_records, record_attachments)
--   4. Security tables (audit_logs, rate_limits)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Better Auth Core & Two-Factor Authentication Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "twoFactorEnabled" BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS "session" (
  id TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_session_user_id ON "session"("userId");
CREATE INDEX IF NOT EXISTS idx_session_token ON "session"(token);
CREATE INDEX IF NOT EXISTS idx_session_expires_at ON "session"("expiresAt");

CREATE TABLE IF NOT EXISTS "account" (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_user_id ON "account"("userId");

CREATE TABLE IF NOT EXISTS "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_identifier ON "verification"(identifier);

CREATE TABLE IF NOT EXISTS "twoFactor" (
  id TEXT PRIMARY KEY,
  secret TEXT NOT NULL,
  "backupCodes" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_two_factor_user_id ON "twoFactor"("userId");

-- ----------------------------------------------------------------------------
-- 2. Family Workspace & Ownership Isolation
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'My Family',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS family_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (family_id, user_email)
);

CREATE INDEX IF NOT EXISTS idx_family_users_email ON family_users(LOWER(user_email));

-- ----------------------------------------------------------------------------
-- 3. Family Members
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  birth_date DATE,
  blood_type TEXT,
  allergies TEXT,
  notes TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#0284c7',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_members_family_id ON family_members(family_id);

-- ----------------------------------------------------------------------------
-- 4. Health Records (Sensitive fields stored as AES-256-GCM ciphertext)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS health_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  condition_or_title TEXT NOT NULL,
  record_type TEXT NOT NULL CHECK (
    record_type IN ('Illness', 'Consultation', 'Lab Result', 'Vaccination', 'Medication')
  ),
  consultation_date DATE NOT NULL,
  follow_up_date DATE,
  doctor_name TEXT,
  clinic_or_hospital TEXT,
  symptoms_encrypted TEXT,
  diagnosis_notes_encrypted TEXT,
  medications_encrypted TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Resolved', 'Ongoing')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_health_records_family_id ON health_records(family_id);
CREATE INDEX IF NOT EXISTS idx_health_records_member_id ON health_records(member_id);
CREATE INDEX IF NOT EXISTS idx_health_records_consultation_date ON health_records(consultation_date DESC);
CREATE INDEX IF NOT EXISTS idx_health_records_follow_up_date ON health_records(follow_up_date) WHERE follow_up_date IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 5. Record Attachments (Private Cloudinary Authenticated Assets Only)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS record_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  record_id UUID NOT NULL REFERENCES health_records(id) ON DELETE CASCADE,
  cloudinary_public_id TEXT NOT NULL UNIQUE,
  resource_type TEXT NOT NULL DEFAULT 'image',
  format TEXT,
  caption TEXT,
  deletion_status TEXT NOT NULL DEFAULT 'active' CHECK (
    deletion_status IN ('active', 'pending_cleanup', 'deleted')
  ),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_record_attachments_record_id ON record_attachments(record_id);
CREATE INDEX IF NOT EXISTS idx_record_attachments_family_id ON record_attachments(family_id);

-- ----------------------------------------------------------------------------
-- 6. Audit Logs (Never store plaintext medical data, tokens, or secrets)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID REFERENCES families(id) ON DELETE SET NULL,
  user_email TEXT,
  action TEXT NOT NULL,
  target_id TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_email ON audit_logs(LOWER(user_email));

-- ----------------------------------------------------------------------------
-- 7. Serverless Persistent Rate Limiting
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON rate_limits(window_start);
