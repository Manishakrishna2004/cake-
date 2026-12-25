import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Printer,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  collectEmployeeWorkHistory,
  exportEmployeeHistoryPdf,
  replaceStaffMemberWorkflow,
  type ReplacementPreviewData,
} from '../lib/productionService';
import {
  BAKERY_BRANCHES,
  type BakeryBranch,
  type EmployeeHistoryRecord,
  type KitchenStaff,
  type Order,
  type UserProfile,
} from '../types/bakery';

interface StaffReplacementModalProps {
  slot: KitchenStaff;
  allOrders: Order[];
  ownerProfile: UserProfile;
  onClose: () => void;
  onReassignOrder: (order: Order) => void;
  onReplaced: (msg: string) => void;
}

export function StaffReplacementModal({
  slot,
  allOrders,
  ownerProfile,
  onClose,
  onReassignOrder,
  onReplaced,
}: StaffReplacementModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<ReplacementPreviewData | null>(null);
  const [confirmedPreserved, setConfirmedPreserved] = useState(false);

  const [replacementReason, setReplacementReason] = useState('Employee left bakery');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newBranch, setNewBranch] = useState<BakeryBranch>(
    (slot.branch as BakeryBranch) || 'Nallur'
  );
  const [newSkillsText, setNewSkillsText] = useState('');
  const [newExpYears, setNewExpYears] = useState('1');
  const [newTierExp, setNewTierExp] = useState(false);
  const [newShift, setNewShift] = useState(slot.shift || 'Morning · 09:00 – 17:00');
  const [newPhone, setNewPhone] = useState('');
  const [newMaxCap, setNewMaxCap] = useState(String(slot.maxActiveOrders ?? 4));
  const [sendResetEmail, setSendResetEmail] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    archivedHistoryId: string;
    newEmployeeId: string;
    resetEmailSent: boolean;
    verificationSent?: boolean;
    createdNewStaffId?: string;
    resetWarning?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void collectEmployeeWorkHistory(slot, allOrders)
      .then((data) => {
        if (active) setPreview(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slot, allOrders]);

  const buildDraftHistoryRecord = (): EmployeeHistoryRecord => ({
    id: slot.currentEmployeeId || 'preview',
    employmentId: slot.currentEmployeeId || `emp_${slot.id}`,
    slotId: slot.id,
    email: slot.email || slot.slotEmail || '',
    slotEmail: slot.slotEmail || slot.email,
    linkedUid: slot.linkedUid || '',
    employeeName: slot.name,
    branch: slot.branch || '',
    skills: slot.skills || [slot.specialty],
    experienceYears: slot.experienceYears ?? 0,
    tierCakeExperience: Boolean(slot.tierCakeExperience),
    phone: slot.phone || '',
    shift: slot.shift,
    joinedAtMs: slot.joinedAt?.toMillis?.() ?? slot.createdAt?.toMillis?.() ?? Date.now(),
    leftAtMs: Date.now(),
    replacedByOwnerUid: ownerProfile.uid,
    replacedByOwnerName: ownerProfile.name,
    replacementReason,
    successorEmployeeId: 'pending_replacement',
    successorName: newName || 'Pending',
    historyBackupConfirmed: confirmedPreserved,
    totalOrdersWorked: preview?.totalOrdersWorked ?? 0,
    completedTasksCount: preview?.completedTasksCount ?? 0,
    pendingTasksReassigned: preview?.pendingTasksCount ?? 0,
    ordersWorked: preview?.ordersWorked ?? [],
  });

  const handleConfirmReplace = async (e: FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    setError(null);
    if (!confirmedPreserved) {
      setError('Please confirm that the previous employee work history has been reviewed.');
      return;
    }
    if (preview.pendingOrders.length > 0) {
      setError('All pending orders must be reassigned before replacing this employee.');
      return;
    }
    if (!newName.trim()) {
      setError('Please enter the new employee’s full name.');
      return;
    }

    setBusy(true);
    try {
      const skills = newSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const normalizedNewEmail = newEmail.trim().toLowerCase();
      const res = await replaceStaffMemberWorkflow({
        slot,
        preview,
        ownerProfile,
        replacementReason,
        newEmployeeName: newName.trim(),
        newEmployeeEmail: normalizedNewEmail || undefined,
        newInitialPassword: newPassword || undefined,
        newBranch,
        newSkills: skills.length > 0 ? skills : ['Fresh Cream'],
        newExperienceYears: Number(newExpYears) || 0,
        newTierCakeExperience: newTierExp,
        newShift,
        newPhone,
        newMaxActiveOrders: Number(newMaxCap) || 4,
        sendResetEmail,
      });
      setResultInfo(res);
      setStep(4);
      onReplaced(
        res.createdNewStaffId
          ? `${slot.name} archived & deactivated; added ${newName.trim()} (${normalizedNewEmail}).`
          : `${slot.name} archived & replaced with ${newName.trim()} on ${slot.email || slot.slotEmail}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete staff replacement.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#F4C4CF] rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-5 print:border-0 print:shadow-none print:max-h-none"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#FFDBE2]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E34F4D]">
              Replace Staff Member · Step {Math.min(step, 3)} of 3
            </p>
            <h2 className="font-display text-2xl text-[#303030]">{slot.name}</h2>
            <p className="text-xs text-[#4A4A4A] font-mono">
              Registered Email: {slot.email || slot.slotEmail} · Branch:{' '}
              {slot.branch || 'Not Assigned'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4A4A4A] hover:text-[#E34F4D] cursor-pointer print:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        {step < 4 && (
          <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold print:hidden">
            {[
              { id: 1, label: '1. Preserve History' },
              { id: 2, label: '2. Confirm & Reassign' },
              { id: 3, label: '3. Reset & New Staff' },
            ].map((s) => (
              <div
                key={s.id}
                className={`px-3 py-2 rounded-xl text-center border ${
                  step === s.id
                    ? 'bg-[#FFF0F3] border-[#E34F4D] text-[#E34F4D]'
                    : step > s.id
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                      : 'bg-[#FFF7F8] border-[#F4C4CF] text-[#6E6E6E]'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        {loading || !preview ? (
          <div className="py-12 text-center text-sm text-[#4A4A4A]">
            Collecting complete work history for {slot.name}...
          </div>
        ) : step === 1 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4 text-center">
                <p className="font-mono text-2xl font-semibold text-[#303030]">
                  {preview.totalOrdersWorked}
                </p>
                <p className="text-[11px] text-[#4A4A4A]">Total Orders Worked</p>
              </div>
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 text-center">
                <p className="font-mono text-2xl font-semibold text-[#166534]">
                  {preview.completedTasksCount}
                </p>
                <p className="text-[11px] text-[#166534]">Completed Tasks</p>
              </div>
              <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-2xl p-4 text-center">
                <p className="font-mono text-2xl font-semibold text-[#9A3412]">
                  {preview.pendingOrders.length}
                </p>
                <p className="text-[11px] text-[#9A3412]">Pending Orders</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl border border-[#F4C4CF] text-xs font-semibold text-[#303030] hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#E34F4D]" />
                Print Work History
              </button>
              <button
                type="button"
                onClick={() => exportEmployeeHistoryPdf(buildDraftHistoryRecord())}
                className="px-4 py-2 rounded-xl border border-[#F4C4CF] text-xs font-semibold text-[#303030] hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#E34F4D]" />
                Download Work History as PDF
              </button>
            </div>

            <div className="border border-[#F4C4CF] rounded-2xl p-4 max-h-60 overflow-y-auto space-y-2.5">
              <p className="text-xs font-semibold text-[#303030]">
                Historical Order &amp; Task Snapshot (Will Be Archived Read-Only)
              </p>
              {preview.ordersWorked.length === 0 ? (
                <p className="text-xs text-[#6E6E6E]">
                  No orders recorded for this employee yet. A clean employment record will still be
                  archived.
                </p>
              ) : (
                preview.ordersWorked.map((ow) => (
                  <div
                    key={ow.orderId}
                    className="p-3 rounded-xl bg-[#FFF7F8] border border-[#FFDBE2] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#E34F4D]">
                        {ow.orderNumber}
                      </span>
                      <span className="text-[11px] font-semibold text-[#303030]">
                        {ow.orderStatus}
                      </span>
                    </div>
                    <p className="text-[#4A4A4A]">
                      Branch: {ow.branch || 'N/A'} · Tasks: {ow.tasksCompleted}/{ow.tasksAssigned}{' '}
                      completed
                    </p>
                    {ow.taskTitles.length > 0 && (
                      <p className="text-[#6E6E6E]">{ow.taskTitles.join(', ')}</p>
                    )}
                    {ow.delays.length > 0 && (
                      <p className="text-[#B91C1C]">Delays/Issues: {ow.delays.join('; ')}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#FFDBE2] print:hidden">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer"
              >
                Continue to Confirmation
              </button>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#FFF7F8] border border-[#F4C4CF] space-y-1.5 text-xs text-[#303030]">
              <p>
                <strong>Previous Employee:</strong> {slot.name}
              </p>
              <p>
                <strong>Registered Email:</strong> {slot.email || slot.slotEmail}
              </p>
              <p>
                <strong>Branch:</strong> {slot.branch || 'Not Assigned'}
              </p>
              <p>
                <strong>Work History Backup Status:</strong> Ready to archive permanently in
                owner-only read-only storage
              </p>
            </div>

            {preview.pendingOrders.length > 0 ? (
              <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] space-y-3">
                <p className="text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Cannot replace yet: {preview.pendingOrders.length} pending order(s) must be
                  reassigned first
                </p>
                <div className="space-y-2">
                  {preview.pendingOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-2 bg-white border border-[#FECACA] rounded-xl px-3 py-2 text-xs"
                    >
                      <span>
                        <strong className="font-mono text-[#E34F4D]">{ord.orderNumber}</strong> ·{' '}
                        {ord.status} · Due {ord.deliveryDate}
                      </span>
                      <button
                        type="button"
                        onClick={() => onReassignOrder(ord)}
                        className="px-3 py-1 rounded-lg bg-[#E34F4D] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Reassign
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] inline-flex items-center gap-2 w-full">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Zero pending orders assigned. Safe to archive this employee’s history and proceed.
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl border border-[#F4C4CF] bg-white text-xs text-[#303030] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedPreserved}
                onChange={(e) => setConfirmedPreserved(e.target.checked)}
                className="accent-[#E34F4D] mt-0.5"
              />
              <span>
                I have reviewed <strong>{slot.name}</strong>’s work history and confirm it will be
                preserved permanently as read-only before this account is handed over.
              </span>
            </label>

            <div className="flex justify-between gap-2 pt-3 border-t border-[#FFDBE2]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!confirmedPreserved || preview.pendingOrders.length > 0}
                onClick={() => setStep(3)}
                className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                Proceed to Reset &amp; New Employee
              </button>
            </div>
          </div>
        ) : step === 3 ? (
          <form onSubmit={handleConfirmReplace} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Confirming will immediately lock out <strong>{slot.name}</strong>’s active sessions
                via server-issued <code>sessionValidAfter</code> and archive their history
                permanently. Enter the replacement employee’s own personal email address below to
                create their separate login account, or leave it blank to keep the existing email
                record and send a password-reset link.
              </span>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  New Employee Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Employee Name"
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  New Employee Personal Email Address
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Leave blank to keep existing email"
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              {newEmail.trim() && newEmail.trim().toLowerCase() !== (slot.email || slot.slotEmail || '').toLowerCase() && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                    Initial Password (min 8 chars, optional)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Temporary password for first login"
                    className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Branch
                </label>
                <select
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value as BakeryBranch)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  {BAKERY_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={newSkillsText}
                  onChange={(e) => setNewSkillsText(e.target.value)}
                  placeholder="e.g., Fresh Cream, Fondant, Decoration"
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Experience (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={newExpYears}
                  onChange={(e) => setNewExpYears(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Shift Hours
                </label>
                <input
                  type="text"
                  value={newShift}
                  onChange={(e) => setNewShift(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Max Active Orders Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={newMaxCap}
                  onChange={(e) => setNewMaxCap(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                  Reason for Replacement
                </label>
                <input
                  type="text"
                  value={replacementReason}
                  onChange={(e) => setReplacementReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs font-medium text-[#303030]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTierExp}
                  onChange={(e) => setNewTierExp(e.target.checked)}
                  className="accent-[#E34F4D]"
                />
                Experienced with Tier Cakes
              </label>
              {(!newEmail.trim() || newEmail.trim().toLowerCase() === (slot.email || slot.slotEmail || '').toLowerCase()) && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendResetEmail}
                    onChange={(e) => setSendResetEmail(e.target.checked)}
                    className="accent-[#E34F4D]"
                  />
                  Send Firebase Password-Reset Email to {slot.email || slot.slotEmail}
                </label>
              )}
            </div>

            <div className="flex justify-between gap-2 pt-3 border-t border-[#FFDBE2]">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'Archiving & Resetting...' : 'Archive History & Replace Staff Member'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-2 text-sm text-[#166534]">
              <p className="font-display text-xl flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                Staff Replacement Completed
              </p>
              <p className="text-xs">
                <strong>Archived History ID:</strong>{' '}
                <span className="font-mono">{resultInfo?.archivedHistoryId}</span> (read-only,
                Owner access only).
              </p>
              <p className="text-xs">
                <strong>New Employee Tenure ID:</strong>{' '}
                <span className="font-mono">{resultInfo?.newEmployeeId}</span> (fresh workspace
                active after login).
              </p>
              <p className="text-xs">
                {resultInfo?.createdNewStaffId
                  ? resultInfo?.verificationSent
                    ? `${slot.name} has been locked out and archived. A new account was created for ${newName} (${newEmail.trim()}) and a Firebase verification email was sent.`
                    : resultInfo?.resetWarning ||
                      `${slot.name} has been locked out and archived. ${newName}'s staff profile was created with ${newEmail.trim()}.`
                  : resultInfo?.resetEmailSent
                    ? `Official Firebase password-reset email sent to ${slot.email || slot.slotEmail}. Complete the password reset link before handing the account to ${newName}.`
                    : resultInfo?.resetWarning ||
                      'Remember to trigger a Firebase password reset email before handing over the account.'}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
