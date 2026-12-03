import React, { useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Image as ImageIcon,
  Lock,
  Mail,
  KeyRound,
  UserPlus,
  LogIn,
  CheckCircle2,
  AlertCircle,
  Shield,
} from 'lucide-react';
import { CAMPUS_BACKDROPS } from '../types/attendance';
import { SUPER_ADMIN_EMAIL } from '../lib/api';

export type AuthMode = 'login' | 'signup' | 'forgot' | 'claim';

export interface EmailSignupPayload {
  email: string;
  password: string;
  fullName: string;
  role: 'student' | 'lecturer' | 'admin';
  registrationNumber?: string;
  programme?: string;
  yearOfStudy?: string;
  consentAccepted: boolean;
}

interface LoginScreenProps {
  superAdminClaimed: boolean;
  passcodeConfigured: boolean;
  onEmailLogin: (email: string, password: string) => Promise<void>;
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
  const currentBackdrop = CAMPUS_BACKDROPS[backdropIndex];

  const [mode, setMode] = useState<AuthMode>('login');

  // Shared / Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Sign-up fields
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'student' | 'lecturer' | 'admin'>('student');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [programme, setProgramme] = useState('BSc in Computer Science');
  const [yearOfStudy, setYearOfStudy] = useState('Year 3');
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Forgot / Reset fields
  const [resetRequested, setResetRequested] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');

  // Local feedback
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetMessage(null);
    setResetRequested(false);
    onClearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetMessage(null);
    onClearError();

    if (mode === 'claim') {
      if (password.length < 6) {
        setLocalError('Super Admin password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      await onClaimSuperAdmin(password, fullName.trim() || 'Anuari Saidi (Super Admin)');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Please enter your email address.');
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
            setLocalError('Enter the 6-digit reset code sent to your email.');
            return;
          }
          if (newResetPassword.length < 6) {
            setLocalError('New password must be at least 6 characters.');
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

    if (mode === 'login') {
      if (password.length < 6) {
        setLocalError('Please enter your password (at least 6 characters).');
        return;
      }
      await onEmailLogin(cleanEmail, password);
      return;
    }

    // Sign up validation
    if (fullName.trim().length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    if (role === 'student') {
      if (registrationNumber.trim().length < 4) {
        setLocalError('Students must enter their official UDSM registration number.');
        return;
      }
      if (!consentAccepted) {
        setLocalError('Please accept the PDPA 2022 biometric and presence consent.');
        return;
      }
    }

    await onEmailSignup({
      email: cleanEmail,
      password,
      fullName: fullName.trim(),
      role,
      registrationNumber: registrationNumber.trim(),
      programme,
      yearOfStudy,
      consentAccepted: role === 'student' ? consentAccepted : true,
    });
  };

  const activeError = localError || authError;

  return (
    <div className="relative min-h-screen w-full bg-[#0A0F1A] text-white overflow-x-hidden flex flex-col justify-between">
      {/* Full-bleed campus photography backdrop */}
      <div className="fixed inset-0 z-0">
        <img
          src={currentBackdrop.src}
          alt={currentBackdrop.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center transition-opacity duration-300"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0A0F1A]/95 via-[#0A0F1A]/85 to-[#0056D2]/45"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0A0F1A]/95 via-transparent to-[#0A0F1A]/65"
          aria-hidden="true"
        />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0056D2] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            UDSM Presence
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="hidden sm:inline">University of Dar es Salaam</span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[#EA580C] font-semibold">CoICT Smart Attendance</span>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Editorial Column */}
        <section className="lg:col-span-6 space-y-6">
          <div className="text-xs font-medium text-slate-300 flex flex-wrap items-center gap-2">
            <span>Hekima ni Uhuru</span>
            <span aria-hidden="true">·</span>
            <span>Facial Recognition</span>
            <span aria-hidden="true">·</span>
            <span>Campus Wi-Fi Authentication</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] max-w-xl [text-wrap:balance]">
            Academic Presence Verification for CoICT
          </h1>

          <p className="text-base text-slate-200 max-w-lg leading-relaxed">
            A minimalist, accessible attendance verification portal combining 1:1 facial liveness checks with authenticated campus Wi-Fi and geolocation presence.
          </p>

          {/* Campus Background Selector */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <ImageIcon className="w-3.5 h-3.5 text-[#EA580C]" aria-hidden="true" />
              <span>Campus Backdrop: {currentBackdrop.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select campus background image">
              {CAMPUS_BACKDROPS.map((bg, idx) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setBackdropIndex(idx)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    idx === backdropIndex
                      ? 'bg-[#0056D2] text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {bg.title.replace('UDSM ', '')}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Auth Card: Login, Sign Up & Forgot Password */}
        <section className="lg:col-span-6">
          <div className="bg-[#0A0F1A]/92 backdrop-blur-md border border-white/15 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl max-w-lg mx-auto lg:ml-auto">
            {/* Segmented Mode Tabs: Login | Sign Up | Forgot Password */}
            <div
              role="tablist"
              aria-label="Authentication options"
              className="grid grid-cols-3 gap-1 p-1 bg-white/10 rounded-xl"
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
              <div className="p-3.5 rounded-xl bg-[#0056D2]/20 border border-[#60A5FA]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-blue-100">
                  <span className="font-semibold text-white">First-Run Setup:</span> Activate Super Admin ({SUPER_ADMIN_EMAIL})
                </div>
                <button
                  type="button"
                  onClick={() => switchMode('claim')}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Claim Super Admin</span>
                </button>
              </div>
            )}

            {/* Heading */}
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'login'
                  ? 'Sign In to Your Account'
                  : mode === 'signup'
                    ? 'Create University Account'
                    : mode === 'claim'
                      ? 'Activate Super Admin Account'
                      : 'Reset Your Password'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {mode === 'login'
                  ? 'Access your student check-in, lecturer monitor, or admin portal.'
                  : mode === 'signup'
                    ? 'Students match their registration number; staff accounts require admin approval.'
                    : mode === 'claim'
                      ? `Set the initial password for Super Admin (${SUPER_ADMIN_EMAIL}).`
                      : 'Enter your email address to receive and apply a 6-digit password reset code.'}
              </p>
            </div>

            {activeError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-[#EA580C]/20 border border-[#EA580C] text-xs sm:text-sm text-orange-100 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{activeError}</span>
              </div>
            )}

            {resetMessage && (
              <div
                role="status"
                className="p-3.5 rounded-lg bg-[#0056D2]/25 border border-[#60A5FA]/50 text-xs sm:text-sm text-blue-100 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{resetMessage}</span>
              </div>
            )}

            {/* Auth Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {(mode === 'signup' || mode === 'claim') && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-200">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required={mode === 'signup'}
                    placeholder={mode === 'claim' ? 'Anuari Saidi' : 'e.g. Amina Hassan Juma'}
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 text-sm text-white placeholder:text-slate-400 focus:border-[#EA580C]"
                  />
                </div>
              )}

              {mode === 'signup' && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-200">Account Role</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'student', label: 'Student' },
                        { id: 'lecturer', label: 'Lecturer' },
                        { id: 'admin', label: 'Admin' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setRole(item.id)}
                        className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          role === item.id
                            ? 'bg-[#EA580C] border-[#EA580C] text-white'
                            : 'bg-white/5 border-white/20 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mode !== 'claim' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-200">
                    University or Personal Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="name@udsm.ac.tz"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white/10 border border-white/20 text-sm text-white placeholder:text-slate-400 focus:border-[#EA580C]"
                    />
                  </div>
                </div>
              )}

              {mode === 'claim' && (
                <div className="p-3 rounded-lg bg-white/5 border border-white/15 text-xs text-slate-200">
                  Super Admin Email: <span className="font-mono-tabular text-white font-semibold">{SUPER_ADMIN_EMAIL}</span>
                </div>
              )}

              {mode === 'signup' && role === 'student' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-regno" className="block text-xs font-semibold text-slate-200">
                      UDSM Registration Number
                    </label>
                    <input
                      id="auth-regno"
                      type="text"
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      required
                      placeholder="2023-04-04512"
                      className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 font-mono-tabular text-sm text-white placeholder:text-slate-400 focus:border-[#EA580C]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      aria-label="Programme"
                      value={programme}
                      onChange={(e) => setProgramme(e.target.value)}
                      className="min-h-[42px] px-3 rounded-lg bg-[#111827] border border-white/20 text-xs text-white"
                    >
                      <option>BSc in Computer Science</option>
                      <option>BSc in Computer Engineering &amp; IT</option>
                      <option>BSc in Telecommunications Engineering</option>
                      <option>BSc in Electronic Science &amp; Comm.</option>
                    </select>
                    <select
                      aria-label="Year of study"
                      value={yearOfStudy}
                      onChange={(e) => setYearOfStudy(e.target.value)}
                      className="min-h-[42px] px-3 rounded-lg bg-[#111827] border border-white/20 text-xs text-white"
                    >
                      <option>Year 1</option>
                      <option>Year 2</option>
                      <option>Year 3</option>
                      <option>Year 4</option>
                    </select>
                  </div>
                </>
              )}

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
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
                        Forgot password?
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
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 text-sm text-white placeholder:text-slate-400 focus:border-[#EA580C]"
                  />
                </div>
              )}

              {(mode === 'signup' || mode === 'claim') && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-200">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter password"
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 text-sm text-white placeholder:text-slate-400 focus:border-[#EA580C]"
                  />
                </div>
              )}

              {mode === 'signup' && role === 'student' && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-white/5 border border-white/15 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#EA580C]"
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">
                    I accept the PDPA 2022 biometric template and campus Wi-Fi check-in policy.
                  </span>
                </label>
              )}

              {mode === 'forgot' && resetRequested && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <label htmlFor="reset-code" className="block text-xs font-semibold text-slate-200">
                      6-Digit Reset Code
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      required
                      placeholder="123456"
                      className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 font-mono-tabular text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="new-reset-password" className="block text-xs font-semibold text-slate-200">
                      New Password
                    </label>
                    <input
                      id="new-reset-password"
                      type="password"
                      value={newResetPassword}
                      onChange={(e) => setNewResetPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] px-3.5 rounded-lg bg-white/10 border border-white/20 text-sm text-white"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={signingIn}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-display font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>
                  {signingIn
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Login to UDSM Presence'
                      : mode === 'signup'
                        ? 'Create Account & Send Verification Code'
                        : mode === 'claim'
                          ? 'Activate Super Admin Account'
                          : resetRequested
                            ? 'Confirm Reset Code & Update Password'
                            : 'Send Password Reset Code'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </form>

            {mode !== 'login' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full min-h-[38px] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Back to Login
              </button>
            )}

            <div className="pt-3 border-t border-white/10 flex items-start gap-2.5 text-xs text-slate-300">
              <Lock className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                Super Admin privileges are assigned to{' '}
                <span className="font-mono-tabular text-white">{SUPER_ADMIN_EMAIL}</span>. New sign-ups verify via a 6-digit email code before entering the dashboard.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400 border-t border-white/10">
        <span>University of Dar es Salaam · College of Information and Communication Technologies</span>
        <span>Tanzania Personal Data Protection Act, 2022 Compliant</span>
      </footer>
    </div>
  );
};
