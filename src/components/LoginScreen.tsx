import React, { useState } from 'react';
import {
  Lock,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  UserPlus,
} from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { BrandLogo } from './BrandLogo';
import { Footer } from './Footer';

interface LoginScreenProps {
  onSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (res.error) {
        setError(res.error.message || 'Authentication failed. Check your credentials.');
        setLoading(false);
        return;
      }

      if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setNeedsTwoFactor(true);
        setLoading(false);
        return;
      }

      onSuccess();
    } catch {
      setError('Unable to sign in. Please verify your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }

    setLoading(true);

    try {
      const res = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      if (res.error) {
        setError(res.error.message || 'Unable to create family account.');
        setLoading(false);
        return;
      }

      onSuccess();
    } catch {
      setError('Unable to create account. Please verify your connection and try again.');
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

      onSuccess();
    } catch {
      setError('Failed to verify 2FA code.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
    setError(null);
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col items-center justify-center bg-[#070d19] px-4 py-8">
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
          <BrandLogo size="lg" className="mb-3" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            FamHealthBeat
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Private Family Health Records &amp; Medical History
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 rounded-lg px-3 py-2 mb-5">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {mode === 'signup'
              ? 'Allowlist-protected setup. Only pre-approved family emails can register.'
              : 'Zero-trust private workspace. Authorized family members only.'}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2.5 mb-4"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {needsTwoFactor ? (
          <form onSubmit={handleVerifyTotp} className="space-y-4">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Enter the 6-digit verification code from your authenticator app.
            </div>
            <div>
              <label
                htmlFor="totp-code"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Authenticator Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="totp-code"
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
        ) : (
          <>
            <form
              onSubmit={mode === 'signin' ? handleLogin : handleSignUp}
              className="space-y-4"
            >
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="signup-name"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Alex Rivera"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Family Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="member@family.org"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 10 : undefined}
                    autoComplete={
                      mode === 'signin' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {mode === 'signup' && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Minimum 10 characters required.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-medium py-2.5 px-4 text-sm transition-colors cursor-pointer"
              >
                {mode === 'signin' ? (
                  <>
                    <Lock className="w-4 h-4" />
                    {loading ? 'Verifying…' : 'Sign In Securely'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {loading ? 'Creating Account…' : 'Create Family Account'}
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={toggleMode}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {mode === 'signin'
                  ? 'First time setup? Create Family Account'
                  : 'Already have an account? Sign In'}
              </button>
            </div>
          </>
        )}

        <p className="mt-5 text-center text-xs text-slate-400 dark:text-slate-500">
          Public registration is disabled. All medical notes are encrypted with AES-256-GCM.
        </p>

        <Footer compact />
      </div>
    </div>
  );
};
