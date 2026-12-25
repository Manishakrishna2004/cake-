import { useMemo, useState } from 'react';
import { Archive, Download, Printer, Search, X } from 'lucide-react';
import { exportEmployeeHistoryPdf } from '../lib/productionService';
import type { EmployeeHistoryRecord } from '../types/bakery';

interface EmployeeHistoryViewerProps {
  records: EmployeeHistoryRecord[];
}

export function EmployeeHistoryViewer({ records }: EmployeeHistoryViewerProps) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<EmployeeHistoryRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.employeeName.toLowerCase().includes(q) ||
        (r.email || r.slotEmail || '').toLowerCase().includes(q) ||
        (r.branch || '').toLowerCase().includes(q) ||
        r.employmentId.toLowerCase().includes(q)
    );
  }, [records, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl text-[#303030] inline-flex items-center gap-2">
            <Archive className="w-5 h-5 text-[#E34F4D]" />
            Previous Employee Records (Read-Only)
          </h3>
          <p className="text-xs text-[#4A4A4A]">
            Archived work histories are permanently preserved and hidden from new staff.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#6E6E6E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, branch..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#F4C4CF] rounded-xl"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-8 text-center text-xs text-[#4A4A4A]">
          No previous employee records archived yet. Records appear here automatically whenever a
          staff member is replaced.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg text-[#303030]">{r.employeeName}</p>
                    <p className="text-[11px] font-mono text-[#6E6E6E]">{r.email || r.slotEmail || 'No email recorded'}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[10px] font-semibold text-[#E34F4D]">
                    {r.branch || 'N/A'}
                  </span>
                </div>
                <p className="text-xs text-[#4A4A4A]">
                  {new Date(r.joinedAtMs).toLocaleDateString('en-IN')} →{' '}
                  {new Date(r.leftAtMs).toLocaleDateString('en-IN')} ·{' '}
                  <strong>{r.totalOrdersWorked}</strong> orders ·{' '}
                  <strong>{r.completedTasksCount}</strong> completed tasks
                </p>
                <p className="text-[11px] text-[#6E6E6E]">
                  Replaced by: {r.successorName} ({r.replacementReason})
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#FFDBE2]">
                <button
                  type="button"
                  onClick={() => setSelected(r)}
                  className="px-3 py-1.5 rounded-lg bg-[#FFF7F8] border border-[#F4C4CF] text-[11px] font-semibold text-[#303030] cursor-pointer"
                >
                  View Record
                </button>
                <button
                  type="button"
                  onClick={() => exportEmployeeHistoryPdf(r)}
                  className="px-3 py-1.5 rounded-lg border border-[#F4C4CF] text-[11px] font-semibold text-[#303030] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-[#E34F4D]" />
                  PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4 print:border-0 print:max-h-none"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#FFDBE2]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E34F4D]">
                  Read-Only Archive · {selected.employmentId}
                </p>
                <h2 className="font-display text-2xl text-[#303030]">{selected.employeeName}</h2>
                <p className="text-xs text-[#4A4A4A]">
                  {selected.email || selected.slotEmail || 'No email recorded'} · {selected.branch || 'N/A'} Branch
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="cursor-pointer print:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-[#303030]">
              <p>
                <strong>Joined:</strong> {new Date(selected.joinedAtMs).toLocaleDateString('en-IN')}
              </p>
              <p>
                <strong>Replaced:</strong> {new Date(selected.leftAtMs).toLocaleString('en-IN')}
              </p>
              <p>
                <strong>Skills:</strong> {(selected.skills || []).join(', ') || 'General'}
              </p>
              <p>
                <strong>Experience:</strong> {selected.experienceYears} yr(s){' '}
                {selected.tierCakeExperience ? '· Tier Cakes' : ''}
              </p>
              <p>
                <strong>Replaced By:</strong> {selected.replacedByOwnerName}
              </p>
              <p>
                <strong>Successor:</strong> {selected.successorName}
              </p>
            </div>

            <div className="flex gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl border border-[#F4C4CF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#E34F4D]" />
                Print Work History
              </button>
              <button
                type="button"
                onClick={() => exportEmployeeHistoryPdf(selected)}
                className="px-3.5 py-2 rounded-xl bg-[#E34F4D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#FFDBE2]">
              <p className="text-xs font-semibold text-[#303030]">
                Orders Worked ({selected.ordersWorked.length})
              </p>
              {selected.ordersWorked.length === 0 ? (
                <p className="text-xs text-[#6E6E6E]">No orders recorded during this tenure.</p>
              ) : (
                selected.ordersWorked.map((ow) => (
                  <div
                    key={ow.orderId}
                    className="p-3 rounded-xl bg-[#FFF7F8] border border-[#FFDBE2] text-xs space-y-1"
                  >
                    <p className="font-semibold text-[#303030]">
                      <span className="font-mono text-[#E34F4D]">{ow.orderNumber}</span> ·{' '}
                      {ow.orderStatus} · Tasks: {ow.tasksCompleted}/{ow.tasksAssigned}
                    </p>
                    {ow.taskTitles?.length > 0 && (
                      <p className="text-[#4A4A4A]">Tasks: {ow.taskTitles.join(', ')}</p>
                    )}
                    {ow.prepNotes && <p className="text-[#6E6E6E]">Notes: {ow.prepNotes}</p>}
                    {ow.delays?.length > 0 && (
                      <p className="text-[#B91C1C]">Delays: {ow.delays.join('; ')}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
