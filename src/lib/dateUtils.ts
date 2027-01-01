import type { Timestamp } from 'firebase/firestore';
import type { Order } from '../types/bakery';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilDate(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return 999;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export type DeadlineUrgency = 'overdue' | 'due_soon' | 'today' | 'upcoming' | 'completed';

export function getOrderUrgency(order: Order): DeadlineUrgency {
  if (order.status === 'Completed' || order.status === 'Rejected') return 'completed';
  const days = daysUntilDate(order.deliveryDate);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 2) return 'due_soon';
  return 'upcoming';
}

export function formatShortDate(dateISO: string): string {
  const datePart = dateISO.split('T')[0];
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCampaignDateTime(value: string): string {
  if (!value) return '';
  if (!value.includes('T')) return formatShortDate(value);
  const [datePart, timePart = ''] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh = 0, mm = 0] = timePart.split(':').map(Number);
  if (!y || !m || !d) return value;
  const dt = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0);
  return dt.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    const dt = ts.toDate();
    return dt.toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function isSameDay(ts: Timestamp | null | undefined, refDate: Date): boolean {
  if (!ts) return false;
  try {
    const dt = ts.toDate();
    return (
      dt.getFullYear() === refDate.getFullYear() &&
      dt.getMonth() === refDate.getMonth() &&
      dt.getDate() === refDate.getDate()
    );
  } catch {
    return false;
  }
}
