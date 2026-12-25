import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowRight, ChefHat, ShieldCheck, ShoppingBag } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { auth, db, googleProvider } from '../lib/firebase';
import { SafeImage } from './SafeImage';

interface AuthViewProps {
  onSuccess: () => void;
  defaultStaffMode?: boolean;
}

export function AuthView({ onSuccess, defaultStaffMode = false }: AuthViewProps) {
  const [loginPortal, setLoginPortal] = useState<'standard' | 'staff'>(
    defaultStaffMode ? 'staff' : 'standard'
  );
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in was canceled before completion.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the sign-in window. Please allow popups and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in with Google right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (mode === 'register' && (!name.trim() || password.length < 6)) {
      setError('Please provide your full name and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        setError(
          'Account created. Please verify your email address in your inbox, or continue with Google Sign-In for immediate access.'
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onSuccess();
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Please use "Continue with Google" below for instant verified access.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setError('Incorrect email or password. Please check your details and try again.');
      } else if (code === 'auth/email-already-in-use') {
        setError('An account already exists with this email. Switch to Sign In instead.');
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStaffSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setNeedsVerifyEmail(false);

    if (!staffEmail.trim() || !staffPassword) {
      setError('Please enter your assigned Kitchen Staff email and password.');
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, staffEmail.trim().toLowerCase(), staffPassword);

      if (!cred.user.emailVerified) {
        setNeedsVerifyEmail(true);
        setError(
          'Please verify your assigned email address first. Click the link sent to your inbox, then sign in again.'
        );
        return;
      }

      // Verify assigned Kitchen Staff role from backend profile document
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      const userData = snap.exists() ? snap.data() : null;
      const role = userData ? (userData.role as string) : 'customer';

      if (role !== 'kitchen' && role !== 'owner') {
        await signOut(auth);
        setError(
          'This account does not have Kitchen Staff access. Please contact Cake+ Admin or use the Customer login.'
        );
        return;
      }

      if (role === 'kitchen' && userData?.employmentStatus === 'Inactive') {
        await signOut(auth);
        setError(
          'This Kitchen Staff account has been deactivated. Please contact the Cake+ Admin.'
        );
        return;
      }

      onSuccess();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Please ask the Cake+ Admin to enable it under Authentication → Sign-in method.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid Kitchen Staff email or password. Please check with the Cake+ Admin.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in as Kitchen Staff.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendStaffVerification = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setBusy(true);
    setInfoMsg(null);
    try {
      await sendEmailVerification(user);
      await signOut(auth);
      setNeedsVerifyEmail(false);
      setError(null);
      setInfoMsg('Verification email sent. Please confirm it in your inbox and sign in again.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden">
        <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[540px] bg-[#E34F4D]">
          <SafeImage
            src="https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png"
            alt="Cake Plus celebration cake"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-8 text-white">
            <img
              src={CAKEPLUS_BRAND.logoUrl}
              alt="Cake Plus"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain object-left mb-3 bg-white/95 px-2.5 py-1 rounded-lg self-start"
            />
            <h2 className="font-display text-2xl sm:text-3xl leading-tight mb-2">
              Order cakes, track prep, and stay notified.
            </h2>
            <p className="text-sm text-white/90 leading-relaxed">
              Role-based access for Cake Plus customers, owner/admin, and kitchen staff in Tiruppur.
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setLoginPortal('standard');
                setError(null);
                setInfoMsg(null);
                setNeedsVerifyEmail(false);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                loginPortal === 'standard'
                  ? 'bg-[#E34F4D] text-white'
                  : 'text-[#4A4A4A] hover:text-[#303030]'
              }`}
            >
              Customer / Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginPortal('staff');
                setError(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                loginPortal === 'staff'
                  ? 'bg-[#303030] text-white'
                  : 'text-[#4A4A4A] hover:text-[#303030]'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Kitchen Staff</span>
            </button>
          </div>

          {loginPortal === 'standard' ? (
            <>
              <h1 className="font-display text-3xl text-[#303030] mb-2">
                {mode === 'login' ? 'Welcome to Cake+' : 'Create Account'}
              </h1>
              <p className="text-sm text-[#4A4A4A] mb-6 leading-relaxed">
                Sign in with Google for instant verified access. Authorized Owner and Kitchen Staff
                accounts automatically open their dedicated dashboards.
              </p>

              <div className="grid grid-cols-3 gap-3 mb-7 pb-7 border-b border-[#FFDBE2] text-xs">
                <div className="space-y-1">
                  <ShoppingBag className="w-4 h-4 text-[#E34F4D]" />
                  <p className="font-semibold text-[#303030]">Customer</p>
                  <p className="text-[#4A4A4A]">Order &amp; track cakes</p>
                </div>
                <div className="space-y-1">
                  <ShieldCheck className="w-4 h-4 text-[#E34F4D]" />
                  <p className="font-semibold text-[#303030]">Owner</p>
                  <p className="text-[#4A4A4A]">Products &amp; orders</p>
                </div>
                <div className="space-y-1">
                  <ChefHat className="w-4 h-4 text-[#E34F4D]" />
                  <p className="font-semibold text-[#303030]">Kitchen</p>
                  <p className="text-[#4A4A4A]">Prep &amp; reminders</p>
                </div>
              </div>

              {error && (
                <div className="mb-5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span>{busy ? 'Connecting...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#F4C4CF]" />
                <span className="text-xs text-[#4A4A4A]">or</span>
                <div className="h-px flex-1 bg-[#F4C4CF]" />
              </div>

              <button
                type="button"
                onClick={() => setShowEmailForm((prev) => !prev)}
                className="w-full py-2.5 px-4 text-xs font-semibold text-[#303030] border border-[#F4C4CF] rounded-xl hover:bg-[#FFF7F8] transition-colors cursor-pointer"
              >
                {showEmailForm ? 'Hide Email & Password Form' : 'Log In / Register with Email & Password'}
              </button>

              {showEmailForm && (
                <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3.5">
                  <div className="flex gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl mb-3">
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        mode === 'login' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
                      }`}
                    >
                      Log In
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('register')}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        mode === 'register' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
                      }`}
                    >
                      Register
                    </button>
                  </div>

                  {mode === 'register' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Mobile number"
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                  )}

                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-[#303030] text-white text-sm font-semibold rounded-xl hover:bg-[#1a1a1a] cursor-pointer disabled:opacity-60"
                  >
                    {mode === 'login' ? 'Log In with Email' : 'Create Customer Account'}
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#E34F4D]">
                  <ChefHat className="w-4 h-4" />
                  <span>Cake+ Team Access</span>
                </div>
                <h1 className="font-display text-3xl text-[#303030]">Kitchen Staff Login</h1>
                <p className="text-sm text-[#4A4A4A] leading-relaxed">
                  Sign in using your assigned staff email and password to view your assigned cake
                  orders and update preparation status.
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed space-y-2">
                  <p>{error}</p>
                  {needsVerifyEmail && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendStaffVerification}
                      className="px-3 py-1.5 bg-white border border-[#FCA5A5] text-[#991B1B] font-semibold rounded-lg cursor-pointer hover:bg-[#FEE2E2]"
                    >
                      Resend Verification Email
                    </button>
                  )}
                </div>
              )}

              {infoMsg && (
                <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleStaffSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Staff Email
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-[#FFF7F8] focus:bg-white focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-[#FFF7F8] focus:bg-white focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 px-5 bg-[#303030] hover:bg-[#1a1a1a] text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <span>{busy ? 'Signing in...' : 'Sign In to Kitchen Dashboard'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-xs text-[#6E6E6E] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl px-4 py-3 leading-relaxed">
                Kitchen Staff accounts cannot self-register. Accounts are created and managed only
                by the Cake+ Admin.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
