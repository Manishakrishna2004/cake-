import { useEffect, useState, type FormEvent } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  createOrderTask,
  deleteOrderTask,
  postOrderComment,
  requestOrderHelp,
  resolveOrderHelpRequest,
  setOrderFinalQualityCheck,
  updateOrderTask,
} from '../lib/productionService';
import {
  TASK_PHASES,
  type Order,
  type OrderComment,
  type OrderTask,
  type TaskPhase,
  type TaskStatus,
  type UserProfile,
} from '../types/bakery';

interface OrderTeamPanelProps {
  order: Order;
  actor: UserProfile;
  isOwner: boolean;
  isAssigned: boolean;
  onToast: (msg: string) => void;
}

export function OrderTeamPanel({
  order,
  actor,
  isOwner,
  isAssigned,
  onToast,
}: OrderTeamPanelProps) {
  const [tasks, setTasks] = useState<OrderTask[]>([]);
  const [comments, setComments] = useState<OrderComment[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPhase, setTaskPhase] = useState<TaskPhase>('Prep');
  const [taskAssigneeUid, setTaskAssigneeUid] = useState(
    order.assignedMembers?.[0]?.uid || actor.uid
  );
  const [commentText, setCommentText] = useState('');
  const [helpReason, setHelpReason] = useState('');
  const [showHelpBox, setShowHelpBox] = useState(false);
  const [qcNote, setQcNote] = useState(order.finalQualityCheck?.note || '');
  const [busy, setBusy] = useState(false);

  const members = order.assignedMembers || [];
  const canManageTasks = isOwner || isAssigned;

  useEffect(() => {
    if (!canManageTasks) {
      setTasks([]);
      return;
    }
    const q = query(collection(db, 'orders', order.id, 'tasks'), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderTask, 'id'>) })));
      },
      () => {}
    );
  }, [order.id, canManageTasks]);

  useEffect(() => {
    const q = query(collection(db, 'orders', order.id, 'comments'), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snap) => {
        setComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderComment, 'id'>) })));
      },
      () => {}
    );
  }, [order.id]);

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const chosen =
      members.find((m) => m.uid === taskAssigneeUid) || {
        uid: actor.uid,
        employeeId: actor.currentEmployeeId || actor.uid,
        name: actor.name,
      };
    setBusy(true);
    try {
      await createOrderTask({
        order,
        actor,
        title: taskTitle.trim(),
        phase: taskPhase,
        assignedToUid: chosen.uid,
        assignedToEmployeeId: chosen.employeeId,
        assignedToName: chosen.name,
      });
      setTaskTitle('');
      onToast(`Task added to ${order.orderNumber}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add task.');
    } finally {
      setBusy(false);
    }
  };

  const handleTaskStatus = async (task: OrderTask, nextStatus: TaskStatus) => {
    setBusy(true);
    try {
      await updateOrderTask({ order, task, actor, status: nextStatus });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setBusy(false);
    }
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      await postOrderComment({ order, actor, message: commentText.trim() });
      setCommentText('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  };

  const handleQualityCheck = async (passed: boolean) => {
    setBusy(true);
    try {
      await setOrderFinalQualityCheck({ order, actor, passed, note: qcNote });
      onToast(passed ? 'Final Quality Check marked PASSED.' : 'Final Quality Check reset.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update quality check.');
    } finally {
      setBusy(false);
    }
  };

  const handleHelpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!helpReason.trim()) return;
    setBusy(true);
    try {
      await requestOrderHelp({ order, actor, reason: helpReason.trim() });
      setHelpReason('');
      setShowHelpBox(false);
      onToast('Help request sent to Cake+ Owner.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to request help.');
    } finally {
      setBusy(false);
    }
  };

  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  return (
    <div className="space-y-4 pt-3 border-t border-[#FFDBE2]">
      {/* Team Members */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E6E] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#E34F4D]" />
            Team Working ({members.length}
            {order.staffRequired ? ` of ${order.staffRequired}` : ''})
          </p>
          {order.helpRequested?.active && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[10px] font-semibold text-[#B91C1C]">
              <AlertTriangle className="w-3 h-3" />
              Help Requested
            </span>
          )}
        </div>

        {members.length === 0 ? (
          <p className="text-xs text-[#6E6E6E]">
            {order.assignedStaffName || 'No team members joined yet.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {members.map((m, i) => (
              <div
                key={`${m.uid}-${m.employeeId}-${i}`}
                className="px-2.5 py-1.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] text-[11px] text-[#303030]"
              >
                <span className="font-semibold">{m.name}</span>
                <span className="text-[#6E6E6E] ml-1.5">
                  {m.method === 'volunteer' ? 'Joined' : 'Assigned'}
                </span>
                {m.roleNote && <span className="text-[#E34F4D] ml-1.5">· {m.roleNote}</span>}
              </div>
            ))}
          </div>
        )}

        {order.helpRequested?.active && (
          <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-center justify-between gap-2">
            <span>
              <strong>{order.helpRequested.requestedByName}:</strong> {order.helpRequested.reason}
            </span>
            {isOwner && (
              <button
                type="button"
                onClick={() => void resolveOrderHelpRequest(order, actor)}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#FECACA] text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Resolve
              </button>
            )}
          </div>
        )}
      </div>

      {/* Preparation Tasks & Quality Check (only assigned staff + owner) */}
      {canManageTasks && (
        <div className="space-y-3 bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#303030] inline-flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#E34F4D]" />
              Preparation Tasks ({completedCount}/{tasks.length})
            </p>
            {!isOwner && !order.helpRequested?.active && (
              <button
                type="button"
                onClick={() => setShowHelpBox((p) => !p)}
                className="text-[11px] font-semibold text-[#E34F4D] hover:underline cursor-pointer"
              >
                Need Extra Help?
              </button>
            )}
          </div>

          {showHelpBox && (
            <form onSubmit={handleHelpSubmit} className="flex gap-2">
              <input
                type="text"
                required
                value={helpReason}
                onChange={(e) => setHelpReason(e.target.value)}
                placeholder="Describe what help is needed (e.g., extra decorator for tier assembly)"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#F4C4CF] rounded-xl"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Request
              </button>
            </form>
          )}

          {tasks.length === 0 ? (
            <p className="text-xs text-[#6E6E6E]">
              No preparation tasks split yet. Divide phases below (e.g., Baking, Frosting, Decoration).
            </p>
          ) : (
            <div className="space-y-2">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white border border-[#F4C4CF] rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p
                      className={`font-semibold text-[#303030] ${
                        task.status === 'completed' ? 'line-through text-[#6E6E6E]' : ''
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-[11px] text-[#6E6E6E]">
                      {task.phase} · {task.assignedToName || 'Unassigned'}
                      {task.delayReason ? ` · Delay: ${task.delayReason}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      disabled={busy}
                      value={task.status}
                      onChange={(e) => void handleTaskStatus(task, e.target.value as TaskStatus)}
                      className="px-2 py-1 text-[11px] font-semibold border border-[#F4C4CF] rounded-lg bg-white"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void deleteOrderTask(order.id, task.id)}
                        className="p-1 text-[#6E6E6E] hover:text-[#B91C1C] cursor-pointer"
                        aria-label="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {order.status !== 'Completed' && order.status !== 'Rejected' && (
            <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add task (e.g., Whip cream & crumb coat)"
                className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-[#F4C4CF] rounded-lg"
              />
              <select
                value={taskPhase}
                onChange={(e) => setTaskPhase(e.target.value as TaskPhase)}
                className="sm:col-span-3 px-2 py-1.5 text-xs bg-white border border-[#F4C4CF] rounded-lg"
              >
                {TASK_PHASES.map((ph) => (
                  <option key={ph} value={ph}>
                    {ph}
                  </option>
                ))}
              </select>
              <select
                value={taskAssigneeUid}
                onChange={(e) => setTaskAssigneeUid(e.target.value)}
                className="sm:col-span-3 px-2 py-1.5 text-xs bg-white border border-[#F4C4CF] rounded-lg"
              >
                {members.length > 0 ? (
                  members.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.name}
                    </option>
                  ))
                ) : (
                  <option value={actor.uid}>{actor.name}</option>
                )}
              </select>
              <button
                type="submit"
                disabled={busy || !taskTitle.trim()}
                className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-[#303030] text-white text-xs font-semibold inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                aria-label="Add task"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {/* Final Quality Check Gate */}
          <div className="pt-2.5 border-t border-[#F4C4CF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {order.finalQualityCheck?.passed ? (
                <span className="inline-flex items-center gap-1.5 text-[#166534] font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Quality Check Passed ({order.finalQualityCheck.checkedByName})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#9A3412] font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  Final Quality Check Pending
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={qcNote}
                onChange={(e) => setQcNote(e.target.value)}
                placeholder="QC note (optional)"
                className="px-2.5 py-1 text-[11px] bg-white border border-[#F4C4CF] rounded-lg w-36"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleQualityCheck(!order.finalQualityCheck?.passed)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  order.finalQualityCheck?.passed
                    ? 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                    : 'bg-[#2F5E4E] text-white'
                }`}
              >
                {order.finalQualityCheck?.passed ? 'Undo QC' : 'Pass Quality Check'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Team Coordination Comments */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E6E] inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[#E34F4D]" />
          Team Coordination ({comments.length})
        </p>

        {comments.length > 0 && (
          <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
            {comments.map((c) => (
              <div
                key={c.id}
                className="px-3 py-2 rounded-xl bg-white border border-[#F4C4CF] text-xs"
              >
                <span className="font-semibold text-[#303030]">{c.authorName}</span>
                <span className="text-[10px] text-[#6E6E6E] ml-1.5 capitalize">
                  ({c.authorRole === 'owner' ? 'Owner' : c.branch || 'Staff'})
                </span>
                <p className="text-[#4A4A4A] mt-0.5">{c.message}</p>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handlePostComment} className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Coordinate with colleagues on prep, design, or pickup timing..."
            className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#F4C4CF] rounded-xl"
          />
          <button
            type="submit"
            disabled={busy || !commentText.trim()}
            className="px-3 py-1.5 rounded-xl bg-[#E34F4D] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
