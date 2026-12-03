import { useEffect, useState } from 'react';
import { MailCheck, RefreshCw, LogOut, ExternalLink } from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettings,
  UserProfile,
} from './types/attendance';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EmailSignupPayload, LoginScreen } from './components/LoginScreen';
import { SofascoreDashboard } from './components/SofascoreDashboard';

function AppShell() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [bootLoading, setBootLoading] = useState(true);
  const [superAdminClaimed, setSuperAdminClaimed] = useState(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Email verification challenge screen state
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationPreviewUrl, setVerificationPreviewUrl] = useState<string | null>(null);
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);

  useEffect(() => {
    async function loadBootstrap() {
      try {
        const res = await apiRequest<{
          superAdminClaimed: boolean;
          passcodeConfigured: boolean;
        }>('/api/auth/bootstrap-status');
        setSuperAdminClaimed(res.superAdminClaimed);
        setPasscodeConfigured(res.passcodeConfigured);
      } catch (err) {
        console.error('Bootstrap check failed:', err);
      } finally {
        setBootLoading(false);
      }
    }
    void loadBootstrap();
  }, []);

  const loadSettingsAfterAuth = async () => {
    try {
      const s = await apiRequest<SystemSettings>('/api/settings');
      setSettings(s);
    } catch {
      // Keep default settings if fetch fails
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );
      setAuthToken(res.token);
      setProfile(res.user);
      await loadSettingsAfterAuth();
    } catch (err) {
      const typed = err as Error & {
        status?: number;
        data?: { requiresVerification?: boolean; email?: string };
      };
      if (typed.status === 403 && typed.data?.requiresVerification) {
        setPendingVerifyEmail(typed.data.email || email);
        setVerificationNote(
          'Your account exists, but email verification is required. Enter the 6-digit code or resend a fresh code below.'
        );
      } else {
        setAuthError(typed.message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignup = async (payload: EmailSignupPayload) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{
        requiresVerification: boolean;
        email: string;
        smtpConfigured: boolean;
        previewUrl: string | null;
      }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPendingVerifyEmail(res.email);
      setVerificationPreviewUrl(res.previewUrl);
      setVerificationNote(
        res.smtpConfigured
          ? `A 6-digit verification code has been emailed to ${res.email}.`
          : `A 6-digit verification code was generated and sent to the free Ethereal test inbox for ${res.email}. Click "Open Email Inbox Preview" below to read your code.`
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleClaimSuperAdmin = async (password: string, displayName: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/claim-super-admin',
        {
          method: 'POST',
          body: JSON.stringify({ password, displayName }),
        }
      );
      setAuthToken(res.token);
      setProfile(res.user);
      setSuperAdminClaimed(true);
      await loadSettingsAfterAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to activate Super Admin.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleForgotPassword = async (email: string): Promise<string> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      return res.message;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process reset request.';
      setAuthError(msg);
      throw err;
    } finally {
      setSigningIn(false);
    }
  };

  const handleResetPassword = async (
    email: string,
    code: string,
    newPassword: string
  ): Promise<string> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword }),
      });
      return res.message;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reset password.';
      setAuthError(msg);
      throw err;
    } finally {
      setSigningIn(false);
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerifyEmail) return;
    setVerifyingCode(true);
    setVerificationNote(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/verify-email',
        {
          method: 'POST',
          body: JSON.stringify({
            email: pendingVerifyEmail,
            code: verificationCode.trim(),
          }),
        }
      );
      setAuthToken(res.token);
      setProfile(res.user);
      setPendingVerifyEmail(null);
      setVerificationCode('');
      setVerificationPreviewUrl(null);
      await loadSettingsAfterAuth();
    } catch (err) {
      setVerificationNote(
        err instanceof Error ? err.message : 'Verification failed. Check your code.'
      );
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleResendCode = async () => {
    if (!pendingVerifyEmail) return;
    try {
      const res = await apiRequest<{ smtpConfigured?: boolean; previewUrl?: string | null }>(
        '/api/auth/resend-verification',
        {
          method: 'POST',
          body: JSON.stringify({ email: pendingVerifyEmail }),
        }
      );
      if (res.previewUrl) {
        setVerificationPreviewUrl(res.previewUrl);
      }
      setVerificationNote(`A fresh 6-digit verification code has been sent for ${pendingVerifyEmail}.`);
    } catch (err) {
      setVerificationNote(err instanceof Error ? err.message : 'Unable to resend code.');
    }
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    setProfile(null);
    setPendingVerifyEmail(null);
    setVerificationCode('');
    setVerificationPreviewUrl(null);
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-[#0A0F1A] text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#EA580C] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Initializing UDSM Presence...</p>
        </div>
      </div>
    );
  }

  if (pendingVerifyEmail && !profile) {
    return (
      <div className="min-h-screen bg-[#0A0F1A] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111827] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-[#0056D2] flex items-center justify-center">
            <MailCheck className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white">
              Verify Your Email Address
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Enter the 6-digit code sent to{' '}
              <span className="font-mono-tabular text-white font-semibold">
                {pendingVerifyEmail}
              </span>
              . Unverified accounts cannot enter the attendance dashboard.
            </p>
          </div>

          {verificationNote && (
            <div className="p-3.5 rounded-lg bg-[#0056D2]/20 border border-[#60A5FA]/40 text-xs text-blue-100 leading-relaxed">
              {verificationNote}
            </div>
          )}

          {verificationPreviewUrl && (
            <a
              href={verificationPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open Free Email Inbox Preview</span>
            </a>
          )}

          <form onSubmit={handleVerifyEmailCode} className="space-y-3">
            <label htmlFor="verify-code" className="block text-xs font-semibold text-slate-200">
              6-Digit Verification Code
            </label>
            <input
              id="verify-code"
              type="text"
              inputMode="numeric"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              required
              placeholder="123456"
              className="w-full min-h-[46px] px-4 rounded-lg bg-white/10 border border-white/20 font-mono-tabular text-lg tracking-widest text-center text-white"
            />
            <button
              type="submit"
              disabled={verifyingCode}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-semibold text-sm cursor-pointer"
            >
              {verifyingCode ? 'Verifying...' : 'Verify Email & Enter Dashboard'}
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={handleResendCode}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Resend Code</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Back to Login</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <LoginScreen
        superAdminClaimed={superAdminClaimed}
        passcodeConfigured={passcodeConfigured}
        onEmailLogin={handleEmailLogin}
        onEmailSignup={handleEmailSignup}
        onClaimSuperAdmin={handleClaimSuperAdmin}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
        signingIn={signingIn}
        authError={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  return (
    <SofascoreDashboard
      profile={profile}
      settings={settings}
      onSettingsUpdated={setSettings}
      onProfileUpdated={(patch) =>
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev))
      }
      onSignOut={handleSignOut}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
