import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteAddress, saveAddress, updateUserProfile } from '../lib/firestoreService';
import { isKitchenRole, type Address, type UserProfile } from '../types/bakery';

interface AccountViewProps {
  userProfile: UserProfile;
  addresses: Address[];
  onProfileUpdated: () => void;
  onAddressesUpdated: () => void;
  onSignOut: () => void;
}

export function AccountView({
  userProfile,
  addresses,
  onProfileUpdated,
  onAddressesUpdated,
  onSignOut,
}: AccountViewProps) {
  // Section 1: Personal Information
  const [name, setName] = useState(userProfile.name);
  const [phone, setPhone] = useState(userProfile.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Section 2: Notification Preferences
  const [notifyNewProducts, setNotifyNewProducts] = useState(userProfile.notifyNewProducts);
  const [notifyOrderUpdates, setNotifyOrderUpdates] = useState(userProfile.notifyOrderUpdates);
  const [notifyReminders, setNotifyReminders] = useState(userProfile.notifyReminders);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState<string | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  // Section 3: Saved Delivery Addresses (Add / Edit / Delete)
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [label, setLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState(userProfile.name);
  const [addrPhone, setAddrPhone] = useState(userProfile.phone ?? '');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isDefault, setIsDefault] = useState(addresses.length === 0);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);

  useEffect(() => {
    setName(userProfile.name);
    setPhone(userProfile.phone ?? '');
    setNotifyNewProducts(userProfile.notifyNewProducts);
    setNotifyOrderUpdates(userProfile.notifyOrderUpdates);
    setNotifyReminders(userProfile.notifyReminders);
  }, [
    userProfile.uid,
    userProfile.name,
    userProfile.phone,
    userProfile.notifyNewProducts,
    userProfile.notifyOrderUpdates,
    userProfile.notifyReminders,
  ]);

  const handleSavePersonalInfo = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      await updateUserProfile(userProfile.uid, {
        name,
        phone,
      });
      setProfileNotice('Personal information updated.');
      onProfileUpdated();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save personal information.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsNotice(null);
    setPrefsError(null);
    try {
      await updateUserProfile(userProfile.uid, {
        notifyNewProducts,
        notifyOrderUpdates,
        notifyReminders,
      });
      setPrefsNotice('Notification preferences saved.');
      onProfileUpdated();
    } catch (err) {
      setPrefsError(
        err instanceof Error ? err.message : 'Unable to save notification preferences.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const openAddAddressForm = () => {
    setEditingAddressId(null);
    setLabel('Home');
    setRecipientName(userProfile.name);
    setAddrPhone(userProfile.phone ?? '');
    setStreet('');
    setCity('');
    setPostalCode('');
    setInstructions('');
    setIsDefault(addresses.length === 0);
    setAddrError(null);
    setShowAddrForm(true);
  };

  const openEditAddressForm = (addr: Address) => {
    setEditingAddressId(addr.id);
    setLabel(addr.label);
    setRecipientName(addr.recipientName);
    setAddrPhone(addr.phone ?? '');
    setStreet(addr.street);
    setCity(addr.city);
    setPostalCode(addr.postalCode ?? '');
    setInstructions(addr.instructions ?? '');
    setIsDefault(Boolean(addr.isDefault));
    setAddrError(null);
    setShowAddrForm(true);
  };

  const closeAddressForm = () => {
    setShowAddrForm(false);
    setEditingAddressId(null);
    setAddrError(null);
  };

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (!street.trim() || !city.trim()) return;
    setSavingAddr(true);
    setAddrError(null);
    try {
      if (isDefault) {
        const previousDefaults = addresses.filter(
          (a) => a.isDefault && a.id !== editingAddressId
        );
        await Promise.all(
          previousDefaults.map((prev) =>
            saveAddress(
              userProfile.uid,
              {
                label: prev.label,
                recipientName: prev.recipientName,
                phone: prev.phone ?? '',
                street: prev.street,
                city: prev.city,
                postalCode: prev.postalCode ?? '',
                instructions: prev.instructions ?? '',
                isDefault: false,
              },
              prev.id
            )
          )
        );
      }

      await saveAddress(
        userProfile.uid,
        {
          label: label.trim() || 'Home',
          recipientName: recipientName.trim() || userProfile.name,
          phone: addrPhone.trim(),
          street: street.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          instructions: instructions.trim(),
          isDefault,
        },
        editingAddressId ?? undefined
      );
      closeAddressForm();
      onAddressesUpdated();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to save delivery address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleRemoveAddress = async (id: string) => {
    setAddrError(null);
    try {
      await deleteAddress(userProfile.uid, id);
      if (editingAddressId === id) {
        closeAddressForm();
      }
      onAddressesUpdated();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to delete delivery address.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
            Account · {isKitchenRole(userProfile.role) ? 'Kitchen Staff' : userProfile.role}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#303030]">
            Profile &amp; Addresses
          </h1>
        </div>
        <button
          onClick={onSignOut}
          className="px-4 py-2 text-xs font-semibold text-[#4A4A4A] bg-white border border-[#F4C4CF] rounded-lg hover:text-[#E34F4D] hover:border-[#E34F4D] inline-flex items-center gap-2 cursor-pointer self-start transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {/* 1. Personal Information */}
      <form
        onSubmit={handleSavePersonalInfo}
        className="bg-white border border-[#F4C4CF] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
      >
        <h2 className="font-display text-xl font-semibold text-[#303030]">Personal Information</h2>
        {profileNotice && (
          <p className="text-xs text-[#2F5E4E] bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 rounded-lg">
            {profileNotice}
          </p>
        )}
        {profileError && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-lg">
            {profileError}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#4A4A4A] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4A4A4A] mb-1">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 97878 55755"
              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#4A4A4A] mb-1">Verified Email</label>
          <input
            type="email"
            value={userProfile.email}
            disabled
            className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-lg bg-[#FFF7F8] text-[#6E6E6E]"
          />
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="px-5 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-lg hover:bg-[#cc413f] cursor-pointer disabled:opacity-60 transition-colors"
        >
          {savingProfile ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      {/* 2. Notification Preferences */}
      <form
        onSubmit={handleSavePreferences}
        className="bg-white border border-[#F4C4CF] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
      >
        <h2 className="font-display text-xl font-semibold text-[#303030]">
          Notification Preferences
        </h2>
        {prefsNotice && (
          <p className="text-xs text-[#2F5E4E] bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 rounded-lg">
            {prefsNotice}
          </p>
        )}
        {prefsError && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-lg">
            {prefsError}
          </p>
        )}
        <div className="space-y-3">
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={notifyNewProducts}
              onChange={(e) => setNotifyNewProducts(e.target.checked)}
              className="mt-0.5 rounded accent-[#E34F4D]"
            />
            <span>
              <strong className="font-medium text-[#303030]">New Product Launches</strong>
              <span className="block text-xs text-[#6E6E6E]">
                Receive an in-app notification whenever Cake+ adds a new cake or treat.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={notifyOrderUpdates}
              onChange={(e) => setNotifyOrderUpdates(e.target.checked)}
              className="mt-0.5 rounded accent-[#E34F4D]"
            />
            <span>
              <strong className="font-medium text-[#303030]">Order Status Updates</strong>
              <span className="block text-xs text-[#6E6E6E]">
                Get notified as your order moves from confirmation to kitchen prep and delivery.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={notifyReminders}
              onChange={(e) => setNotifyReminders(e.target.checked)}
              className="mt-0.5 rounded accent-[#E34F4D]"
            />
            <span>
              <strong className="font-medium text-[#303030]">Delivery Reminders</strong>
              <span className="block text-xs text-[#6E6E6E]">
                Helpful reminders before scheduled pickup or celebration cake deliveries.
              </span>
            </span>
          </label>
        </div>
        <button
          type="submit"
          disabled={savingPrefs}
          className="px-5 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-lg hover:bg-[#cc413f] cursor-pointer disabled:opacity-60 transition-colors"
        >
          {savingPrefs ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      {/* 3. Saved Delivery Addresses */}
      <section className="bg-white border border-[#F4C4CF] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-[#303030]">
            Saved Delivery Addresses
          </h2>
          <button
            type="button"
            onClick={() => (showAddrForm && !editingAddressId ? closeAddressForm() : openAddAddressForm())}
            className="px-3.5 py-2 text-xs font-semibold text-[#303030] border border-[#F4C4CF] rounded-lg hover:bg-[#FFF7F8] hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#E34F4D]" />
            Add Address
          </button>
        </div>

        {addrError && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-lg">
            {addrError}
          </p>
        )}

        {showAddrForm && (
          <form
            onSubmit={handleSaveAddress}
            className="p-5 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl space-y-3"
          >
            <p className="text-xs font-semibold text-[#303030]">
              {editingAddressId ? 'Edit Delivery Address' : 'Add Delivery Address'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Label (Home, Office)"
                className="px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
              />
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Recipient name"
                className="px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
              />
              <input
                type="tel"
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                placeholder="Phone (+91...)"
                className="px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
              />
            </div>
            <input
              type="text"
              required
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="Door no., street & landmark (e.g. Avinashi Road)"
              className="w-full px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Tiruppur)"
                className="px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
              />
              <input
                type="text"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="PIN code (e.g. 641603)"
                className="px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
              />
            </div>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Landmark or delivery note (optional)"
              className="w-full px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-lg focus:outline-none focus:border-[#E34F4D]"
            />
            <label className="inline-flex items-center gap-2 text-xs text-[#4A4A4A] cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="accent-[#E34F4D]"
              />
              Use as default address
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingAddr}
                className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-lg hover:bg-[#cc413f] cursor-pointer disabled:opacity-60 transition-colors"
              >
                {savingAddr
                  ? 'Saving...'
                  : editingAddressId
                    ? 'Update Address'
                    : 'Save Address'}
              </button>
              <button
                type="button"
                onClick={closeAddressForm}
                className="px-4 py-2 text-xs font-medium text-[#4A4A4A] bg-white border border-[#F4C4CF] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {addresses.length === 0 ? (
          <p className="text-sm text-[#6E6E6E] py-2">
            No delivery addresses saved yet. Add one for faster Tiruppur delivery checkout.
          </p>
        ) : (
          <div className="divide-y divide-[#F4C4CF]">
            {addresses.map((addr) => (
              <div key={addr.id} className="py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#E34F4D] mt-0.5 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold text-[#303030]">
                      {addr.label}
                      {addr.isDefault ? ' · Default' : ''}
                    </p>
                    <p className="text-[#4A4A4A]">
                      {addr.recipientName} — {addr.street}, {addr.city} {addr.postalCode}
                    </p>
                    {addr.phone && (
                      <p className="text-xs text-[#6E6E6E] mt-0.5">{addr.phone}</p>
                    )}
                    {addr.instructions && (
                      <p className="text-xs text-[#6E6E6E] mt-0.5">{addr.instructions}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditAddressForm(addr)}
                    aria-label={`Edit ${addr.label} address`}
                    className="p-1.5 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveAddress(addr.id)}
                    aria-label={`Delete ${addr.label} address`}
                    className="p-1.5 text-[#6E6E6E] hover:text-[#E34F4D] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
