# FamHealthBeat — Deployment, Setup & Security Guide

## 1. Secret Generation

Run the following commands to generate cryptographically strong secrets:

```bash
# BETTER_AUTH_SECRET (32 bytes base64)
openssl rand -base64 32

# ENCRYPTION_SECRET_KEY (32 bytes hex = 64 characters)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Environment Variables (Vercel vs Local)

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel + Local | Neon PostgreSQL pooled connection string (`?sslmode=require`) |
| `BETTER_AUTH_SECRET` | Vercel + Local | Better Auth session signing key |
| `BETTER_AUTH_URL` | Vercel (`https://famhealthbeat.vercel.app`) / Local (`http://localhost:3000`) | Canonical auth base URL |
| `ALLOWED_EMAILS` | Vercel + Local | Comma-separated allowlisted family emails |
| `ENCRYPTION_SECRET_KEY` | Vercel + Local | 32-byte AES-256-GCM key for medical notes |
| `ENCRYPTION_KEY_PREVIOUS` | Vercel + Local (optional) | Previous key during zero-downtime key rotation |
| `CLOUDINARY_CLOUD_NAME` | Vercel + Local | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Vercel + Local | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Vercel + Local | Cloudinary API secret (never exposed to browser) |
| `ALLOW_INITIAL_SIGNUP` | Vercel + Local | Set `true` only while creating initial family accounts, then set `false` |

> **Rule:** Never prefix any secret with `VITE_`.

## 3. Neon PostgreSQL Setup

1. Create a Neon project and database.
2. Copy the connection string into `DATABASE_URL`.
3. Run the initial migration against your Neon database:
   ```bash
   psql "$DATABASE_URL" -f db/migrations/001_initial_schema.sql
   ```

## 4. Cloudinary Private Storage Setup

1. Create a Cloudinary account.
2. In **Settings → Security**, ensure **Strict Transformations** / authenticated delivery is enabled.
3. All FamHealthBeat uploads are signed server-side with `type: "authenticated"` inside the `famhealthbeat-private/` folder. Public delivery URLs are never generated or stored.

## 5. Initial Family Account Bootstrapping

1. Set `ALLOWED_EMAILS=parent1@example.com,parent2@example.com` and `ALLOW_INITIAL_SIGNUP=true` temporarily.
2. Create the initial family user(s) via `POST /api/auth/sign-up/email` (e.g. using `curl` with your allowlisted email and a 10+ character password).
3. Immediately set `ALLOW_INITIAL_SIGNUP=false` in Vercel and redeploy. Public registration is now permanently blocked.
4. Log in to FamHealthBeat and enable TOTP 2FA under **Settings → 2FA Security**.

## 6. Encryption Key Rotation Strategy

1. Generate a new 32-byte key (`NEW_KEY`).
2. Set `ENCRYPTION_KEY_PREVIOUS=<OLD_KEY>` and `ENCRYPTION_SECRET_KEY=<NEW_KEY>` in Vercel.
3. `lib/crypto.ts` will encrypt all new/updated records with `<NEW_KEY>` while seamlessly decrypting `v1` records encrypted with `<OLD_KEY>`.
4. Run a one-off re-encryption script over `health_records` to re-encrypt rows under `<NEW_KEY>`, then remove `ENCRYPTION_KEY_PREVIOUS`.

## 7. API Reference

- `ALL /api/auth/*` — Better Auth (email/password, TOTP 2FA, session cookies)
- `GET /api/me` — Current authenticated user and family workspace
- `GET, POST /api/members` — List or create family members
- `GET, PUT, DELETE /api/members/[id]` — Read, update, or remove a family member
- `GET, POST /api/records` — List (with authorized decrypted search/filters) or create encrypted medical records
- `GET, PUT, DELETE /api/records/[id]` — Read, update, or delete an encrypted medical record
- `POST /api/cloudinary/sign` — Issue short-lived signed upload params (`famhealthbeat-private`, `authenticated`)
- `POST /api/cloudinary/confirm` — Register uploaded private attachment in Neon
- `POST /api/cloudinary/url` — Issue 15-minute expiring authenticated image URL
- `DELETE /api/cloudinary/delete` — Verify ownership, delete from Cloudinary, and remove DB row
- `POST /api/import` — Transactional CSV/JSON medical record import with encryption & deduplication
