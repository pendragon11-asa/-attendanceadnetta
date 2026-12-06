import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Lock,
  Mail,
  KeyRound,
  UserPlus,
  LogIn,
  CheckCircle2,
  AlertCircle,
  Shield,
  GraduationCap,
  Briefcase,
  UserCog,
  BadgeCheck,
  Send,
} from 'lucide-react';
import { CAMPUS_BACKDROPS } from '../types/attendance';
import { SUPER_ADMIN_EMAIL } from '../lib/api';

export type AuthMode = 'login' | 'signup' | 'forgot' | 'claim';
export type LoginPortal = 'student' | 'staff' | 'admin';

export interface EmailSignupPayload {
  email: string;
  password: string;
  fullName: string;
  role: 'student' | 'lecturer' | 'admin';
  registrationNumber?: string;
  staffId?: string;
  programme?: string;
  yearOfStudy?: string;
  consentAccepted: boolean;
}

interface LoginScreenProps {
  superAdminClaimed: boolean;
  passcodeConfigured: boolean;
  gmailConnectedEmail: string | null;
  onConnectGmail: () => Promise<{ email: string; displayName: string } | null>;
  onDisconnectGmail: () => Promise<void>;
  onEmailLogin: (identifier: string, password: string, portal: LoginPortal) => Promise<void>;
  onEmailSignup: (payload: EmailSignupPayload) => Promise<void>;
  onClaimSuperAdmin: (password: string, displayName: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<string>;
  onResetPassword: (email: string, code: string, newPassword: string) => Promise<string>;
  signingIn: boolean;
  authError: string | null;
  onClearError: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  superAdminClaimed,
  passcodeConfigured,
  gmailConnectedEmail,
  onConnectGmail,
  onDisconnectGmail,
  onEmailLogin,
  onEmailSignup,
  onClaimSuperAdmin,
  onForgotPassword,
  onResetPassword,
  signingIn,
  authError,
  onClearError,
}) => {
  const [backdropIndex, setBackdropIndex] = useState(0);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setBackdropIndex((prev) => (prev + 1) % CAMPUS_BACKDROPS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const [mode, setMode] = useState<AuthMode>('login');
  const [loginPortal, setLoginPortal] = useState<LoginPortal>('student');

  // Role-specific login username (Reg No for Student, Staff ID for Staff, Email/ID for Admin)
  const [loginIdentifier, setLoginIdentifier] = useState('');

  // Signup & Forgot password email
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'student' | 'lecturer' | 'admin'>('student');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [staffId, setStaffId] = useState('');
  const [programme, setProgramme] = useState('BSc in Computer Science');
  const [yearOfStudy, setYearOfStudy] = useState('Year 3');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [resetRequested, setResetRequested] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');

  const [connectingGmail, setConnectingGmail] = useState(false);
  const [pendingGmailSignup, setPendingGmailSignup] = useState<EmailSignupPayload | null>(null);

  const [localError, setLocalError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (gmailConnectedEmail && !email.trim()) {
      setEmail(gmailConnectedEmail);
    }
  }, [gmailConnectedEmail, email]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetMessage(null);
    setResetRequested(false);
    setPendingGmailSignup(null);
    onClearError();
  };

  const handleGoogleConnect = async () => {
    setLocalError(null);
    onClearError();
    setConnectingGmail(true);
    try {
      const info = await onConnectGmail();
      if (info) {
        setEmail(info.email);
        if (!fullName.trim() && info.displayName) {
          setFullName(info.displayName);
        }
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to connect Google Gmail.');
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleConfirmGmailSend = async () => {
    if (!pendingGmailSignup) return;
    const payload = pendingGmailSignup;
    setPendingGmailSignup(null);
    await onEmailSignup(payload);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetMessage(null);
    onClearError();

    if (mode === 'claim') {
      if (password.length < 6) {
        setLocalError('Minimum 6 characters required.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      await onClaimSuperAdmin(password, fullName.trim() || 'Anuari Saidi (Super Admin)');
      return;
    }

    if (mode === 'login') {
      const cleanId = loginIdentifier.trim();
      if (!cleanId) {
        setLocalError(
          loginPortal === 'student'
            ? 'Enter your Registration Number.'
            : loginPortal === 'staff'
              ? 'Enter your Staff ID.'
              : 'Enter your Admin Email or Staff ID.'
        );
        return;
      }
      if (password.length < 6) {
        setLocalError('Enter your password (6+ characters).');
        return;
      }
      await onEmailLogin(cleanId, password, loginPortal);
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Enter your Gmail or email address.');
      return;
    }

    if (mode === 'forgot') {
      try {
        if (!resetRequested) {
          const msg = await onForgotPassword(cleanEmail);
          setResetMessage(msg);
          setResetRequested(true);
        } else {
          if (resetCode.trim().length < 6) {
            setLocalError('Enter the 6-digit reset code.');
            return;
          }
          if (newResetPassword.length < 6) {
            setLocalError('Minimum 6 characters required.');
            return;
          }
          const msg = await onResetPassword(cleanEmail, resetCode.trim(), newResetPassword);
          setResetMessage(msg);
          setResetRequested(false);
          setResetCode('');
          setNewResetPassword('');
          setMode('login');
        }
      } catch {
        // Error surfaced via authError
      }
      return;
    }

    if (fullName.trim().length < 2) {
      setLocalError('Enter your full name.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Minimum 6 characters required.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    if (role === 'student') {
      if (registrationNumber.trim().length < 4) {
        setLocalError('Enter your Registration Number (used as login username).');
        return;
      }
      if (!consentAccepted) {
        setLocalError('Accept biometric & Wi-Fi consent.');
        return;
      }
    } else {
      if (staffId.trim().length < 3) {
        setLocalError('Enter your Staff ID (used as login username, e.g. STF-1042).');
        return;
      }
    }

    const payload: EmailSignupPayload = {
      email: cleanEmail,
      password,
      fullName: fullName.trim(),
      role,
      registrationNumber: role === 'student' ? registrationNumber.trim() : undefined,
      staffId: role !== 'student' ? staffId.trim().toUpperCase() : undefined,
      programme,
      yearOfStudy,
      consentAccepted: role === 'student' ? consentAccepted : true,
    };

    if (gmailConnectedEmail) {
      setPendingGmailSignup(payload);
      return;
    }

    await onEmailSignup(payload);
  };

  const activeError = localError || authError;

  const activeRoleTheme: LoginPortal =
    mode === 'claim'
      ? 'admin'
      : mode === 'signup'
        ? role === 'lecturer'
          ? 'staff'
          : role
        : loginPortal;

  const portalMeta: Record<
    LoginPortal,
    {
      heading: string;
      usernameLabel: string;
      placeholder: string;
      hint: string;
      heroKicker: string;
      heroLine1: string;
      heroLine2: string;
      heroSub: string;
      steps: string[];
      accentText: string;
      scrimClass: string;
      cardClass: string;
      topBarClass: string;
      tabActiveClass: string;
      ctaClass: string;
    }
  > = {
    student: {
      heading: 'Student Sign In',
      usernameLabel: 'Registration Number (Username)',
      placeholder: '2023-04-04512',
      hint: 'Sign in with your UDSM Registration Number to join live sessions & biometric check-in.',
      heroKicker: 'Student Portal · CoICT Biometric Check-In',
      heroLine1: 'Smart Presence.',
      heroLine2: 'Check In Live.',
      heroSub: 'Connect to registered campus Wi-Fi inside its GPS zone and verify your live face scan.',
      steps: ['01. Connect Registered Wi-Fi', '02. Confirm Wi-Fi GPS', '03. Face Liveness Scan'],
      accentText: 'text-[#38BDF8]',
      scrimClass: 'from-[#07152B]/55 via-[#0A0F1A]/28 to-[#0056D2]/30',
      cardClass: 'bg-[#07152B]/32 border-[#60A5FA]/35',
      topBarClass: 'from-[#0056D2] via-[#38BDF8] to-[#60A5FA]',
      tabActiveClass: 'bg-[#0056D2]/90 text-white shadow-sm',
      ctaClass: 'bg-[#0056D2]/95 hover:bg-[#0056D2] shadow-[#0056D2]/30',
    },
    staff: {
      heading: 'Staff Sign In',
      usernameLabel: 'Staff ID (Username)',
      placeholder: 'STF-1042',
      hint: 'Sign in with your Staff ID to open sessions, manage campus Wi-Fi hotspots & resolve rosters.',
      heroKicker: 'Staff & Lecturer Desk · Live Teaching Control',
      heroLine1: 'Teach Live.',
      heroLine2: 'Verify Fairly.',
      heroSub: 'Open or close lecture sessions, register room Wi-Fi GPS zones, and review 3-attempt escalations.',
      steps: ['Open / Close Sessions', 'Register Wi-Fi & GPS', 'Resolve Roster Fallbacks'],
      accentText: 'text-[#34D399]',
      scrimClass: 'from-[#051B16]/55 via-[#0A0F1A]/28 to-[#059669]/30',
      cardClass: 'bg-[#051B16]/32 border-[#34D399]/35',
      topBarClass: 'from-[#059669] via-[#10B981] to-[#34D399]',
      tabActiveClass: 'bg-[#059669]/90 text-white shadow-sm',
      ctaClass: 'bg-[#059669]/95 hover:bg-[#059669] shadow-[#059669]/30',
    },
    admin: {
      heading: 'Admin Sign In',
      usernameLabel: 'Admin Email or Staff ID',
      placeholder: `ADM-001 or ${SUPER_ADMIN_EMAIL}`,
      hint: 'Sign in with your Admin ID or email to manage students, staff approvals, venues & Wi-Fi.',
      heroKicker: 'Administrator Console · Campus Governance',
      heroLine1: 'Campus Control.',
      heroLine2: 'Audited Live.',
      heroSub: 'Approve staff accounts, manage registrar lists, configure Wi-Fi GPS zones, and inspect audit logs.',
      steps: ['Registrar & Approvals', 'Courses, Venues & Wi-Fi', 'Immutable Audit Trail'],
      accentText: 'text-[#FB923C]',
      scrimClass: 'from-[#1C0D06]/55 via-[#0A0F1A]/28 to-[#EA580C]/30',
      cardClass: 'bg-[#1C0D06]/32 border-[#FB923C]/35',
      topBarClass: 'from-[#EA580C] via-[#F59E0B] to-[#FB923C]',
      tabActiveClass: 'bg-[#EA580C]/90 text-white shadow-sm',
      ctaClass: 'bg-[#EA580C]/95 hover:bg-[#EA580C] shadow-[#EA580C]/30',
    },
  };

  const theme = portalMeta[activeRoleTheme];

  return (
    <div className="relative min-h-screen w-full bg-[#0A0F1A] text-white overflow-x-hidden flex flex-col justify-between">
      {/* Full-bleed automated crossfade campus photography backdrop */}
      <div className="fixed inset-0 z-0">
        {CAMPUS_BACKDROPS.map((bg, idx) => (
          <img
            key={bg.id}
            src={bg.src}
            alt={idx === backdropIndex ? bg.title : ''}
            aria-hidden={idx !== backdropIndex}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out ${
              idx === backdropIndex ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
        <div
          className={`absolute inset-0 bg-gradient-to-br transition-colors duration-500 ${theme.scrimClass}`}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0A0F1A]/60 via-transparent to-[#0A0F1A]/25"
          aria-hidden="true"
        />
      </div>

      {/* Explicit React confirmation dialog before sending Gmail activation link */}
      {pendingGmailSignup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="fixed inset-0 z-50 bg-[#0A0F1A]/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-[#0F172A]/90 backdrop-blur-xl border border-white/25 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0056D2]/30 border border-[#60A5FA]/40 flex items-center justify-center">
                <Send className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
              </div>
              <div>
                <h3 id="gmail-confirm-title" className="font-display text-lg font-bold text-white">
                  Send Activation Link via Gmail?
                </h3>
                <p className="text-xs text-slate-300">Account verification email confirmation</p>
              </div>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              Send an account activation verification link from your connected Gmail{' '}
              <span className="font-mono-tabular font-semibold text-white">
                ({gmailConnectedEmail})
              </span>{' '}
              to{' '}
              <span className="font-mono-tabular font-semibold text-[#38BDF8]">
                {pendingGmailSignup.email}
              </span>
              ? Your login username will be{' '}
              <span className="font-mono-tabular font-semibold text-white">
                {pendingGmailSignup.role === 'student'
                  ? pendingGmailSignup.registrationNumber
                  : pendingGmailSignup.staffId}
              </span>
              .
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingGmailSignup(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-white/25 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleConfirmGmailSend}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{signingIn ? 'Sending...' : 'Confirm & Send Activation Link'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transparent Top Bar */}
      <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-8 bg-transparent">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-white/10 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg">
            <ShieldCheck className={`w-5 h-5 ${theme.accentText}`} aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]">
            UDSM Presence
          </span>
        </div>

        <span className="text-xs font-semibold text-slate-100 whitespace-nowrap drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          CoICT · Dar es Salaam
        </span>
      </header>

      {/* Main Split Viewport */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Role-Adaptive Transparent Focal Hero */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <div className={`text-xs font-semibold tracking-wide flex items-center gap-2.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] ${theme.accentText}`}>
              <span>{theme.heroKicker}</span>
            </div>

            <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.05] max-w-md [text-wrap:balance] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
              {theme.heroLine1}
              <span className={`block mt-1 ${theme.accentText}`}>{theme.heroLine2}</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-100 max-w-md leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              {theme.heroSub}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-100 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
            {theme.steps.map((step, i) => (
              <React.Fragment key={step}>
                {i > 0 && <span className="text-white/45" aria-hidden="true">·</span>}
                <span>{step}</span>
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* Right Transparent Frosted Glass Auth Card */}
        <section className="lg:col-span-6">
          <div className={`relative overflow-hidden backdrop-blur-md border rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.45)] max-w-md mx-auto lg:ml-auto transition-colors duration-300 ${theme.cardClass}`}>
            {/* Role-specific hairline accent bar */}
            <div
              className={`h-1 w-full bg-gradient-to-r ${theme.topBarClass}`}
              aria-hidden="true"
            />

            <div className="p-6 sm:p-7 space-y-4">
              {/* Segmented Mode Tabs */}
              <div
                role="tablist"
                aria-label="Authentication options"
                className="grid grid-cols-3 gap-1 p-1 bg-white/10 border border-white/15 backdrop-blur-sm rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-[#0056D2] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Login</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`min-h-[40px] px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-[#0056D2] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sign Up</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'forgot'}
                  onClick={() => switchMode('forgot')}
                  className={`min-h-[40px] px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'forgot'
                      ? 'bg-[#0056D2] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              {/* First-run Super Admin Setup prompt when unclaimed */}
              {!superAdminClaimed && !passcodeConfigured && mode !== 'claim' && (
                <div className="p-3 rounded-xl bg-[#0056D2]/25 border border-[#60A5FA]/40 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-blue-100">
                    Super Admin setup
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode('claim')}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Activate</span>
                  </button>
                </div>
              )}

              {/* Concise Title + Portal Selector for Student / Staff / Admin */}
              {mode === 'login' ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
                      {portalMeta[loginPortal].heading}
                    </h2>
                    <p className="text-xs text-slate-200/90 leading-relaxed">
                      {portalMeta[loginPortal].hint}
                    </p>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Select login portal"
                    className="grid grid-cols-3 gap-1.5 p-1 bg-white/[0.06] border border-white/15 rounded-xl"
                  >
                    {(
                      [
                        { id: 'student', label: 'Student', Icon: GraduationCap },
                        { id: 'staff', label: 'Staff', Icon: Briefcase },
                        { id: 'admin', label: 'Admin', Icon: UserCog },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={loginPortal === id}
                        onClick={() => {
                          setLoginPortal(id);
                          setLocalError(null);
                          onClearError();
                        }}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          loginPortal === id
                            ? theme.tabActiveClass
                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
                    {mode === 'signup'
                      ? 'Create account'
                      : mode === 'claim'
                        ? 'Activate Super Admin'
                        : 'Reset password'}
                  </h2>
                  {mode === 'signup' && (
                    <p className="text-xs text-slate-200/90">
                      Connect Gmail to send and verify your account activation link.
                    </p>
                  )}
                </div>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#EA580C]/20 border border-[#EA580C] text-xs text-orange-100 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{activeError}</span>
                </div>
              )}

              {resetMessage && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-[#0056D2]/25 border border-[#60A5FA]/50 text-xs text-blue-100 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{resetMessage}</span>
                </div>
              )}

              {/* Gmail OAuth Connect Widget on Sign Up */}
              {mode === 'signup' && (
                <div className="p-3 rounded-xl bg-white/[0.07] border border-white/20 space-y-2">
                  {gmailConnectedEmail ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                        <span className="text-slate-100 truncate">
                          Gmail connected:{' '}
                          <strong className="font-mono-tabular text-white">{gmailConnectedEmail}</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDisconnectGmail()}
                        className="text-xs font-semibold text-slate-300 hover:text-white underline shrink-0 cursor-pointer"
                      >
                        Disconnect
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={connectingGmail}
                        onClick={handleGoogleConnect}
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
                            {connectingGmail ? 'Connecting Google...' : 'Sign in with Google'}
                          </span>
                          <span className="sr-only">Sign in with Google</span>
                        </div>
                      </button>
                      <p className="text-[11px] text-slate-200 text-center">
                        Connect Gmail to receive &amp; activate your sign-up link automatically
                      </p>
                    </>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {(mode === 'signup' || mode === 'claim') && (
                  <div className="space-y-1">
                    <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-200">
                      Full Name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required={mode === 'signup'}
                      placeholder={mode === 'claim' ? 'Anuari Saidi' : 'Amina Hassan Juma'}
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                    />
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-100">Role</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'student', label: 'Student' },
                          { id: 'lecturer', label: 'Staff / Lecturer' },
                          { id: 'admin', label: 'Admin' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setRole(item.id)}
                          className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            role === item.id
                              ? 'bg-[#EA580C]/90 border-[#EA580C] text-white'
                              : 'bg-white/[0.06] border-white/20 text-slate-100 hover:bg-white/15'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mode === 'login' && (
                  <div className="space-y-1">
                    <label htmlFor="auth-identifier" className="block text-xs font-semibold text-slate-100">
                      {portalMeta[loginPortal].usernameLabel}
                    </label>
                    <div className="relative">
                      <BadgeCheck
                        className="w-4 h-4 text-slate-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-identifier"
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        required
                        placeholder={portalMeta[loginPortal].placeholder}
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 font-mono-tabular text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                      />
                    </div>
                  </div>
                )}

                {(mode === 'signup' || mode === 'forgot') && (
                  <div className="space-y-1">
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-100">
                      Gmail / Email Address (for verification link)
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-slate-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder="you@gmail.com"
                        className="w-full min-h-[42px] pl-10 pr-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                      />
                    </div>
                  </div>
                )}

                {mode === 'claim' && (
                  <div className="p-3 rounded-lg bg-white/[0.06] border border-white/20 text-xs text-slate-100 font-mono-tabular">
                    {SUPER_ADMIN_EMAIL} · ADM-001
                  </div>
                )}

                {mode === 'signup' && role === 'student' && (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="auth-regno" className="block text-xs font-semibold text-slate-100">
                        Registration Number (Login Username)
                      </label>
                      <input
                        id="auth-regno"
                        type="text"
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value)}
                        required
                        placeholder="2023-04-04512"
                        className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 font-mono-tabular text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        aria-label="Programme"
                        value={programme}
                        onChange={(e) => setProgramme(e.target.value)}
                        className="min-h-[40px] px-3 rounded-lg bg-[#0A0F1A]/45 backdrop-blur-sm border border-white/25 text-xs text-white"
                      >
                        <option className="bg-[#0A0F1A] text-white">BSc in Computer Science</option>
                        <option className="bg-[#0A0F1A] text-white">BSc in Computer Engineering &amp; IT</option>
                        <option className="bg-[#0A0F1A] text-white">BSc in Telecommunications Engineering</option>
                        <option className="bg-[#0A0F1A] text-white">BSc in Electronic Science &amp; Comm.</option>
                      </select>
                      <select
                        aria-label="Year of study"
                        value={yearOfStudy}
                        onChange={(e) => setYearOfStudy(e.target.value)}
                        className="min-h-[40px] px-3 rounded-lg bg-[#0A0F1A]/45 backdrop-blur-sm border border-white/25 text-xs text-white"
                      >
                        <option className="bg-[#0A0F1A] text-white">Year 1</option>
                        <option className="bg-[#0A0F1A] text-white">Year 2</option>
                        <option className="bg-[#0A0F1A] text-white">Year 3</option>
                        <option className="bg-[#0A0F1A] text-white">Year 4</option>
                      </select>
                    </div>
                  </>
                )}

                {mode === 'signup' && role !== 'student' && (
                  <div className="space-y-1">
                    <label htmlFor="auth-staff-id" className="block text-xs font-semibold text-slate-100">
                      Staff ID (Login Username)
                    </label>
                    <input
                      id="auth-staff-id"
                      type="text"
                      value={staffId}
                      onChange={(e) => setStaffId(e.target.value)}
                      required
                      placeholder={role === 'admin' ? 'ADM-102' : 'STF-1042'}
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 font-mono-tabular uppercase text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-200">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs font-semibold text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          Forgot?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="••••••"
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                    />
                  </div>
                )}

                {(mode === 'signup' || mode === 'claim') && (
                  <div className="space-y-1">
                    <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-100">
                      Confirm Password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="••••••"
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 text-sm text-white placeholder:text-slate-300/75 focus:bg-white/[0.14] focus:border-[#EA580C]"
                    />
                  </div>
                )}

                {mode === 'signup' && role === 'student' && (
                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/[0.06] border border-white/20 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="w-4 h-4 accent-[#EA580C] shrink-0"
                    />
                    <span className="text-xs text-slate-200">
                      Agree to face &amp; Wi-Fi verification (PDPA 2022)
                    </span>
                  </label>
                )}

                {mode === 'forgot' && resetRequested && (
                  <div className="space-y-2.5 pt-1">
                    <input
                      id="reset-code"
                      aria-label="6-Digit Reset Code"
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      required
                      placeholder="6-digit code"
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 font-mono-tabular text-sm text-white placeholder:text-slate-300/75"
                    />
                    <input
                      id="new-reset-password"
                      aria-label="New Password"
                      type="password"
                      value={newResetPassword}
                      onChange={(e) => setNewResetPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="New password (6+ chars)"
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-white/[0.08] backdrop-blur-sm border border-white/25 text-sm text-white placeholder:text-slate-300/75"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className={`w-full min-h-[44px] px-5 py-2.5 rounded-lg disabled:opacity-60 text-white font-display font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg ${theme.ctaClass}`}
                >
                  <span>
                    {signingIn
                      ? 'Please wait...'
                      : mode === 'login'
                        ? `Sign In as ${loginPortal === 'student' ? 'Student' : loginPortal === 'staff' ? 'Staff' : 'Admin'}`
                        : mode === 'signup'
                          ? gmailConnectedEmail
                            ? 'Create Account & Send Gmail Link'
                            : 'Create Account'
                          : mode === 'claim'
                            ? 'Activate Admin'
                            : resetRequested
                              ? 'Update Password'
                              : 'Send Reset Code'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </form>

              {mode !== 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full min-h-[36px] text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
                >
                  Back to Login
                </button>
              )}

              <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" aria-hidden="true" />
                  <span>Gmail Link Verified</span>
                </span>
                <span className="font-mono-tabular text-slate-200 truncate">
                  {loginPortal === 'student'
                    ? 'Username: Reg. No.'
                    : loginPortal === 'staff'
                      ? 'Username: Staff ID'
                      : SUPER_ADMIN_EMAIL}
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Transparent Quiet Footer */}
      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-4 flex items-center justify-between gap-4 text-xs text-slate-200 border-t border-white/15 bg-transparent">
        <span>UDSM · CoICT</span>
        <span>PDPA 2022</span>
      </footer>
    </div>
  );
};
