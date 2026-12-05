import React, { useState } from 'react';
import { LogOut, AlertCircle, KeyRound, Eye, EyeOff } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { BrandLogo } from './BrandLogo';
import { Footer } from './Footer';

interface LockScreenProps {
  userEmail: string;
  reason: 'inactivity' | 'manual';
  onUnlock: () => void;
  onLogout: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  userEmail,
  reason,
  onUnlock,
  onLogout,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalizedEmail = userEmail.trim().toLowerCase();

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.signIn.email({
        email: normalizedEmail,
        password,
      });

      if (res.error) {
        if (res.error.status === 401) {
          setError(res.error.message || 'Incorrect password.');
        } else {
          setError(
            res.error.message ||
              `Re-authentication failed (${res.error.status ?? 'error'}).`
          );
        }
        setLoading(false);
        return;
      }

      if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setNeedsTwoFactor(true);
        setLoading(false);
        return;
      }

      setPassword('');
      setShowPassword(false);
      onUnlock();
    } catch {
      setError('Re-authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.twoFactor.verifyTotp({
        code: totpCode.trim(),
      });

      if (res.error) {
        setError(res.error.message || 'Invalid verification code.');
        setLoading(false);
        return;
      }

      setPassword('');
      setShowPassword(false);
      setTotpCode('');
      setNeedsTwoFactor(false);
      onUnlock();
    } catch {
      setError('Failed to verify 2FA code.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    setPassword('');
    setShowPassword(false);
    setTotpCode('');
    setNeedsTwoFactor(false);
    setError(null);
    onLogout();
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex items-center justify-center bg-[#070d19] px-4 py-8">
      <img
        src="/images/hero-image.webp"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none hero-bg-fade"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-slate-950/80 via-slate-950/70 to-sky-950/75 backdrop-blur-md"
      />
      <div className="relative z-10 w-full max-w-md bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/25 dark:border-slate-700/70 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size="md" badge="lock" className="mb-3" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Session Locked
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {reason === 'inactivity'
              ? 'Locked automatically after 15 minutes of inactivity.'
              : 'Application locked to protect family medical records.'}
          </p>
          <p className="text-xs font-medium text-sky-600 dark:text-sky-400 mt-2">
            {normalizedEmail}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2 mb-4"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!needsTwoFactor ? (
          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label
                htmlFor="unlock-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Confirm Password to Unlock
              </label>
              <div className="relative">
                <input
                  id="unlock-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 pr-11 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-medium py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              {loading ? 'Unlocking…' : 'Unlock FamHealthBeat'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyTotp} className="space-y-4">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Enter the 6-digit verification code from your authenticator app.
            </div>
            <div>
              <label
                htmlFor="unlock-totp-code"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Authenticator Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="unlock-totp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3.5 py-2.5 text-sm tracking-widest text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setNeedsTwoFactor(false);
                  setTotpCode('');
                  setError(null);
                }}
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 py-2.5 px-4 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="flex-1 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white py-2.5 px-4 text-sm font-medium cursor-pointer"
              >
                {loading ? 'Verifying…' : 'Verify Code'}
              </button>
            </div>
          </form>
        )}

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 py-2 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out completely
        </button>

        <Footer compact />
      </div>
    </div>
  );
};
