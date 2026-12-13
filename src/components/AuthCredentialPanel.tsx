import { useState } from 'react';
import { Eye, EyeOff, MailCheck, RefreshCw, Shield } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface AuthCredentialPanelProps {
  modeLabel?: 'shopper' | 'admin';
  defaultEmailHint?: string;
}

export function AuthCredentialPanel({
  modeLabel = 'shopper',
  defaultEmailHint = '',
}: AuthCredentialPanelProps) {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshAuthSession,
    signOut,
  } = useStore();

  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(defaultEmailHint);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    text: string;
    consoleSetupNeeded?: boolean;
  } | null>(null);

  if (user && !user.emailVerified) {
    return (
      <div className="border border-neutral-200 bg-white p-8 space-y-5">
        <div className="flex items-center gap-3 text-neutral-950">
          <MailCheck className="w-5 h-5" strokeWidth={1.5} />
          <h2 className="font-editorial text-2xl">Verify Your Email Address</h2>
        </div>
        <p className="text-sm text-neutral-600 leading-relaxed">
          Signed in as <span className="font-medium text-neutral-950">{user.email}</span>. For your
          account security, open the verification link sent to your inbox, then refresh your session
          below to unlock {modeLabel === 'admin' ? 'administrator access' : 'orders, returns, and saved preferences'}.
        </p>

        {feedback && (
          <div
            role="alert"
            className={`p-3 border text-xs ${
              feedback.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-neutral-300 bg-neutral-50 text-neutral-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFeedback(null);
              const res = await refreshAuthSession();
              if (!res.verified) {
                setFeedback({
                  type: 'info',
                  text: 'Verification not confirmed yet. Click the link in your inbox (check spam if missing) and try Refresh Session again.',
                });
              }
              setBusy(false);
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 bg-neutral-950 text-white text-xs tracking-[0.16em] uppercase hover:bg-neutral-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>I&apos;ve Verified — Refresh</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await resendVerificationEmail();
              setFeedback(
                res.ok
                  ? { type: 'info', text: `Verification email re-sent to ${user.email}.` }
                  : { type: 'error', text: res.error || 'Could not resend verification email.' }
              );
              setBusy(false);
            }}
            className="py-3 px-4 border border-neutral-300 text-xs tracking-[0.16em] uppercase hover:border-neutral-950 disabled:opacity-50"
          >
            Resend Link
          </button>
        </div>

        <button
          type="button"
          onClick={() => void signOut()}
          className="text-xs tracking-[0.14em] uppercase text-neutral-500 hover:text-neutral-950 underline underline-offset-4"
        >
          Sign out &amp; switch account
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);

    if (authTab === 'signin') {
      const res = await signInWithEmail(email, password);
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error || 'Sign-in failed.',
          consoleSetupNeeded: res.consoleSetupNeeded,
        });
      }
    } else if (authTab === 'signup') {
      const res = await signUpWithEmail(name, email, password);
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error || 'Registration failed.',
          consoleSetupNeeded: res.consoleSetupNeeded,
        });
      }
    } else {
      const res = await sendPasswordReset(email);
      if (res.ok) {
        setFeedback({
          type: 'info',
          text: `Password reset email sent to ${email.trim()}. Check your inbox and return to Sign In.`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error || 'Could not send reset email.',
          consoleSetupNeeded: res.consoleSetupNeeded,
        });
      }
    }
    setBusy(false);
  };

  return (
    <div className="border border-neutral-200 bg-white p-7 sm:p-8 space-y-6">
      <div className="space-y-1.5">
        {modeLabel === 'admin' && (
          <p className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.22em] uppercase text-neutral-500">
            <Shield className="w-3.5 h-3.5" />
            <span>Administrator Portal</span>
          </p>
        )}
        <h2 className="font-editorial text-3xl text-neutral-950">
          {authTab === 'signin'
            ? modeLabel === 'admin'
              ? 'Administrator Sign-In'
              : 'Sign In'
            : authTab === 'signup'
              ? modeLabel === 'admin'
                ? 'First-Time Admin Account'
                : 'Create Account'
              : 'Reset Password'}
        </h2>
        <p className="text-xs text-neutral-500 leading-relaxed">
          {modeLabel === 'admin'
            ? 'Sign in with an authorized administrator email and password or Google account.'
            : 'Sign in with email & password or Google to view orders, returns, and synced wishlist.'}
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex border-b border-neutral-200 gap-6" role="tablist" aria-label="Authentication mode">
        {[
          { id: 'signin' as const, label: 'Sign In' },
          { id: 'signup' as const, label: 'Create Account' },
          { id: 'reset' as const, label: 'Forgot Password' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={authTab === item.id}
            onClick={() => {
              setAuthTab(item.id);
              setFeedback(null);
            }}
            className={`pb-2.5 text-[11px] tracking-[0.16em] uppercase border-b-2 transition-colors ${
              authTab === item.id
                ? 'border-neutral-950 text-neutral-950 font-medium'
                : 'border-transparent text-neutral-500 hover:text-neutral-950'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {authTab === 'signup' && (
          <div>
            <label
              htmlFor={`auth-name-${modeLabel}`}
              className="block text-[11px] tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
            >
              Full Name
            </label>
            <input
              id={`auth-name-${modeLabel}`}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full border border-neutral-300 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-950"
            />
          </div>
        )}

        <div>
          <label
            htmlFor={`auth-email-${modeLabel}`}
            className="block text-[11px] tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
          >
            Email Address
          </label>
          <input
            id={`auth-email-${modeLabel}`}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full border border-neutral-300 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-950"
          />
        </div>

        {authTab !== 'reset' && (
          <div>
            <label
              htmlFor={`auth-pass-${modeLabel}`}
              className="block text-[11px] tracking-[0.14em] uppercase text-neutral-600 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id={`auth-pass-${modeLabel}`}
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full border border-neutral-300 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-neutral-950"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-950"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <div
            role="alert"
            className={`p-3 border text-xs leading-relaxed ${
              feedback.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-neutral-300 bg-neutral-50 text-neutral-700'
            }`}
          >
            <p>{feedback.text}</p>
            {feedback.consoleSetupNeeded && (
              <p className="mt-1.5 text-[11px] text-neutral-600">
                Open Firebase Console → Authentication → Sign-in method → Enable Email/Password.
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 bg-neutral-950 text-white text-xs tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors disabled:opacity-50"
        >
          {busy
            ? 'Please wait...'
            : authTab === 'signin'
              ? 'Sign In with Email'
              : authTab === 'signup'
                ? 'Create Account'
                : 'Send Reset Email'}
        </button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-neutral-200" />
        <span className="shrink mx-3 text-[10px] tracking-[0.2em] uppercase text-neutral-400">
          Or
        </span>
        <div className="flex-grow border-t border-neutral-200" />
      </div>

      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        className="w-full py-3 border border-neutral-300 text-neutral-950 text-xs tracking-[0.18em] uppercase hover:border-neutral-950 transition-colors"
      >
        Continue with Google
      </button>
    </div>
  );
}
