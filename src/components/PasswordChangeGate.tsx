import { useState, type FormEvent } from 'react';
import { signOut, updatePassword } from 'firebase/auth';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { auth } from '../lib/firebase';
import { updateUserProfile } from '../lib/firestoreService';
import type { UserProfile } from '../types/bakery';

interface PasswordChangeGateProps {
  userProfile: UserProfile;
  onComplete: () => void;
}

export function PasswordChangeGate({ userProfile, onComplete }: PasswordChangeGateProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Your new password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them carefully.');
      return;
    }
    const current = auth.currentUser;
    if (!current) {
      setError('Session expired. Please sign in again.');
      return;
    }

    setBusy(true);
    try {
      await updatePassword(current, newPassword);
      await updateUserProfile(userProfile.uid, { mustChangePassword: false });
      setNewPassword('');
      setConfirmPassword('');
      onComplete();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/requires-recent-login') {
        setError(
          'For security, please sign out and sign back in first, then set your new password.'
        );
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password with at least 8 characters.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to update password right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-14">
      <div className="bg-white border border-[#F4C4CF] rounded-3xl p-7 sm:p-9 shadow-sm space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0F3] text-[#E34F4D] flex items-center justify-center mx-auto">
            <KeyRound className="w-6 h-6" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E34F4D]">
            First-Login Security Step
          </p>
          <h1 className="font-display text-3xl text-[#303030]">Set Your Own Password</h1>
          <p className="text-sm text-[#4A4A4A]">
            Welcome, <strong>{userProfile.name}</strong>
            {userProfile.branch ? ` (${userProfile.branch} Branch)` : ''}. Before entering your
            Cake+ Kitchen workspace, please set a private password only you know.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#303030] mb-1.5">
              New Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter a strong private password"
              autoComplete="new-password"
              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#303030] mb-1.5">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-3 text-xs text-[#166534]">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Your password is encrypted directly by Firebase Authentication and never stored in
              database records. Avoid using birthdays or shared bakery passwords.
            </span>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[#E34F4D] text-white text-sm font-semibold hover:bg-[#c93e3c] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Updating Password...' : 'Save Password & Enter Kitchen Workspace'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void signOut(auth)}
          className="w-full py-2 text-xs font-semibold text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
