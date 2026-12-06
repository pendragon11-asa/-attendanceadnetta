import { useCallback, useEffect, useState } from 'react';
import {
  MailCheck,
  RefreshCw,
  LogOut,
  ExternalLink,
  Inbox,
  Send,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './lib/api';
import {
  connectGmailAccount,
  disconnectGmailAccount,
  findVerificationLinkInGmail,
  getConnectedGmailEmail,
  getGmailAccessToken,
  initGmailAuth,
} from './lib/gmailOAuth';
import {
  CAMPUS_BACKDROPS,
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettings,
  UserProfile,
} from './types/attendance';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EmailSignupPayload, LoginPortal, LoginScreen } from './components/LoginScreen';
import { SofascoreDashboard } from './components/SofascoreDashboard';

function AppShell() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [bootLoading, setBootLoading] = useState(true);
  const [superAdminClaimed, setSuperAdminClaimed] = useState(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [gmailConnectedEmail, setGmailConnectedEmail] = useState<string | null>(() =>
    getConnectedGmailEmail()
  );

  // Email verification challenge screen state
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [pendingLoginUsername, setPendingLoginUsername] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationPreviewUrl, setVerificationPreviewUrl] = useState<string | null>(null);
  const [verificationNote, setVerificationNote] = useState<string | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [checkingGmailInbox, setCheckingGmailInbox] = useState(false);
  const [connectingGmailOnVerify, setConnectingGmailOnVerify] = useState(false);
  const [confirmGmailResend, setConfirmGmailResend] = useState(false);

  const loadSettingsAfterAuth = async () => {
    try {
      const s = await apiRequest<SystemSettings>('/api/settings');
      setSettings(s);
    } catch {
      // Keep default settings if fetch fails
    }
  };

  const handleSessionExpired = useCallback((message?: string) => {
    setAuthToken(null);
    setProfile(null);
    setPendingVerifyEmail(null);
    setPendingLoginUsername(null);
    setVerificationCode('');
    setVerificationPreviewUrl(null);
    setAuthError(message || 'Your session expired. Please sign in again.');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleSessionExpired);
    return () => setUnauthorizedHandler(null);
  }, [handleSessionExpired]);

  useEffect(() => {
    const unsubscribe = initGmailAuth((state) => {
      setGmailConnectedEmail(state.email);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    async function loadBootstrapAndVerifyLink() {
      try {
        const params = new URLSearchParams(window.location.search);
        const verifyEmailParam = params.get('verifyEmail');
        const verifyTokenParam = params.get('verifyToken');

        const bootRes = await apiRequest<{
          superAdminClaimed: boolean;
          passcodeConfigured: boolean;
        }>('/api/auth/bootstrap-status');
        setSuperAdminClaimed(bootRes.superAdminClaimed);
        setPasscodeConfigured(bootRes.passcodeConfigured);

        if (verifyEmailParam && verifyTokenParam) {
          window.history.replaceState({}, '', window.location.pathname);
          try {
            const verifyRes = await apiRequest<{ token: string; user: UserProfile }>(
              '/api/auth/verify-link',
              {
                method: 'POST',
                body: JSON.stringify({
                  email: verifyEmailParam,
                  token: verifyTokenParam,
                }),
              }
            );
            setAuthToken(verifyRes.token);
            setProfile(verifyRes.user);
            await loadSettingsAfterAuth();
          } catch (err) {
            setPendingVerifyEmail(verifyEmailParam);
            setVerificationNote(
              err instanceof Error
                ? err.message
                : 'Activation link expired or invalid. Resend a fresh link below.'
            );
          }
        }
      } catch (err) {
        console.error('Bootstrap check failed:', err);
      } finally {
        setBootLoading(false);
      }
    }
    void loadBootstrapAndVerifyLink();
  }, []);

  const handleConnectGmail = async () => {
    const res = await connectGmailAccount();
    setGmailConnectedEmail(res.email);
    return { email: res.email, displayName: res.displayName };
  };

  const handleDisconnectGmail = async () => {
    await disconnectGmailAccount();
    setGmailConnectedEmail(null);
  };

  const handleEmailLogin = async (
    identifier: string,
    password: string,
    portal: LoginPortal
  ) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier, portal, password }),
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
        setPendingVerifyEmail(typed.data.email || identifier);
        setPendingLoginUsername(identifier);
        setVerificationNote(
          'Your account exists, but email activation is required. Check your Gmail verification link or enter the 6-digit code below.'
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
      const gmailToken = getGmailAccessToken();
      const res = await apiRequest<{
        requiresVerification: boolean;
        email: string;
        username?: string;
        gmailDelivered?: boolean;
        gmailSender?: string | null;
        smtpConfigured: boolean;
        smtpFallbackUsed?: boolean;
        previewUrl: string | null;
      }>('/api/auth/signup', {
        method: 'POST',
        headers: gmailToken ? { 'X-Gmail-Access-Token': gmailToken } : undefined,
        body: JSON.stringify(payload),
      });
      setPendingVerifyEmail(res.email);
      setPendingLoginUsername(res.username || payload.registrationNumber || payload.staffId || null);
      setVerificationPreviewUrl(res.previewUrl);
      setVerificationNote(
        res.gmailDelivered
          ? `An activation verification link has been sent via Gmail (${res.gmailSender || 'your Google account'}) to ${res.email}. Open your Gmail or click "Check Gmail & Activate Now" below.`
          : res.smtpConfigured
            ? `A verification link and 6-digit backup code have been emailed to ${res.email}.`
            : res.smtpFallbackUsed && res.previewUrl
              ? `SMTP login failed (use a 16-character Gmail App Password in Secrets or connect Google below). Meanwhile, your activation link and code were sent to the Ethereal preview inbox below.`
              : res.previewUrl
                ? `An activation link and 6-digit code were sent to the Ethereal test inbox for ${res.email}. Connect Gmail or open the inbox preview below.`
                : `Account created for ${res.email}. Connect your Gmail account below to send and click your activation link directly.`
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
      setPendingLoginUsername(null);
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

  const handleCheckGmailInboxAndActivate = async () => {
    if (!pendingVerifyEmail) return;
    const token = getGmailAccessToken();
    if (!token) {
      setVerificationNote('Connect your Google Gmail account first to check for your activation link.');
      return;
    }
    setCheckingGmailInbox(true);
    setVerificationNote(null);
    try {
      const found = await findVerificationLinkInGmail(token, pendingVerifyEmail);
      if (!found) {
        setVerificationNote(
          `No activation link email found yet for ${pendingVerifyEmail}. Click "Resend Activation Link" below to dispatch it via Gmail.`
        );
        return;
      }
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/verify-link',
        {
          method: 'POST',
          body: JSON.stringify({
            email: found.email,
            token: found.token,
          }),
        }
      );
      setAuthToken(res.token);
      setProfile(res.user);
      setPendingVerifyEmail(null);
      setPendingLoginUsername(null);
      setVerificationCode('');
      setVerificationPreviewUrl(null);
      await loadSettingsAfterAuth();
    } catch (err) {
      setVerificationNote(
        err instanceof Error ? err.message : 'Unable to activate from Gmail inbox.'
      );
    } finally {
      setCheckingGmailInbox(false);
    }
  };

  const executeResendVerification = async () => {
    if (!pendingVerifyEmail) return;
    setConfirmGmailResend(false);
    try {
      const gmailToken = getGmailAccessToken();
      const res = await apiRequest<{
        gmailDelivered?: boolean;
        gmailSender?: string | null;
        smtpConfigured?: boolean;
        smtpFallbackUsed?: boolean;
        previewUrl?: string | null;
      }>('/api/auth/resend-verification', {
        method: 'POST',
        headers: gmailToken ? { 'X-Gmail-Access-Token': gmailToken } : undefined,
        body: JSON.stringify({ email: pendingVerifyEmail }),
      });
      if (res.previewUrl) {
        setVerificationPreviewUrl(res.previewUrl);
      }
      setVerificationNote(
        res.gmailDelivered
          ? `A fresh activation link was sent via Gmail (${res.gmailSender || 'your Google account'}) to ${pendingVerifyEmail}.`
          : res.smtpConfigured
            ? `A fresh verification link and 6-digit code have been sent to ${pendingVerifyEmail}.`
            : res.smtpFallbackUsed && res.previewUrl
              ? `SMTP login failed (check your Gmail App Password in Secrets or connect Google above). A fresh link and code were sent to the Ethereal preview inbox below.`
              : res.previewUrl
                ? `A fresh verification link and code were sent to the Ethereal test inbox for ${pendingVerifyEmail}.`
                : `Verification link regenerated for ${pendingVerifyEmail}. Connect Gmail to deliver directly to your inbox.`
      );
    } catch (err) {
      setVerificationNote(err instanceof Error ? err.message : 'Unable to resend link.');
    }
  };

  const handleResendClick = () => {
    if (getGmailAccessToken()) {
      setConfirmGmailResend(true);
    } else {
      void executeResendVerification();
    }
  };

  const handleConnectGmailOnVerifyScreen = async () => {
    setConnectingGmailOnVerify(true);
    setVerificationNote(null);
    try {
      const info = await handleConnectGmail();
      setVerificationNote(
        `Connected Gmail (${info.email}). Click "Resend Link" to deliver the activation email to Gmail or "Check Gmail & Activate Now" if already sent.`
      );
    } catch (err) {
      setVerificationNote(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setConnectingGmailOnVerify(false);
    }
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    setProfile(null);
    setPendingVerifyEmail(null);
    setPendingLoginUsername(null);
    setVerificationCode('');
    setVerificationPreviewUrl(null);
    await handleDisconnectGmail();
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
    const heroBg = CAMPUS_BACKDROPS[0];
    return (
      <div className="relative min-h-screen bg-[#0A0F1A] text-white flex items-center justify-center p-6 overflow-hidden">
        <div className="fixed inset-0 z-0">
          <img
            src={heroBg.src}
            alt={heroBg.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0A0F1A]/50 via-[#0A0F1A]/30 to-[#0056D2]/25"
            aria-hidden="true"
          />
        </div>

        {/* Explicit confirmation modal before sending Gmail activation link */}
        {confirmGmailResend && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="resend-gmail-title"
            className="fixed inset-0 z-50 bg-[#0A0F1A]/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full bg-[#0F172A]/90 backdrop-blur-xl border border-white/25 rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0056D2]/30 border border-[#60A5FA]/40 flex items-center justify-center">
                  <Send className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="resend-gmail-title" className="font-display text-lg font-bold text-white">
                    Resend Activation Link via Gmail?
                  </h2>
                  <p className="text-xs text-slate-300">Confirm Gmail email dispatch</p>
                </div>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                Send a fresh account activation link via your connected Gmail{' '}
                <span className="font-mono-tabular font-semibold text-white">
                  ({gmailConnectedEmail})
                </span>{' '}
                to{' '}
                <span className="font-mono-tabular font-semibold text-[#38BDF8]">
                  {pendingVerifyEmail}
                </span>
                ?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmGmailResend(false)}
                  className="min-h-[40px] px-4 py-2 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void executeResendVerification()}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Confirm &amp; Send Link</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="relative z-10 max-w-md w-full bg-[#0A0F1A]/35 backdrop-blur-md border border-white/25 rounded-2xl p-6 sm:p-8 space-y-5 shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
          <div className="w-12 h-12 rounded-xl bg-[#0056D2]/85 backdrop-blur-md border border-white/25 flex items-center justify-center">
            <MailCheck className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
              Activate Your Account
            </h1>
            <p className="text-sm text-slate-100 leading-relaxed">
              Click the activation link sent to{' '}
              <span className="font-mono-tabular text-white font-semibold">
                {pendingVerifyEmail}
              </span>{' '}
              or enter the 6-digit backup code below.
            </p>
            {pendingLoginUsername && (
              <div className="text-xs text-slate-200">
                Login Username:{' '}
                <span className="font-mono-tabular font-semibold text-[#38BDF8]">
                  {pendingLoginUsername}
                </span>
              </div>
            )}
          </div>

          {verificationNote && (
            <div className="p-3.5 rounded-lg bg-[#0056D2]/25 backdrop-blur-sm border border-[#60A5FA]/40 text-xs text-blue-100 leading-relaxed">
              {verificationNote}
            </div>
          )}

          {/* Gmail Quick-Activate / Connect Control */}
          <div className="p-3.5 rounded-xl bg-white/[0.07] border border-white/20 space-y-2.5">
            {gmailConnectedEmail ? (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 text-slate-100 truncate">
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                    <span className="font-mono-tabular truncate">{gmailConnectedEmail}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectGmail()}
                    className="text-slate-300 hover:text-white underline shrink-0 cursor-pointer"
                  >
                    Switch
                  </button>
                </div>
                <button
                  type="button"
                  disabled={checkingGmailInbox}
                  onClick={handleCheckGmailInboxAndActivate}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Inbox className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {checkingGmailInbox
                      ? 'Checking Gmail Inbox...'
                      : 'Check Gmail Inbox & Activate Now'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={connectingGmailOnVerify}
                onClick={handleConnectGmailOnVerifyScreen}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="block w-full h-full"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {connectingGmailOnVerify ? 'Connecting Google...' : 'Sign in with Google'}
                  </span>
                  <span className="sr-only">Sign in with Google</span>
                </div>
              </button>
            )}
          </div>

          {verificationPreviewUrl && (
            <a
              href={verificationPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#0056D2]/90 hover:bg-[#0056D2] text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open Free Email Inbox Preview</span>
            </a>
          )}

          <form onSubmit={handleVerifyEmailCode} className="space-y-3">
            <label htmlFor="verify-code" className="block text-xs font-semibold text-slate-100">
              6-Digit Backup Verification Code
            </label>
            <input
              id="verify-code"
              type="text"
              inputMode="numeric"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              required
              placeholder="123456"
              className="w-full min-h-[46px] px-4 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 font-mono-tabular text-lg tracking-widest text-center text-white placeholder:text-slate-300/75"
            />
            <button
              type="submit"
              disabled={verifyingCode}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#EA580C]/95 hover:bg-[#EA580C] text-white font-display font-semibold text-sm cursor-pointer shadow-lg shadow-[#EA580C]/25"
            >
              {verifyingCode ? 'Activating...' : 'Activate Account & Enter Dashboard'}
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={handleResendClick}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/20 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Resend Link</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/20 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
        gmailConnectedEmail={gmailConnectedEmail}
        onConnectGmail={handleConnectGmail}
        onDisconnectGmail={handleDisconnectGmail}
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
      onSessionExpired={handleSessionExpired}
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
