import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, ArrowRight, ChefHat, Eye, EyeOff, X } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { auth, db, googleProvider } from '../lib/firebase';
import { ensureUserProfile, updateUserProfile } from '../lib/firestoreService';
import { isKitchenRole, type UserProfile } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface AuthViewProps {
  onSuccess: (toastMessage?: string) => void;
  defaultStaffMode?: boolean;
  completionProfile?: UserProfile | null;
  onNavigateStaffLogin?: () => void;
}

type AuthScreen = 'email-login' | 'register' | 'forgot' | 'complete-profile';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!/^[+]?[\d\s\-()]{7,20}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function isValidBirthDate(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!y || !m || !d || y < 1900) return false;
  const dateObj = new Date(y, m - 1, d);
  if (
    dateObj.getFullYear() !== y ||
    dateObj.getMonth() !== m - 1 ||
    dateObj.getDate() !== d
  ) {
    return false;
  }
  return trimmed <= getTodayIso();
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 text-sm text-[#303030] placeholder:text-[#8E8E8E] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:bg-white focus:outline-none focus:border-[#E34F4D] focus:ring-2 focus:ring-[#E34F4D]/15 transition-colors';

export function AuthView({
  onSuccess,
  defaultStaffMode = false,
  completionProfile = null,
  onNavigateStaffLogin,
}: AuthViewProps) {
  const loginPortal: 'standard' | 'staff' = defaultStaffMode ? 'staff' : 'standard';
  const [screen, setScreen] = useState<AuthScreen>(
    completionProfile ? 'complete-profile' : 'email-login'
  );
  const [activeCompletionProfile, setActiveCompletionProfile] = useState<UserProfile | null>(
    completionProfile
  );

  // Customer / Owner email auth fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(completionProfile?.phone ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(completionProfile?.dateOfBirth ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password field
  const [resetEmail, setResetEmail] = useState('');

  // Staff direct login fields (preserved for direct #kitchen route only)
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');

  const [needsVerifyEmail, setNeedsVerifyEmail] = useState(false);
  const [showStaffLoginLink, setShowStaffLoginLink] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goToStaffLogin = () => {
    if (onNavigateStaffLogin) {
      onNavigateStaffLogin();
    } else {
      window.location.hash = '#staff-login';
    }
  };

  useEffect(() => {
    if (completionProfile) {
      setActiveCompletionProfile(completionProfile);
      setPhone(completionProfile.phone ?? '');
      setDateOfBirth(completionProfile.dateOfBirth ?? '');
      setScreen('complete-profile');
      setError(null);
      setInfoMsg(null);
    }
  }, [completionProfile]);

  const switchScreen = (next: AuthScreen) => {
    setScreen(next);
    setError(null);
    setInfoMsg(null);
    setNeedsVerifyEmail(false);
    setShowStaffLoginLink(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (next === 'email-login') {
      setEmail('');
      setPassword('');
    } else if (next === 'register') {
      setName('');
      setEmail('');
      setPhone('');
      setDateOfBirth('');
      setPassword('');
      setConfirmPassword('');
      setAcceptedTerms(false);
    } else if (next === 'forgot') {
      setResetEmail('');
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfoMsg(null);
    setNeedsVerifyEmail(false);
    setShowStaffLoginLink(false);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const userEmail = cred.user.email?.trim() ?? '';
      if (userEmail) {
        const displayName = cred.user.displayName?.trim() || userEmail.split('@')[0];
        const profile = await ensureUserProfile(cred.user.uid, userEmail, displayName);
        if (isKitchenRole(profile.role)) {
          await signOut(auth);
          setShowStaffLoginLink(true);
          setError(
            'This email address is assigned to a Kitchen Staff account. Please sign in through the Kitchen Staff Login page.'
          );
          return;
        }
        if (
          profile.role === 'customer' &&
          (!profile.phone?.trim() || !profile.dateOfBirth?.trim())
        ) {
          setActiveCompletionProfile(profile);
          setPhone(profile.phone ?? '');
          setDateOfBirth(profile.dateOfBirth ?? '');
          setScreen('complete-profile');
          return;
        }
      }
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

  const handleCompleteProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const target = activeCompletionProfile;
    if (!target) {
      setError('Unable to load your profile. Please sign in again.');
      return;
    }

    const needPhone = !target.phone?.trim();
    const needDob = !target.dateOfBirth?.trim();
    const finalPhone = needPhone ? phone.trim() : target.phone!.trim();
    const finalDob = needDob ? dateOfBirth.trim() : target.dateOfBirth!.trim();

    if (!isValidPhone(finalPhone)) {
      setError('Please enter a valid phone number (7 to 15 digits).');
      return;
    }
    if (!isValidBirthDate(finalDob)) {
      setError('Please select a valid date of birth.');
      return;
    }

    setBusy(true);
    try {
      await updateUserProfile(target.uid, {
        phone: finalPhone,
        dateOfBirth: finalDob,
      });
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save your details. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancelCompletion = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      setActiveCompletionProfile(null);
      setPhone('');
      setDateOfBirth('');
      switchScreen('email-login');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setNeedsVerifyEmail(false);
    setShowStaffLoginLink(false);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      const profile = await ensureUserProfile(
        cred.user.uid,
        normalizedEmail,
        cred.user.displayName || normalizedEmail.split('@')[0]
      );

      if (isKitchenRole(profile.role)) {
        await signOut(auth);
        setShowStaffLoginLink(true);
        setError(
          'This email address is assigned to a Kitchen Staff account and cannot use the Customer login. Please sign in through the Kitchen Staff Login page.'
        );
        return;
      }

      if (profile.role === 'owner' && !cred.user.emailVerified) {
        setNeedsVerifyEmail(true);
        setError(
          'Please verify your email address before signing in. Check your inbox for the verification link, or resend it below.'
        );
        return;
      }

      if (
        profile.role === 'customer' &&
        (!profile.phone?.trim() || !profile.dateOfBirth?.trim())
      ) {
        setActiveCompletionProfile(profile);
        setPhone(profile.phone ?? '');
        setDateOfBirth(profile.dateOfBirth ?? '');
        setScreen('complete-profile');
        return;
      }

      setEmail('');
      setPassword('');
      onSuccess('Welcome back to Cake+!');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email & Password sign-in is not yet enabled in Firebase Console. Please use "Continue with Google" for instant verified access.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Incorrect email or password. Please check your credentials and try again.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.');
      } else if (code === 'auth/network-request-failed') {
        setError('Network error. Please check your internet connection and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setNeedsVerifyEmail(false);
    setShowStaffLoginLink(false);

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    const trimmedDob = dateOfBirth.trim();

    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!isValidPhone(trimmedPhone)) {
      setError('Please enter a valid phone number (7 to 15 digits).');
      return;
    }
    if (!isValidBirthDate(trimmedDob)) {
      setError('Please select a valid date of birth.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter both password fields.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please agree to the Terms and Conditions to create your account.');
      return;
    }

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      await updateProfile(cred.user, { displayName: trimmedName });
      await ensureUserProfile(cred.user.uid, normalizedEmail, trimmedName, {
        phone: trimmedPhone,
        dateOfBirth: trimmedDob,
      });
      await updateUserProfile(cred.user.uid, {
        name: trimmedName,
        phone: trimmedPhone,
        dateOfBirth: trimmedDob,
      });

      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-blocking: customer remains signed in and enters Cake+ homepage immediately
      }

      setName('');
      setEmail('');
      setPhone('');
      setDateOfBirth('');
      setPassword('');
      setConfirmPassword('');
      setAcceptedTerms(false);

      onSuccess(
        `Welcome to Cake+, ${trimmedName}! Your account is ready. Please verify your email from your inbox when convenient.`
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email & Password registration is not yet enabled in Firebase Console. Please use "Continue with Google" for instant verified access.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setShowStaffLoginLink(true);
        setError(
          'An account already exists with this email address. Customers can sign in below. If this email is assigned to Kitchen Staff, please use the Kitchen Staff Login page.'
        );
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password with at least 6 characters.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/network-request-failed') {
        setError('Network error. Please check your internet connection and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to create your account right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const normalizedEmail = resetEmail.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      setInfoMsg(
        `Password reset link sent to ${normalizedEmail}. Please check your inbox (and spam folder) to reset your password.`
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many requests. Please wait a moment before trying again.');
      } else if (code === 'auth/user-not-found') {
        setInfoMsg(
          `If an account is registered with ${normalizedEmail}, a password reset link has been sent.`
        );
      } else if (code === 'auth/network-request-failed') {
        setError('Network error. Please check your internet connection and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to send reset email right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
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
      const cred = await signInWithEmailAndPassword(
        auth,
        staffEmail.trim().toLowerCase(),
        staffPassword
      );

      if (!cred.user.emailVerified) {
        setNeedsVerifyEmail(true);
        setError(
          'Please verify your assigned email address first. Click the link sent to your inbox, then sign in again.'
        );
        return;
      }

      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      const userData = snap.exists() ? snap.data() : null;
      const role = userData ? (userData.role as string) : 'customer';

      if (!isKitchenRole(role) && role !== 'owner') {
        await signOut(auth);
        setError(
          'This account does not have Kitchen Staff access. Please contact Cake+ Owner or use the Customer login.'
        );
        return;
      }

      if (isKitchenRole(role) && userData?.employmentStatus === 'Inactive') {
        await signOut(auth);
        setError(
          'This Kitchen Staff account has been deactivated. Please contact the Cake+ Owner.'
        );
        return;
      }

      setStaffEmail('');
      setStaffPassword('');
      onSuccess(
        isKitchenRole(role) ? 'Welcome to the Cake+ Kitchen Dashboard!' : undefined
      );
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

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden shadow-xs">
        {/* Left Bakery Visual Column — preserved exactly */}
        <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[560px] bg-[#E34F4D]">
          <SafeImage
            src="https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png"
            alt="Cake Plus celebration cake"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-6 sm:p-8 text-white">
            <img
              src={CAKEPLUS_BRAND.logoUrl}
              alt="Cake Plus"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain object-left mb-3 bg-white/95 px-2.5 py-1 rounded-lg self-start"
            />
            <h2 className="font-display text-2xl sm:text-3xl leading-tight mb-2">
              Every Celebration Deserves Something Sweet!
            </h2>
            <p className="text-sm text-white/90 leading-relaxed">
              Discover delicious cakes, freshly baked treats and beautiful creations made to make
              your special moments memorable.
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center bg-[#FFF7F8]/60">
          {loginPortal === 'standard' ? (
            <>
              {screen === 'email-login' && (
                <div className="bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs">
                  <h1 className="font-display text-3xl text-[#303030] mb-1.5">Welcome Back!</h1>
                  <p className="text-sm text-[#4A4A4A] mb-6 leading-relaxed">
                    Sign in to continue exploring your favourite cakes and treats.
                  </p>

                  {error && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed space-y-2">
                      <p>{error}</p>
                      <div className="flex flex-wrap gap-2">
                        {needsVerifyEmail && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleResendVerification}
                            className="px-3 py-1.5 bg-white border border-[#FCA5A5] text-[#991B1B] font-semibold rounded-lg cursor-pointer hover:bg-[#FEE2E2] transition-colors"
                          >
                            Resend Verification Email
                          </button>
                        )}
                        {showStaffLoginLink && (
                          <button
                            type="button"
                            onClick={goToStaffLogin}
                            className="px-3 py-1.5 bg-[#303030] text-white font-semibold rounded-lg cursor-pointer hover:bg-[#1a1a1a] transition-colors inline-flex items-center gap-1.5"
                          >
                            <ChefHat className="w-3.5 h-3.5" />
                            Go to Kitchen Staff Login
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {infoMsg && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                      {infoMsg}
                    </div>
                  )}

                  <form onSubmit={handleEmailLogin} autoComplete="off" className="space-y-4">
                    <div>
                      <label
                        htmlFor="cp-login-email"
                        className="block text-xs font-semibold text-[#303030] mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="cp-login-email"
                        type="email"
                        required
                        autoComplete="off"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="cp-login-password"
                          className="block text-xs font-semibold text-[#303030]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => switchScreen('forgot')}
                          className="text-xs font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="cp-login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className={`${INPUT_CLASS} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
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
                      disabled={busy}
                      className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <span>{busy ? 'Signing In...' : 'Sign In'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#F4C4CF]" />
                    <span className="text-xs font-medium text-[#6E6E6E]">OR</span>
                    <div className="h-px flex-1 bg-[#F4C4CF]" />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="w-full py-2.5 px-4 bg-white text-[#303030] text-sm font-semibold border border-[#F4C4CF] rounded-xl hover:bg-[#FFF7F8] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <span>Continue with Google</span>
                  </button>

                  <p className="mt-5 text-center text-xs text-[#4A4A4A]">
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchScreen('register')}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Create Account
                    </button>
                  </p>
                </div>
              )}

              {screen === 'register' && (
                <div className="bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs">
                  <h1 className="font-display text-2xl sm:text-3xl text-[#303030] mb-1.5">
                    Create Your Cake+ Account
                  </h1>
                  <p className="text-sm text-[#4A4A4A] mb-5 leading-relaxed">
                    Join Cake+ and make every celebration sweeter.
                  </p>

                  {error && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed space-y-2">
                      <p>{error}</p>
                      {showStaffLoginLink && (
                        <button
                          type="button"
                          onClick={goToStaffLogin}
                          className="px-3 py-1.5 bg-[#303030] text-white font-semibold rounded-lg cursor-pointer hover:bg-[#1a1a1a] transition-colors inline-flex items-center gap-1.5"
                        >
                          <ChefHat className="w-3.5 h-3.5" />
                          Go to Kitchen Staff Login
                        </button>
                      )}
                    </div>
                  )}

                  {infoMsg && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                      {infoMsg}
                    </div>
                  )}

                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="cp-reg-name"
                        className="block text-xs font-semibold text-[#303030] mb-1"
                      >
                        Full Name
                      </label>
                      <input
                        id="cp-reg-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="cp-reg-email"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Email Address
                        </label>
                        <input
                          id="cp-reg-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cp-reg-phone"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Phone Number
                        </label>
                        <input
                          id="cp-reg-phone"
                          type="tel"
                          required
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Mobile number"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="cp-reg-dob"
                        className="block text-xs font-semibold text-[#303030] mb-1"
                      >
                        Date of Birth (Birthday)
                      </label>
                      <input
                        id="cp-reg-dob"
                        type="date"
                        required
                        max={getTodayIso()}
                        min="1900-01-01"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="cp-reg-password"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="cp-reg-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Min 6 characters"
                            className={`${INPUT_CLASS} pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="cp-reg-confirm"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Confirm Password
                        </label>
                        <div className="relative">
                          <input
                            id="cp-reg-confirm"
                            type={showConfirmPassword ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className={`${INPUT_CLASS} pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 pt-1 text-xs text-[#4A4A4A] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#F4C4CF] accent-[#E34F4D] cursor-pointer shrink-0"
                      />
                      <span className="leading-relaxed">
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] underline underline-offset-2 cursor-pointer"
                        >
                          Terms &amp; Conditions
                        </button>{' '}
                        of Cake Plus.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <span>{busy ? 'Creating Account...' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="my-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#F4C4CF]" />
                    <span className="text-xs font-medium text-[#6E6E6E]">OR</span>
                    <div className="h-px flex-1 bg-[#F4C4CF]" />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="w-full py-2.5 px-4 bg-white text-[#303030] text-sm font-semibold border border-[#F4C4CF] rounded-xl hover:bg-[#FFF7F8] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <span>Continue with Google</span>
                  </button>

                  <p className="mt-4 text-center text-xs text-[#4A4A4A]">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchScreen('email-login')}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Sign In
                    </button>
                  </p>
                </div>
              )}

              {screen === 'complete-profile' && activeCompletionProfile && (
                <div className="bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs">
                  <h1 className="font-display text-2xl sm:text-3xl text-[#303030] mb-1.5">
                    Complete Your Profile
                  </h1>
                  <p className="text-sm text-[#4A4A4A] mb-5 leading-relaxed">
                    Please provide your missing contact details to finish setting up your Cake+
                    account.
                  </p>

                  {error && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleCompleteProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={activeCompletionProfile.name}
                          className="w-full px-4 py-2.5 text-sm text-[#4A4A4A] bg-[#FFF7F8]/60 border border-[#F4C4CF]/70 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          readOnly
                          value={activeCompletionProfile.email}
                          className="w-full px-4 py-2.5 text-sm text-[#4A4A4A] bg-[#FFF7F8]/60 border border-[#F4C4CF]/70 rounded-xl"
                        />
                      </div>
                    </div>

                    {!activeCompletionProfile.phone?.trim() && (
                      <div>
                        <label
                          htmlFor="cp-complete-phone"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Phone Number
                        </label>
                        <input
                          id="cp-complete-phone"
                          type="tel"
                          required
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Mobile number"
                          className={INPUT_CLASS}
                        />
                      </div>
                    )}

                    {!activeCompletionProfile.dateOfBirth?.trim() && (
                      <div>
                        <label
                          htmlFor="cp-complete-dob"
                          className="block text-xs font-semibold text-[#303030] mb-1"
                        >
                          Date of Birth (Birthday)
                        </label>
                        <input
                          id="cp-complete-dob"
                          type="date"
                          required
                          max={getTodayIso()}
                          min="1900-01-01"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <span>{busy ? 'Saving...' : 'Save & Continue'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <p className="mt-4 text-center text-xs text-[#4A4A4A]">
                    Wrong account?{' '}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCancelCompletion()}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </p>
                </div>
              )}

              {screen === 'forgot' && (
                <div className="bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs">
                  <button
                    type="button"
                    onClick={() => switchScreen('email-login')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E34F4D] hover:text-[#c93e3c] mb-5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>

                  <h1 className="font-display text-3xl text-[#303030] mb-1.5">Reset Password</h1>
                  <p className="text-sm text-[#4A4A4A] mb-6 leading-relaxed">
                    Enter your registered email address and we&apos;ll send you a link to reset your
                    password.
                  </p>

                  {error && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                      {error}
                    </div>
                  )}

                  {infoMsg && (
                    <div className="mb-4 p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                      {infoMsg}
                    </div>
                  )}

                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <label
                        htmlFor="cp-reset-email"
                        className="block text-xs font-semibold text-[#303030] mb-1.5"
                      >
                        Registered Email Address
                      </label>
                      <input
                        id="cp-reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <span>{busy ? 'Sending Link...' : 'Send Reset Link'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <p className="mt-5 text-center text-xs text-[#4A4A4A]">
                    Remembered your password?{' '}
                    <button
                      type="button"
                      onClick={() => switchScreen('email-login')}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Sign In
                    </button>
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5 bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs">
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
                      onClick={handleResendVerification}
                      className="px-3 py-1.5 bg-white border border-[#FCA5A5] text-[#991B1B] font-semibold rounded-lg cursor-pointer hover:bg-[#FEE2E2] transition-colors"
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
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#303030]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfoMsg(null);
                        const target = staffEmail.trim().toLowerCase();
                        if (!target || !isValidEmail(target)) {
                          setError('Enter your registered staff email above first, then click Forgot Password.');
                          return;
                        }
                        setBusy(true);
                        sendPasswordResetEmail(auth, target)
                          .then(() =>
                            setInfoMsg(`Password reset email sent to ${target}. Check your inbox.`)
                          )
                          .catch(() =>
                            setError('Unable to send password reset email right now. Please try again.')
                          )
                          .finally(() => setBusy(false));
                      }}
                      className="text-xs font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${INPUT_CLASS} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 px-5 bg-[#303030] hover:bg-[#1a1a1a] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <span>{busy ? 'Signing in...' : 'Sign In to Kitchen Dashboard'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-xs text-[#6E6E6E] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl px-4 py-3 leading-relaxed">
                Kitchen Staff accounts are invite-only and cannot self-register. Activate your
                account using the link emailed by the Cake+ Owner.
              </p>
            </div>
          )}
        </div>
      </div>

      {showTermsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cake Plus Terms and Conditions"
          onClick={() => setShowTermsModal(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#FFDBE2]">
              <h2 className="font-display text-xl text-[#303030]">Terms &amp; Conditions</h2>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                aria-label="Close terms"
                className="w-8 h-8 rounded-full bg-[#FFF7F8] border border-[#F4C4CF] text-[#303030] hover:bg-[#E34F4D] hover:text-white hover:border-[#E34F4D] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm text-[#4A4A4A] leading-relaxed">
              <p>
                By creating a Cake Plus account, you agree to provide accurate contact and delivery
                details so our bakery team can prepare and deliver your orders smoothly.
              </p>
              <p>
                Custom cake orders are baked fresh to order and require confirmation of design,
                flavour, and pickup or delivery timing. Your account credentials remain private and
                protected by Firebase Authentication.
              </p>
            </div>
            <div className="px-6 py-4 bg-[#FFF7F8] border-t border-[#FFDBE2] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#303030] border border-[#F4C4CF] bg-white rounded-xl hover:bg-[#FFDBE2]/40 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setShowTermsModal(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E34F4D] rounded-xl hover:bg-[#c93e3c] cursor-pointer"
              >
                Agree &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
