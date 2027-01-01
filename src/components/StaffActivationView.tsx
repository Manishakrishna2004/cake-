import { useEffect, useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Eye,
  EyeOff,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { auth } from '../lib/firebase';
import {
  activateExistingStaffInvitation,
  activateStaffInvitation,
  fetchStaffInvitationByRawToken,
} from '../lib/staffInviteService';
import { getBranchLabel, type StaffInvitation } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface StaffActivationViewProps {
  token: string;
  onGoToStaffLogin: () => void;
  onGoHome: () => void;
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 text-sm text-[#303030] placeholder:text-[#8E8E8E] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:bg-white focus:outline-none focus:border-[#E34F4D] focus:ring-2 focus:ring-[#E34F4D]/15 transition-colors';

export function StaffActivationView({
  token,
  onGoToStaffLogin,
  onGoHome,
}: StaffActivationViewProps) {
  const [loading, setLoading] = useState(true);
  const [invitation, setInvitation] = useState<StaffInvitation | null>(null);
  const [invalidReason, setInvalidReason] = useState<
    'invalid' | 'used' | 'revoked' | 'expired' | 'network' | null
  >(null);
  const [retryCount, setRetryCount] = useState(0);

  // Standard new-account activation fields
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Existing-account authenticated conversion fields
  const [existingMode, setExistingMode] = useState(false);
  const [existingNotice, setExistingNotice] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activated, setActivated] = useState<{
    email: string;
    name: string;
    branch?: string;
    jobRole?: string;
    verificationSent: boolean;
    convertedFromCustomer?: boolean;
    passwordUpdated?: boolean;
    alreadyKitchenStaff?: boolean;
    needsPasswordSetup?: boolean;
    passwordSetupEmailSent?: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResetSentMsg(null);
    setExistingNotice(null);
    setInvalidReason(null);
    setInvitation(null);
    setExistingMode(false);

    if (!token.trim()) {
      setInvalidReason('invalid');
      setLoading(false);
      return;
    }

    fetchStaffInvitationByRawToken(token)
      .then((res) => {
        if (cancelled) return;
        if (res.reason || !res.invitation) {
          setInvalidReason(res.reason || 'invalid');
          setInvitation(res.invitation);
        } else {
          setInvitation(res.invitation);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInvalidReason('network');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, retryCount]);

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSentMsg(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter both fields.');
      return;
    }

    setBusy(true);
    try {
      const result = await activateStaffInvitation(token, password);
      setActivated({
        ...result,
        branch: invitation?.branch,
        jobRole: invitation?.jobRole,
        passwordUpdated: true,
      });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof Error && err.name === 'ExistingAccountActivationError') {
        // Carry over the user's chosen password into the optional "New Kitchen Staff Password" fields
        // so they only need to verify ownership of the existing account.
        setNewPassword(password);
        setConfirmNewPassword(confirmPassword);
        setPassword('');
        setConfirmPassword('');
        setExistingMode(true);
        setExistingNotice(
          'An existing Cake+ account already uses this email. Verify ownership below with your current password or Google to convert it to Kitchen Staff.'
        );
        setError(null);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to activate your staff account. Please try again.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConvertWithPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSentMsg(null);

    if (!currentPassword) {
      setError('Please enter your current account password to verify ownership.');
      return;
    }
    const trimmedNew = newPassword.trim();
    if (trimmedNew && trimmedNew.length < 8) {
      setError('New Kitchen Staff password must be at least 8 characters long.');
      return;
    }
    if (trimmedNew && newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      const result = await activateExistingStaffInvitation({
        rawToken: token,
        method: 'password',
        currentPassword,
        newPassword: trimmedNew || undefined,
      });
      setActivated(result);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify and convert your existing account.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConvertWithGoogle = async () => {
    setError(null);
    setResetSentMsg(null);

    const trimmedNew = newPassword.trim();
    if (trimmedNew && trimmedNew.length < 8) {
      setError('New Kitchen Staff password must be at least 8 characters long.');
      return;
    }
    if (trimmedNew && newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      const result = await activateExistingStaffInvitation({
        rawToken: token,
        method: 'google',
        newPassword: trimmedNew || undefined,
      });
      setActivated(result);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify with Google and convert your account.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    const rawEmail = invitation?.email || activated?.email || '';
    if (!rawEmail) return;
    setError(null);
    setResetSentMsg(null);
    setBusy(true);
    try {
      const targetEmail = rawEmail.trim().toLowerCase();
      await sendPasswordResetEmail(auth, targetEmail);
      setResetSentMsg(
        `Password setup/reset link sent to ${targetEmail}. Check your inbox (and spam folder) to set your private password, then sign in on Kitchen Staff Login.`
      );
    } catch {
      setError('Unable to send a password reset email right now. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const activeSessionMismatch = Boolean(
    auth.currentUser?.email &&
      invitation?.email &&
      auth.currentUser.email.trim().toLowerCase() !== invitation.email.trim().toLowerCase()
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden shadow-xs">
        {/* Left Bakery Visual Column — identical to Cake+ Login */}
        <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[540px] bg-[#E34F4D]">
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
              Welcome to the Cake+ Kitchen Team
            </h2>
            <p className="text-sm text-white/90 leading-relaxed">
              Activate your staff account and privately manage your own password to access your
              branch orders and daily preparation schedule.
            </p>
          </div>
        </div>

        {/* Right Activation Form Column */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center bg-[#FFF7F8]/60">
          <div className="bg-white border border-[#F4C4CF]/80 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
            {loading ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-8 h-8 border-2 border-[#F4C4CF] border-t-[#E34F4D] rounded-full animate-spin mx-auto" />
                <p className="text-sm text-[#4A4A4A]">Verifying your invitation link...</p>
              </div>
            ) : activated ? (
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#166534]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {activated.alreadyKitchenStaff
                      ? 'Kitchen Staff Account Ready'
                      : activated.convertedFromCustomer
                        ? 'Converted & Activated'
                        : 'Account Activated'}
                  </span>
                </div>
                <h1 className="font-display text-3xl text-[#303030]">
                  You&apos;re All Set, {activated.name}!
                </h1>
                <p className="text-sm text-[#4A4A4A] leading-relaxed">
                  Your Cake+ Kitchen Staff account (<strong>{activated.email}</strong>) is now
                  active
                  {activated.branch ? (
                    <>
                      {' '}
                      for <strong>{getBranchLabel(activated.branch)}</strong>
                    </>
                  ) : null}
                  {activated.jobRole ? (
                    <>
                      {' '}
                      as <strong>{activated.jobRole}</strong>
                    </>
                  ) : null}
                  .
                  {activated.convertedFromCustomer && (
                    <>
                      {' '}
                      Your existing account ID has been preserved, customer-only access has been
                      removed, and historical order records remain safely archived with the Owner.
                    </>
                  )}
                </p>
                <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] text-xs text-[#303030] leading-relaxed space-y-2">
                  {activated.verificationSent ? (
                    <p>
                      We&apos;ve sent a verification email to <strong>{activated.email}</strong>.
                      Please click the link in your inbox (check Spam/Junk too), then sign in on the
                      Kitchen Staff Login page.
                    </p>
                  ) : null}
                  {activated.needsPasswordSetup ? (
                    <p>
                      {activated.passwordSetupEmailSent
                        ? `Your account originally used Google Sign-In, so we sent a password setup email to ${activated.email}. Use that link to create your private Kitchen Staff password (check Spam/Junk too), then sign in below.`
                        : `Your account originally used Google Sign-In and does not have a password yet. Click "Send Password Setup Email" below to create one before using Kitchen Staff Login.`}
                    </p>
                  ) : activated.passwordUpdated ? (
                    <p>
                      Your private Kitchen Staff password is set. Sign in on the Kitchen Staff Login
                      page to open your Kitchen Dashboard.
                    </p>
                  ) : !activated.verificationSent ? (
                    <p>
                      Sign in on the Kitchen Staff Login page using your email and existing password
                      to open your Kitchen Dashboard.
                    </p>
                  ) : null}
                </div>
                {resetSentMsg && (
                  <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                    {resetSentMsg}
                  </div>
                )}
                {error && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                    {error}
                  </div>
                )}
                {activated.needsPasswordSetup && !activated.passwordSetupEmailSent && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendResetEmail()}
                    className="w-full py-2.5 px-4 bg-white border border-[#F4C4CF] text-[#E34F4D] text-xs font-semibold rounded-xl hover:bg-[#FFF7F8] cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'Sending...' : 'Send Password Setup Email'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToStaffLogin}
                  className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Go to Kitchen Staff Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : invalidReason || !invitation ? (
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B91C1C]">
                  <ShieldAlert className="w-4 h-4" />
                  <span>
                    {invalidReason === 'network' ? 'Connection Issue' : 'Invitation Unavailable'}
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl text-[#303030]">
                  {invalidReason === 'network'
                    ? 'Could Not Verify Link'
                    : invalidReason === 'used'
                      ? 'Invitation Already Activated'
                      : invalidReason === 'expired'
                        ? 'Invitation Link Expired'
                        : invalidReason === 'revoked'
                          ? 'Invitation Replaced or Revoked'
                          : 'Invalid Activation Link'}
                </h1>
                <p className="text-sm text-[#4A4A4A] leading-relaxed">
                  {invalidReason === 'network'
                    ? 'We could not reach Cake+ to verify your invitation right now. Please check your internet connection and tap Retry.'
                    : invalidReason === 'used'
                      ? 'This single-use invitation has already been activated. Sign in with your email and the password you set.'
                      : invalidReason === 'expired'
                        ? 'This invitation link has passed its 72-hour validity window. Please ask the Cake+ Owner to resend your invitation.'
                        : invalidReason === 'revoked'
                          ? 'This invitation is no longer active because a newer link was sent, the account was converted, or the invitation was deactivated.'
                          : 'We could not verify this activation link. Please open the exact link provided by the Cake+ Owner.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  {invalidReason === 'network' ? (
                    <button
                      type="button"
                      onClick={() => setRetryCount((c) => c + 1)}
                      className="flex-1 py-2.5 px-4 bg-[#E34F4D] text-white text-xs font-semibold rounded-xl hover:bg-[#c93e3c] cursor-pointer"
                    >
                      Retry Verification
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToStaffLogin}
                      className="flex-1 py-2.5 px-4 bg-[#E34F4D] text-white text-xs font-semibold rounded-xl hover:bg-[#c93e3c] cursor-pointer"
                    >
                      Kitchen Staff Login
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="flex-1 py-2.5 px-4 bg-white border border-[#F4C4CF] text-[#303030] text-xs font-semibold rounded-xl hover:bg-[#FFF7F8] cursor-pointer"
                  >
                    Back to Cake+ Home
                  </button>
                </div>
              </div>
            ) : existingMode ? (
              <>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#166534]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Convert Existing Account</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl text-[#303030]">
                    Verify &amp; Convert to Staff
                  </h1>
                  <p className="text-sm text-[#4A4A4A] leading-relaxed">
                    An existing Cake+ Customer account uses <strong>{invitation.email}</strong>.
                    Verify ownership below to convert it to <strong>Kitchen Staff</strong> while
                    keeping the same account ID and preserving historical order records.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] space-y-1 text-xs">
                  <p className="text-[#303030]">
                    <strong>Name:</strong> {invitation.name}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Email:</strong> {invitation.email}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Branch:</strong> {getBranchLabel(invitation.branch)}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Job Role:</strong> {invitation.jobRole}
                  </p>
                </div>

                {activeSessionMismatch && (
                  <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] leading-relaxed">
                    Note: This browser is currently signed in as{' '}
                    <strong>{auth.currentUser?.email}</strong>. Completing verification will switch
                    this tab&apos;s session.
                  </div>
                )}

                {existingNotice && (
                  <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                    {existingNotice}
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                    {error}
                  </div>
                )}

                {resetSentMsg && (
                  <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] leading-relaxed">
                    {resetSentMsg}
                  </div>
                )}

                <form onSubmit={handleConvertWithPassword} autoComplete="off" className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="staff-existing-password"
                        className="block text-xs font-semibold text-[#303030]"
                      >
                        Current Account Password *
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSendResetEmail()}
                        className="text-[11px] font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer disabled:opacity-50"
                      >
                        Forgot current password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="staff-existing-password"
                        type={showCurrentPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter your existing Customer password"
                        className={`${INPUT_CLASS} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword((prev) => !prev)}
                        aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                      >
                        {showCurrentPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="staff-new-password"
                      className="block text-xs font-semibold text-[#303030] mb-1.5"
                    >
                      New Kitchen Staff Password (optional, min 8 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="staff-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        minLength={8}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Leave blank to keep current password"
                        className={`${INPUT_CLASS} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {newPassword.length > 0 && (
                    <div>
                      <label
                        htmlFor="staff-confirm-new-password"
                        className="block text-xs font-semibold text-[#303030] mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <input
                          id="staff-confirm-new-password"
                          type={showConfirmNewPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className={`${INPUT_CLASS} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmNewPassword((prev) => !prev)}
                          aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                        >
                          {showConfirmNewPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <span>
                      {busy ? 'Verifying & Converting...' : 'Verify & Convert to Kitchen Staff'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="relative flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#F4C4CF]" />
                  <span className="text-[11px] font-medium text-[#6E6E6E]">
                    Signed up with Google?
                  </span>
                  <div className="h-px flex-1 bg-[#F4C4CF]" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConvertWithGoogle()}
                  className="w-full py-2.5 px-4 bg-white text-[#303030] text-xs font-semibold border border-[#F4C4CF] rounded-xl hover:bg-[#FFF7F8] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <span>Verify with Google &amp; Convert Account</span>
                </button>
                <p className="text-[11px] text-[#6E6E6E] text-center leading-relaxed">
                  Tip: If this account was created with Google, enter a{' '}
                  <strong>New Kitchen Staff Password</strong> (8+ chars) above before clicking{' '}
                  <strong>Verify with Google</strong> so you can sign in on Kitchen Staff Login.
                </p>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#E34F4D]">
                    <ChefHat className="w-4 h-4" />
                    <span>Kitchen Staff Activation</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl text-[#303030]">
                    Activate Your Account
                  </h1>
                  <p className="text-sm text-[#4A4A4A] leading-relaxed">
                    Confirm your details below and create a private password only you know.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] space-y-1.5 text-xs">
                  <p className="text-[#303030]">
                    <strong>Name:</strong> {invitation.name}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Email:</strong> {invitation.email}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Branch:</strong> {getBranchLabel(invitation.branch)}
                  </p>
                  <p className="text-[#303030]">
                    <strong>Job Role:</strong> {invitation.jobRole}
                  </p>
                </div>

                {activeSessionMismatch && (
                  <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E] leading-relaxed">
                    Note: This browser is currently signed in as{' '}
                    <strong>{auth.currentUser?.email}</strong>. Activating this invitation will sign
                    out that session in this tab.
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed">
                    {error}
                  </div>
                )}

                <form onSubmit={handleActivate} autoComplete="off" className="space-y-4">
                  <div>
                    <label
                      htmlFor="staff-activate-password"
                      className="block text-xs font-semibold text-[#303030] mb-1.5"
                    >
                      Create Password (min 8 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="staff-activate-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create your private password"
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

                  <div>
                    <label
                      htmlFor="staff-activate-confirm"
                      className="block text-xs font-semibold text-[#303030] mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        id="staff-activate-confirm"
                        type={showConfirm ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className={`${INPUT_CLASS} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((prev) => !prev)}
                        aria-label={showConfirm ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 px-5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <span>{busy ? 'Activating Account...' : 'Activate Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="text-center space-y-1.5 text-xs text-[#4A4A4A]">
                  <p>
                    Already have a Cake+ Customer account with this email?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setResetSentMsg(null);
                        setNewPassword(password);
                        setConfirmNewPassword(confirmPassword);
                        setExistingMode(true);
                      }}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Verify &amp; Convert Account
                    </button>
                  </p>
                  <p>
                    Already activated?{' '}
                    <button
                      type="button"
                      onClick={onGoToStaffLogin}
                      className="font-semibold text-[#E34F4D] hover:text-[#c93e3c] cursor-pointer"
                    >
                      Kitchen Staff Login
                    </button>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
