/**
 * Normalizes an email address for consistent, case-insensitive comparison.
 */
export function normalizeEmail(email: string): string {
  return email.trim().replace(/^['"]+|['"]+$/g, '').trim().toLowerCase();
}

/**
 * Parses ALLOWED_EMAILS from the environment into a normalized Set.
 */
export function getAllowedEmails(rawEnv = process.env.ALLOWED_EMAILS): Set<string> {
  if (!rawEnv) return new Set();
  const list = rawEnv
    .split(',')
    .map((e) => normalizeEmail(e))
    .filter((e) => e.length > 0 && e.includes('@'));
  return new Set(list);
}

/**
 * Checks whether an email address is on the private family allowlist.
 * Fails closed (returns false) if ALLOWED_EMAILS is empty or unconfigured.
 */
export function isEmailAllowlisted(
  email: string | null | undefined,
  rawEnv = process.env.ALLOWED_EMAILS
): boolean {
  if (!email) return false;
  const allowed = getAllowedEmails(rawEnv);
  if (allowed.size === 0) return false;
  return allowed.has(normalizeEmail(email));
}

/**
 * Returns whether initial account sign-up is explicitly enabled.
 */
export function isInitialSignupEnabled(
  rawFlag = process.env.ALLOW_INITIAL_SIGNUP
): boolean {
  return rawFlag?.trim().toLowerCase() === 'true';
}
