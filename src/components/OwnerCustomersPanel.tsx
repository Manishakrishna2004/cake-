import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import {
  fetchCustomerAddressesForOwner,
  saveCustomerCrmRecord,
  type CustomerRowData,
} from '../lib/customerCrm';
import { formatCurrency, formatShortDate } from '../lib/dateUtils';
import { updateUserProfile } from '../lib/firestoreService';
import type { Address, CustomerSegment } from '../types/bakery';

interface OwnerCustomersPanelProps {
  customers: CustomerRowData[];
  ownerUid: string;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onOpenOfferBroadcast: (segment: CustomerSegment | 'all_customers') => void;
}

const SEGMENT_STYLES: Record<CustomerSegment, string> = {
  VIP: 'bg-[#FFF0F3] text-[#E34F4D] border-[#E34F4D]',
  Repeat: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  Regular: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
  New: 'bg-[#FFF7F8] text-[#4A4A4A] border-[#F4C4CF]',
};

export function OwnerCustomersPanel({
  customers,
  ownerUid,
  onRefresh,
  onToast,
  onOpenOfferBroadcast,
}: OwnerCustomersPanelProps) {
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'All' | CustomerSegment>('All');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detailAddresses, setDetailAddresses] = useState<Address[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  // Editable details form state
  const [editPhone, setEditPhone] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editComplaints, setEditComplaints] = useState('');
  const [editPreferences, setEditPreferences] = useState('');
  const [editAllergens, setEditAllergens] = useState('');
  const [savingCrm, setSavingCrm] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => (selectedUid ? customers.find((c) => c.user.uid === selectedUid) ?? null : null),
    [customers, selectedUid]
  );

  const counts = useMemo(() => {
    const c = { All: customers.length, New: 0, Regular: 0, Repeat: 0, VIP: 0 };
    customers.forEach((row) => {
      c[row.segment] += 1;
    });
    return c;
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((row) => {
      if (segmentFilter !== 'All' && row.segment !== segmentFilter) return false;
      if (!q) return true;
      const phoneMatch = row.phone.toLowerCase().includes(q);
      return (
        row.user.name.toLowerCase().includes(q) ||
        row.user.email.toLowerCase().includes(q) ||
        phoneMatch
      );
    });
  }, [customers, search, segmentFilter]);

  const openDetails = (row: CustomerRowData) => {
    setSelectedUid(row.user.uid);
    setEditPhone(row.user.phone || row.phone || '');
    setEditNotes(row.crm?.customerNotes ?? '');
    setEditComplaints(row.crm?.complaintNotes ?? '');
    setEditPreferences(row.crm?.preferences ?? '');
    setEditAllergens(row.crm?.allergens ?? '');
    setDetailAddresses(row.addresses);
    setDetailError(null);
    setLoadingAddresses(true);
    fetchCustomerAddressesForOwner(row.user.uid)
      .then((addrs) => setDetailAddresses(addrs))
      .catch(() => setDetailAddresses(row.addresses))
      .finally(() => setLoadingAddresses(false));
  };

  const closeDetails = () => {
    setSelectedUid(null);
    setDetailError(null);
  };

  const handleSavePhone = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setSavingPhone(true);
    setDetailError(null);
    try {
      await updateUserProfile(selectedCustomer.user.uid, {
        phone: editPhone.trim(),
      });
      await onRefresh();
      onToast(`Phone number updated for ${selectedCustomer.user.name}.`);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to update phone number.');
    } finally {
      setSavingPhone(false);
    }
  };

  const handleSaveCrm = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setSavingCrm(true);
    setDetailError(null);
    try {
      await saveCustomerCrmRecord(selectedCustomer.user.uid, ownerUid, {
        customerNotes: editNotes,
        complaintNotes: editComplaints,
        preferences: editPreferences,
        allergens: editAllergens,
      });
      await onRefresh();
      onToast(`CRM notes saved for ${selectedCustomer.user.name}.`);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to save customer notes.');
    } finally {
      setSavingCrm(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Segment Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {(
          [
            { key: 'All', label: 'Genuine Customers' },
            { key: 'New', label: 'New' },
            { key: 'Regular', label: 'Regular' },
            { key: 'Repeat', label: 'Repeat' },
            { key: 'VIP', label: 'VIP' },
          ] as const
        ).map((item) => {
          const active = segmentFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSegmentFilter(item.key)}
              className={`rounded-2xl border p-4 text-left cursor-pointer transition-colors ${
                active
                  ? 'bg-[#E34F4D] border-[#E34F4D] text-white'
                  : 'bg-white border-[#F4C4CF] text-[#303030] hover:border-[#E34F4D]'
              }`}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wide ${
                  active ? 'text-white/90' : 'text-[#6E6E6E]'
                }`}
              >
                {item.label}
              </p>
              <p className="font-mono text-2xl font-semibold mt-1 tabular-nums">
                {counts[item.key]}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & Segment Broadcast Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6E6E6E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name, email or phone..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            onOpenOfferBroadcast(segmentFilter === 'All' ? 'all_customers' : segmentFilter)
          }
          className="px-4 py-2.5 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] hover:border-[#E34F4D] hover:text-[#E34F4D] rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors self-start sm:self-auto"
        >
          <BellRing className="w-3.5 h-3.5 text-[#E34F4D]" />
          Send Offer to {segmentFilter === 'All' ? 'All Customers' : `${segmentFilter} Customers`}
        </button>
      </div>

      <p className="text-[11px] text-[#6E6E6E]">
        Showing verified customer accounts only (Owner, Admin, and Kitchen Staff accounts are excluded and managed in Staff Management). Customer types: New (0–1 orders), Regular (2), Repeat (3–4), VIP (5+ orders or ₹5,000+ spend).
      </p>

      {/* Customers Table */}
      <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
        {filteredCustomers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6E6E6E]">
            {customers.length === 0
              ? 'No genuine customer accounts found yet.'
              : 'No customers match your current search or filter.'}
          </div>
        ) : (
          <table className="w-full text-sm text-left min-w-[980px]">
            <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
              <tr>
                <th className="px-4 py-3 font-semibold">Customer Name</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Phone Number</th>
                <th className="px-4 py-3 font-semibold">Address</th>
                <th className="px-4 py-3 font-semibold">Total Orders</th>
                <th className="px-4 py-3 font-semibold">Total Spend</th>
                <th className="px-4 py-3 font-semibold">Customer Type</th>
                <th className="px-4 py-3 font-semibold">Customer Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFDBE2]">
              {filteredCustomers.map((row) => (
                <tr
                  key={row.user.uid}
                  onClick={() => openDetails(row)}
                  className="hover:bg-[#FFF7F8] cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-semibold text-[#303030]">{row.user.name}</td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A]">{row.user.email}</td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A]">
                    {row.phone ? (
                      <span className="font-mono">
                        {row.phone}
                        {row.phoneSource !== 'profile' && (
                          <span className="block text-[10px] font-sans text-[#6E6E6E]">
                            From {row.phoneSource}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-[#9E9E9E] italic">Not provided</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A] max-w-[200px] truncate">
                    {row.addressSummary || (
                      <span className="text-[#9E9E9E] italic">Not provided</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums font-semibold text-[#303030]">
                    {row.totalOrders}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums font-semibold text-[#303030]">
                    {formatCurrency(row.totalSpend)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold border rounded-full ${SEGMENT_STYLES[row.segment]}`}
                    >
                      {row.segment}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A] max-w-[180px] truncate">
                    {row.crm?.customerNotes ? (
                      row.crm.customerNotes
                    ) : (
                      <span className="text-[#E34F4D] font-medium">View / Add note</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={closeDetails}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#FFDBE2]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl sm:text-3xl text-[#303030]">
                    {selectedCustomer.user.name}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 text-xs font-semibold border rounded-full ${SEGMENT_STYLES[selectedCustomer.segment]}`}
                  >
                    {selectedCustomer.segment}
                  </span>
                </div>
                <p className="text-xs text-[#6E6E6E]">{selectedCustomer.user.email}</p>
              </div>
              <button
                type="button"
                onClick={closeDetails}
                aria-label="Close customer details"
                className="p-2 rounded-xl hover:bg-[#FFF0F3] text-[#4A4A4A] cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {detailError}
              </div>
            )}

            {/* Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase text-[#6E6E6E]">Total Orders</p>
                <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
                  {selectedCustomer.totalOrders}
                </p>
              </div>
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase text-[#166534]">Completed</p>
                <p className="font-mono text-2xl font-semibold text-[#166534] tabular-nums">
                  {selectedCustomer.completedOrders}
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase text-[#6E6E6E]">Total Spend</p>
                <p className="font-mono text-2xl font-semibold text-[#E34F4D] tabular-nums">
                  {formatCurrency(selectedCustomer.totalSpend)}
                </p>
              </div>
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4">
                <p className="text-[11px] font-semibold uppercase text-[#6E6E6E]">Product Alerts</p>
                <p className="text-sm font-semibold text-[#303030] mt-2">
                  {selectedCustomer.user.notifyNewProducts !== false ? 'Subscribed' : 'Muted'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Contact & Notification Info */}
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-lg text-[#303030] flex items-center gap-2">
                  <User className="w-4 h-4 text-[#E34F4D]" />
                  Personal &amp; Contact Information
                </h3>
                <div className="space-y-1.5 text-xs text-[#4A4A4A]">
                  <p>
                    <strong className="text-[#303030]">Full Name:</strong>{' '}
                    {selectedCustomer.user.name}
                  </p>
                  <p>
                    <strong className="text-[#303030]">Email:</strong> {selectedCustomer.user.email}
                  </p>
                  <p>
                    <strong className="text-[#303030]">Notifications:</strong>{' '}
                    {selectedCustomer.user.notifyNewProducts !== false ? 'Offers On' : 'Offers Off'} ·{' '}
                    {selectedCustomer.user.notifyOrderUpdates !== false ? 'Order Updates On' : 'Order Updates Off'} ·{' '}
                    {selectedCustomer.user.notifyReminders !== false ? 'Reminders On' : 'Reminders Off'}
                  </p>
                </div>

                <form onSubmit={handleSavePhone} className="pt-3 border-t border-[#F4C4CF] space-y-2">
                  <label className="text-xs font-semibold text-[#303030] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#E34F4D]" />
                    Update Customer Phone Number
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D] font-mono"
                    />
                    <button
                      type="submit"
                      disabled={savingPhone}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#E34F4D] hover:bg-[#c93e3c] text-white rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {savingPhone ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Saved Delivery Addresses */}
              <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg text-[#303030] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#E34F4D]" />
                  Saved Delivery Addresses
                </h3>
                {loadingAddresses ? (
                  <p className="text-xs text-[#6E6E6E]">Loading addresses...</p>
                ) : detailAddresses.length === 0 ? (
                  <p className="text-xs text-[#6E6E6E]">
                    {selectedCustomer.addressSummary
                      ? `No saved profile addresses. Latest order delivery address: ${selectedCustomer.addressSummary}`
                      : 'No delivery addresses saved yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detailAddresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="bg-white border border-[#F4C4CF] rounded-xl p-3 text-xs space-y-0.5"
                      >
                        <p className="font-semibold text-[#303030]">
                          {addr.label}
                          {addr.isDefault ? ' · Default' : ''}
                        </p>
                        <p className="text-[#4A4A4A]">
                          {addr.recipientName} — {addr.street}, {addr.city}{' '}
                          {addr.postalCode ?? ''}
                        </p>
                        {addr.phone && <p className="text-[#6E6E6E] font-mono">{addr.phone}</p>}
                        {addr.instructions && (
                          <p className="text-[#6E6E6E] italic">{addr.instructions}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Owner-Only CRM Notes, Preferences, Allergens & Complaints */}
            <form
              onSubmit={handleSaveCrm}
              className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg text-[#303030] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#E34F4D]" />
                  Preferences, Allergens &amp; Internal Notes
                </h3>
                <span className="text-[11px] font-medium text-[#6E6E6E]">
                  Visible only to Owner
                </span>
              </div>

              {selectedCustomer.orderAllergens.length > 0 && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs text-[#991B1B] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">
                      Dietary / Allergen notes provided in orders:
                    </strong>{' '}
                    {selectedCustomer.orderAllergens.join(' · ')}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Customer Preferences
                  </label>
                  <textarea
                    rows={2}
                    value={editPreferences}
                    onChange={(e) => setEditPreferences(e.target.value)}
                    placeholder="Preferred flavours, eggless, less sugar, celebration dates..."
                    className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Allergen Information
                  </label>
                  <textarea
                    rows={2}
                    value={editAllergens}
                    onChange={(e) => setEditAllergens(e.target.value)}
                    placeholder="Nut allergy, gluten sensitivity, eggless requirement..."
                    className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Internal Customer Notes
                  </label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="VIP follow-ups, delivery instructions, preferred branch..."
                    className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Complaint &amp; Service Notes
                  </label>
                  <textarea
                    rows={2}
                    value={editComplaints}
                    onChange={(e) => setEditComplaints(e.target.value)}
                    placeholder="Service feedback, resolved complaints, goodwill notes..."
                    className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={savingCrm}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#E34F4D] hover:bg-[#c93e3c] text-white rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {savingCrm ? 'Saving...' : 'Save Customer Notes'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const seg = selectedCustomer.segment;
                    closeDetails();
                    onOpenOfferBroadcast(seg);
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] hover:border-[#E34F4D] text-[#E34F4D] rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Send Offer to {selectedCustomer.segment} Group
                </button>
              </div>
            </form>

            {/* Complete Order History */}
            <div className="space-y-3">
              <h3 className="font-display text-lg text-[#303030] flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#E34F4D]" />
                Order History ({selectedCustomer.orders.length})
              </h3>
              {selectedCustomer.orders.length === 0 ? (
                <p className="text-xs text-[#6E6E6E] bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-4">
                  This customer has not placed any orders yet.
                </p>
              ) : (
                <div className="border border-[#F4C4CF] rounded-2xl overflow-x-auto">
                  <table className="w-full text-xs text-left min-w-[600px]">
                    <thead className="bg-[#FFF7F8] border-b border-[#F4C4CF] text-[#4A4A4A]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Order #</th>
                        <th className="px-3.5 py-2.5 font-semibold">Date</th>
                        <th className="px-3.5 py-2.5 font-semibold">Type</th>
                        <th className="px-3.5 py-2.5 font-semibold">Status</th>
                        <th className="px-3.5 py-2.5 font-semibold">Payment</th>
                        <th className="px-3.5 py-2.5 font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#FFDBE2]">
                      {selectedCustomer.orders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#FFF7F8]">
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-[#303030]">
                            {order.orderNumber}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#4A4A4A]">
                            {formatShortDate(order.deliveryDate)}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#4A4A4A] capitalize">
                            {order.orderType.replace('_', ' ')}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-[#303030]">
                            {order.status}
                          </td>
                          <td className="px-3.5 py-2.5 text-[#4A4A4A] capitalize">
                            {order.paymentStatus}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-[#303030] tabular-nums">
                            {formatCurrency(order.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
