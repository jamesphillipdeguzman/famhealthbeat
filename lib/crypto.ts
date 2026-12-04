import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit recommended IV for AES-GCM
const AUTH_TAG_LENGTH = 16; // 128-bit authentication tag
const CURRENT_VERSION = 'v1';

/**
 * Safe error class that never exposes cryptographic details, keys, or ciphertext.
 */
export class EncryptionError extends Error {
  constructor(message = 'Cryptographic operation failed') {
    super(message);
    this.name = 'EncryptionError';
  }
}

/**
 * Parses and validates a 32-byte key from a 64-char hex or 44-char base64 string.
 */
export function parseEncryptionKey(rawKey: string | undefined): Buffer {
  if (!rawKey || typeof rawKey !== 'string') {
    throw new EncryptionError('Encryption key is not configured');
  }

  const trimmed = rawKey.trim();

  // 64 hex chars = 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  // Base64 encoded 32 bytes (typically 44 chars with '=' padding)
  const base64Buf = Buffer.from(trimmed, 'base64');
  if (base64Buf.length === 32 && base64Buf.toString('base64') === trimmed) {
    return base64Buf;
  }

  throw new EncryptionError('Invalid encryption key format or length');
}

function getPrimaryKey(): Buffer {
  return parseEncryptionKey(process.env.ENCRYPTION_SECRET_KEY);
}

function getPreviousKey(): Buffer | null {
  const prev = process.env.ENCRYPTION_KEY_PREVIOUS;
  if (!prev || !prev.trim()) return null;
  return parseEncryptionKey(prev);
}

/**
 * Encrypts a sensitive medical text field using AES-256-GCM with a unique 12-byte random IV.
 * Output format: `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 */
export function encryptField(
  plaintext: string | null | undefined,
  keyOverride?: Buffer
): string | null {
  if (plaintext === null || plaintext === undefined || plaintext === '') {
    return null;
  }

  try {
    const key = keyOverride ?? getPrimaryKey();
    if (key.length !== 32) {
      throw new EncryptionError('Invalid encryption key length');
    }

    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });

    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return [
      CURRENT_VERSION,
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  } catch (err) {
    if (err instanceof EncryptionError) throw err;
    throw new EncryptionError('Failed to encrypt sensitive field');
  }
}

function decryptWithKey(
  iv: Buffer,
  authTag: Buffer,
  ciphertext: Buffer,
  key: Buffer
): string {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Decrypts a versioned AES-256-GCM payload (`v1:<iv>:<tag>:<ciphertext>`).
 * Supports fallback to ENCRYPTION_KEY_PREVIOUS during zero-downtime key rotation.
 */
export function decryptField(
  payload: string | null | undefined,
  keyOverride?: Buffer
): string | null {
  if (payload === null || payload === undefined || payload === '') {
    return null;
  }

  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== CURRENT_VERSION) {
    throw new EncryptionError('Malformed encrypted payload');
  }

  const [, ivB64, tagB64, dataB64] = parts;
  let iv: Buffer;
  let authTag: Buffer;
  let ciphertext: Buffer;

  try {
    iv = Buffer.from(ivB64, 'base64');
    authTag = Buffer.from(tagB64, 'base64');
    ciphertext = Buffer.from(dataB64, 'base64');
  } catch {
    throw new EncryptionError('Malformed encrypted payload encoding');
  }

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new EncryptionError('Invalid encrypted payload parameters');
  }

  const primaryKey = keyOverride ?? getPrimaryKey();
  try {
    return decryptWithKey(iv, authTag, ciphertext, primaryKey);
  } catch {
    if (!keyOverride) {
      const prevKey = getPreviousKey();
      if (prevKey) {
        try {
          return decryptWithKey(iv, authTag, ciphertext, prevKey);
        } catch {
          // Fall through to safe error
        }
      }
    }
    throw new EncryptionError('Unable to decrypt or verify integrity of data');
  }
}
