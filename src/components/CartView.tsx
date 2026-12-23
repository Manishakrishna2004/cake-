import { useState, type FormEvent } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { addDaysISO, formatCurrency } from '../lib/dateUtils';
import { createOrder } from '../lib/firestoreService';
import type { Address, AppView, CartItem, UserProfile } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface CartViewProps {
  cart: CartItem[];
  userProfile: UserProfile | null;
  addresses: Address[];
  onUpdateQty: (cartKey: string, qty: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onNavigate: (view: AppView, category?: string) => void;
}

export function CartView({
  cart,
  userProfile,
  addresses,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onNavigate,
}: CartViewProps) {
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    () => (addresses.find((a) => a.isDefault) ?? addresses[0])?.id ?? ''
  );
  const [manualAddress, setManualAddress] = useState('');
  const [phone, setPhone] = useState(userProfile?.phone ?? '');
  const [deliveryDate, setDeliveryDate] = useState(addDaysISO(2));
  const [deliveryTime, setDeliveryTime] = useState('11:00');
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'pay_on_pickup'>(
    'cash_on_delivery'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    total: number;
    date: string;
  } | null>(null);

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const deliveryFee =
    cart.length > 0 && fulfillmentType === 'delivery' ? (subtotal >= 1000 ? 0 : 60) : 0;
  const total = subtotal + deliveryFee;

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!userProfile) {
      onNavigate('login');
      return;
    }
    if (cart.length === 0) return;

    let resolvedAddress = `Cake Plus Pickup — ${CAKEPLUS_BRAND.address}`;
    if (fulfillmentType === 'delivery') {
      const picked = addresses.find((a) => a.id === selectedAddressId);
      if (picked) {
        resolvedAddress = `${picked.recipientName} — ${picked.street}, ${picked.city} ${picked.postalCode ?? ''}`.trim();
      } else if (manualAddress.trim().length >= 5) {
        resolvedAddress = manualAddress.trim();
      } else {
        setError('Please select a saved delivery address or enter a full street address.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const { orderNumber } = await createOrder({
        customerId: userProfile.uid,
        customerName: userProfile.name,
        customerEmail: userProfile.email,
        customerPhone: phone.trim() || userProfile.phone || '',
        orderType: 'catalog',
        items: cart.map((item) => ({
          productId: item.product.id,
          name: item.product.name,
          price: item.unitPrice,
          quantity: item.quantity,
          imageUrl: item.product.imageUrl,
          weight: item.selectedWeight || item.product.weight || '',
          cakeType: item.selectedCakeType || '',
        })),
        fulfillmentType,
        deliveryAddress: resolvedAddress,
        deliveryDate,
        deliveryTime,
        prepDeadline: deliveryDate,
        subtotal,
        deliveryFee,
        total,
        paymentMethod: fulfillmentType === 'pickup' ? 'pay_on_pickup' : paymentMethod,
        paymentStatus: 'pending',
      });
      setConfirmedOrder({ orderNumber, total, date: deliveryDate });
      onClearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place your order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-10">
          <CheckCircle2 className="w-12 h-12 text-[#E34F4D] mx-auto mb-4" />
          <h1 className="font-display text-3xl text-[#303030] mb-2">Order confirmed!</h1>
          <p className="font-mono text-sm text-[#4A4A4A] mb-4">
            Order #{confirmedOrder.orderNumber} · {formatCurrency(confirmedOrder.total)}
          </p>
          <p className="text-sm text-[#4A4A4A] leading-relaxed mb-8">
            Scheduled for <span className="font-semibold text-[#303030]">{confirmedOrder.date}</span>.
            Our Cake Plus team in Tiruppur has received your order and will confirm preparation shortly.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => onNavigate('orders')}
              className="px-5 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl cursor-pointer"
            >
              Track My Order
            </button>
            <button
              onClick={() => onNavigate('catalog', 'All')}
              className="px-5 py-2.5 bg-white border border-[#F4C4CF] text-[#303030] text-sm font-semibold rounded-xl cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShoppingBag className="w-10 h-10 text-[#E34F4D] mx-auto mb-4 stroke-[1.5]" />
        <h1 className="font-display text-3xl text-[#303030] mb-2">Your cart is empty</h1>
        <p className="text-sm text-[#4A4A4A] mb-6">
          Explore Cake Plus flavours or request a customized celebration cake.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => onNavigate('catalog', 'All')}
            className="px-5 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            Browse Products
          </button>
          <button
            onClick={() => onNavigate('custom-cake')}
            className="px-5 py-2.5 bg-white border border-[#F4C4CF] text-[#303030] text-sm font-semibold rounded-xl cursor-pointer"
          >
            Custom Cake Studio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl sm:text-4xl text-[#303030] mb-8">
        Cart &amp; Checkout
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-[#F4C4CF] rounded-2xl divide-y divide-[#FFDBE2]">
          {cart.map((item) => (
            <div key={item.cartKey} className="p-5 flex gap-4 items-center">
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FFF7F8] shrink-0">
                <SafeImage
                  src={item.product.imageUrl}
                  imageId={item.product.imageId}
                  alt={item.product.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-[#E34F4D]">{item.product.category}</p>
                <h2 className="font-semibold text-base text-[#303030] truncate">
                  {item.product.name}
                </h2>
                {(item.selectedCakeType || item.selectedWeight) && (
                  <p className="text-xs text-[#4A4A4A]">
                    {[item.selectedCakeType, item.selectedWeight].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="font-mono text-xs text-[#4A4A4A] tabular-nums mt-0.5">
                  {formatCurrency(item.unitPrice)} each
                </p>
                <div className="mt-2.5 flex items-center gap-3">
                  <div className="inline-flex items-center border border-[#F4C4CF] rounded-lg bg-[#FFF7F8]">
                    <button
                      onClick={() => onUpdateQty(item.cartKey, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="p-1.5 text-[#303030] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 font-mono text-xs font-medium tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => onUpdateQty(item.cartKey, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="p-1.5 text-[#303030] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    onClick={() => onRemoveItem(item.cartKey)}
                    className="text-xs text-[#4A4A4A] hover:text-[#E34F4D] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-semibold text-[#303030] tabular-nums">
                  {formatCurrency(item.unitPrice * item.quantity)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCheckout}
          className="lg:col-span-5 bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-5 lg:sticky lg:top-28"
        >
          <h2 className="font-display text-xl text-[#303030]">Order Details</h2>

          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setFulfillmentType('delivery');
                setPaymentMethod('cash_on_delivery');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                fulfillmentType === 'delivery'
                  ? 'bg-[#E34F4D] text-white'
                  : 'text-[#4A4A4A]'
              }`}
            >
              Delivery {subtotal >= 1000 ? '(Free)' : '(₹60)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFulfillmentType('pickup');
                setPaymentMethod('pay_on_pickup');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                fulfillmentType === 'pickup'
                  ? 'bg-[#E34F4D] text-white'
                  : 'text-[#4A4A4A]'
              }`}
            >
              Shop Pickup (Free)
            </button>
          </div>

          {fulfillmentType === 'delivery' ? (
            <div className="space-y-3">
              {addresses.length > 0 && (
                <select
                  value={selectedAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                >
                  <option value="">Enter a different address below</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} — {a.street}, {a.city}
                    </option>
                  ))}
                </select>
              )}
              {!selectedAddressId && (
                <textarea
                  rows={2}
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="Delivery address in Tiruppur (door no, street, landmark, pincode)"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                />
              )}
            </div>
          ) : (
            <p className="text-xs text-[#4A4A4A] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3">
              Pickup at: {CAKEPLUS_BRAND.address}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4A4A4A] mb-1">Delivery Date</label>
              <input
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A4A4A] mb-1">Time</label>
              <input
                type="time"
                required
                value={deliveryTime}
                onChange={(e) => setDeliveryTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
            </div>
          </div>

          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Mobile number for order confirmation"
            className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
          />

          <div className="border-t border-[#FFDBE2] pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#4A4A4A]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#4A4A4A]">
              <span>{fulfillmentType === 'delivery' ? 'Delivery (Free over ₹1,000)' : 'Pickup'}</span>
              <span className="font-mono tabular-nums">
                {deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#303030] pt-2 border-t border-[#FFDBE2]">
              <span>Total</span>
              <span className="font-mono text-[#E34F4D] tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] transition-colors cursor-pointer disabled:opacity-60"
          >
            {userProfile
              ? submitting
                ? 'Placing Order...'
                : `Place Order · ${formatCurrency(total)}`
              : 'Log In to Checkout'}
          </button>
        </form>
      </div>
    </div>
  );
}
