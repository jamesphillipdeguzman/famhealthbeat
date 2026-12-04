import crypto from 'node:crypto';
import { describe, expect, it, afterEach } from 'vitest';
import {
  decryptField,
  encryptField,
  EncryptionError,
  parseEncryptionKey,
} from '../lib/crypto';

const TEST_KEY_HEX = crypto.randomBytes(32).toString('hex');
const ALT_KEY_HEX = crypto.randomBytes(32).toString('hex');

describe('Field-Level AES-256-GCM Encryption (lib/crypto.ts)', () => {
  const originalKey = process.env.ENCRYPTION_SECRET_KEY;
  const originalPrevKey = process.env.ENCRYPTION_KEY_PREVIOUS;

  afterEach(() => {
    process.env.ENCRYPTION_SECRET_KEY = originalKey;
    process.env.ENCRYPTION_KEY_PREVIOUS = originalPrevKey;
  });

  it('encrypts and decrypts sensitive medical text accurately', () => {
    process.env.ENCRYPTION_SECRET_KEY = TEST_KEY_HEX;
    const plaintext = 'Amoxicillin 500mg TID x 7 days; fever 38.5C';

    const encrypted = encryptField(plaintext);
    expect(encrypted).not.toBeNull();
    expect(encrypted).not.toContain(plaintext);
    expect(encrypted!.startsWith('v1:')).toBe(true);

    const decrypted = decryptField(encrypted);
    expect(decrypted).toBe(plaintext);
  });

  it('generates a unique 12-byte IV on every encryption call', () => {
    process.env.ENCRYPTION_SECRET_KEY = TEST_KEY_HEX;
    const plaintext = 'Identical medical note';

    const enc1 = encryptField(plaintext)!;
    const enc2 = encryptField(plaintext)!;

    expect(enc1).not.toBe(enc2);
    const iv1 = enc1.split(':')[1];
    const iv2 = enc2.split(':')[1];
    expect(iv1).not.toBe(iv2);
    expect(Buffer.from(iv1, 'base64').length).toBe(12);
  });

  it('detects tampering with ciphertext or auth tag', () => {
    process.env.ENCRYPTION_SECRET_KEY = TEST_KEY_HEX;
    const encrypted = encryptField('Confidential diagnosis')!;
    const parts = encrypted.split(':');

    // Flip a byte in the ciphertext
    const cipherBuf = Buffer.from(parts[3], 'base64');
    cipherBuf[0] = cipherBuf[0] ^ 0xff;
    const tamperedCipher = [parts[0], parts[1], parts[2], cipherBuf.toString('base64')].join(':');

    expect(() => decryptField(tamperedCipher)).toThrow(EncryptionError);

    // Flip a byte in the auth tag
    const tagBuf = Buffer.from(parts[2], 'base64');
    tagBuf[0] = tagBuf[0] ^ 0xff;
    const tamperedTag = [parts[0], parts[1], tagBuf.toString('base64'), parts[3]].join(':');

    expect(() => decryptField(tamperedTag)).toThrow(EncryptionError);
  });

  it('rejects missing or invalid encryption keys', () => {
    expect(() => parseEncryptionKey(undefined)).toThrow(EncryptionError);
    expect(() => parseEncryptionKey('too-short')).toThrow(EncryptionError);
    expect(() => parseEncryptionKey('z'.repeat(64))).toThrow(EncryptionError);

    process.env.ENCRYPTION_SECRET_KEY = 'invalid';
    expect(() => encryptField('test')).toThrow(EncryptionError);
  });

  it('handles null, undefined, and empty strings safely', () => {
    process.env.ENCRYPTION_SECRET_KEY = TEST_KEY_HEX;
    expect(encryptField(null)).toBeNull();
    expect(encryptField(undefined)).toBeNull();
    expect(encryptField('')).toBeNull();
    expect(decryptField(null)).toBeNull();
    expect(decryptField(undefined)).toBeNull();
    expect(decryptField('')).toBeNull();
  });

  it('supports zero-downtime key rotation via ENCRYPTION_KEY_PREVIOUS', () => {
    process.env.ENCRYPTION_SECRET_KEY = TEST_KEY_HEX;
    const oldCipher = encryptField('Historical pediatric record');

    // Rotate primary key to ALT_KEY_HEX and move TEST_KEY_HEX to ENCRYPTION_KEY_PREVIOUS
    process.env.ENCRYPTION_SECRET_KEY = ALT_KEY_HEX;
    process.env.ENCRYPTION_KEY_PREVIOUS = TEST_KEY_HEX;

    expect(decryptField(oldCipher)).toBe('Historical pediatric record');
  });
});
