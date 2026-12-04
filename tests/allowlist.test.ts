import { describe, expect, it } from 'vitest';
import {
  getAllowedEmails,
  isEmailAllowlisted,
  isInitialSignupEnabled,
  normalizeEmail,
} from '../lib/allowlist';

describe('Private Family Allowlist (lib/allowlist.ts)', () => {
  it('normalizes emails case-insensitively and strips wrapping quotes', () => {
    expect(normalizeEmail('  ParentOne@Example.COM ')).toBe('parentone@example.com');
    expect(normalizeEmail(' "ParentTwo@Example.COM" ')).toBe('parenttwo@example.com');
    expect(normalizeEmail("'ParentThree@Example.COM'")).toBe('parentthree@example.com');
  });

  it('parses ALLOWED_EMAILS and enforces case-insensitive matching', () => {
    const env = ' Mom@Family.org , Dad@Family.org ';
    const set = getAllowedEmails(env);
    expect(set.size).toBe(2);
    expect(isEmailAllowlisted('mom@family.org', env)).toBe(true);
    expect(isEmailAllowlisted('DAD@FAMILY.ORG', env)).toBe(true);
    expect(isEmailAllowlisted('stranger@evil.com', env)).toBe(false);
  });

  it('fails closed when ALLOWED_EMAILS is empty or missing', () => {
    expect(isEmailAllowlisted('anyone@example.com', '')).toBe(false);
    expect(isEmailAllowlisted('anyone@example.com', undefined)).toBe(false);
    expect(isEmailAllowlisted(null, 'mom@family.org')).toBe(false);
  });

  it('checks initial signup flag strictly', () => {
    expect(isInitialSignupEnabled('true')).toBe(true);
    expect(isInitialSignupEnabled('TRUE')).toBe(true);
    expect(isInitialSignupEnabled('false')).toBe(false);
    expect(isInitialSignupEnabled(undefined)).toBe(false);
  });
});
