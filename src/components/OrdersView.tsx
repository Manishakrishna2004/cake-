import { useEffect, useState } from 'react';
import { CreditCard, Package } from 'lucide-react';
import { CUSTOMER_TRACKING_STEPS, type AppView, type Order } from '../types/bakery';
import { formatCurrency, formatShortDate, formatTimestamp } from '../lib/dateUtils';
import { recordOrderPaymentResult } from '../lib/firestoreService';
import { fetchRazorpayConfig, runRazorpayTestCheckout } from '../lib/razorpayClient';
import { SafeImage } from './SafeImage';

interface OrdersViewProps {
  orders: Order[];
  onNavigate: (view: AppView) => void;
}

export function OrdersView({ orders, onNavigate }: OrdersViewProps) {
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [razorpayReady, setRazorpayReady] = useState<boolean | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<{
    orderId: string;
    tone: 'error' | 'warn' | 'ok';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void fetchRazorpayConfig().then((cfg) => {
      if (active) setRazorpayReady(cfg.configured);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRetryPayment = async (order: Order) => {
    if (!razorpayReady) {
      setPaymentMessage({
        orderId: order.id,
        tone: 'warn',
        text: 'Online payment is currently unavailable.',
      });
      return;
    }
    setPayingOrderId(order.id);
    setPaymentMessage(null);
    try {
      const outcome = await runRazorpayTestCheckout({
        appOrderId: order.id,
        orderNumber: order.orderNumber,
        amountRupees: order.total,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
      });

      if (outcome.outcome === 'paid') {
        await recordOrderPaymentResult(order.id, {
          status: 'paid',
          razorpayOrderId: outcome.razorpayOrderId,
          razorpayPaymentId: outcome.razorpayPaymentId,
          paymentMode: 'test',
        });
        setPaymentMessage({
          orderId: order.id,
          tone: 'ok',
          text: `Payment verified in Test Mode (Ref: ${outcome.razorpayPaymentId}).`,
        });
      } else if (outcome.outcome === 'cancelled') {
        await recordOrderPaymentResult(order.id, {
          status: 'pending',
          razorpayOrderId: outcome.razorpayOrderId,
        });
        setPaymentMessage({
          orderId: order.id,
          tone: 'warn',
          text: 'Payment cancelled. Order remains Payment Pending.',
        });
      } else {
        await recordOrderPaymentResult(order.id, {
          status: 'failed',
          razorpayOrderId: outcome.razorpayOrderId,
        });
        setPaymentMessage({
          orderId: order.id,
          tone: 'error',
          text: `Payment failed: ${outcome.reason}`,
        });
      }
    } finally {
      setPayingOrderId(null);
    }
  };
  if (orders.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Package className="w-10 h-10 text-[#FD85B2] mx-auto mb-4 stroke-[1.5]" />
        <h1 className="font-display text-3xl font-semibold text-[#303030] mb-2">
          No orders yet
        </h1>
        <p className="text-sm text-[#4A4A4A] mb-6">
          Once you order from our Cake+ menu or submit a custom cake request, live status updates
          will appear here.
        </p>
        <button
          onClick={() => onNavigate('catalog')}
          className="px-5 py-2.5 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
        >
          Explore Menu
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12 space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
          Order Tracking &amp; History
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#303030]">
          Your Orders
        </h1>
      </div>

      <div className="space-y-5">
        {orders.map((order) => {
          const isRejected = order.status === 'Rejected';
          const normalizedStatus =
            order.status === 'Confirmed'
              ? 'Order Confirmed'
              : order.status === 'Preparation Started' || order.status === 'In Progress'
                ? 'Preparing'
                : order.status === 'Ready for Pickup / Delivery' ||
                    order.status === 'Out for Delivery'
                  ? 'Ready for Pickup / Out for Delivery'
                  : order.status;
          const mappedIdx = CUSTOMER_TRACKING_STEPS.findIndex((s) => s === normalizedStatus);
          const activeStepIdx = mappedIdx >= 0 ? mappedIdx : 0;

          return (
            <article
              key={order.id}
              className="bg-white border border-[#F4C4CF] rounded-2xl p-6 space-y-5 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#F4C4CF]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E6E]">
                    <span className="font-mono font-semibold text-[#303030]">
                      {order.orderNumber}
                    </span>
                    <span>·</span>
                    <span>Placed {formatTimestamp(order.createdAt)}</span>
                    <span>·</span>
                    <span className="capitalize">{order.fulfillmentType}</span>
                  </div>
                  <p className="text-sm font-medium text-[#303030] mt-1">
                    Scheduled for {formatShortDate(order.deliveryDate)} at {order.deliveryTime}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className={`text-xs font-semibold ${isRejected ? 'text-[#B91C1C]' : 'text-[#E34F4D]'}`}>
                    {order.status}
                  </p>
                  {order.customCake?.quoteStatus === 'pending_quote' ? (
                    <p className="text-xs font-semibold text-[#B45309] mt-0.5">
                      Quote Pending Review
                    </p>
                  ) : (
                    <p className="font-mono text-base font-semibold text-[#303030] tabular-nums">
                      {formatCurrency(order.total)}
                    </p>
                  )}
                  <p
                    className={`text-[11px] font-semibold mt-0.5 ${
                      order.paymentStatus === 'paid'
                        ? 'text-[#2F5E4E]'
                        : order.paymentStatus === 'failed'
                          ? 'text-[#B91C1C]'
                          : 'text-[#6E6E6E]'
                    }`}
                  >
                    {order.paymentMethod === 'online_razorpay_test'
                      ? order.paymentStatus === 'paid'
                        ? `Paid (Razorpay Test)`
                        : order.paymentStatus === 'failed'
                          ? 'Online Payment Failed'
                          : 'Online Payment Pending'
                      : order.paymentMethod === 'pay_on_pickup'
                        ? 'Pay on Pickup'
                        : 'Cash on Delivery'}
                  </p>
                  {order.razorpayPaymentId && (
                    <p className="font-mono text-[10px] text-[#6E6E6E]">
                      Ref: {order.razorpayPaymentId}
                    </p>
                  )}
                </div>
              </div>

              {paymentMessage && paymentMessage.orderId === order.id && (
                <p
                  className={`text-xs rounded-lg px-3.5 py-2 border ${
                    paymentMessage.tone === 'ok'
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#2F5E4E]'
                      : paymentMessage.tone === 'warn'
                        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  }`}
                >
                  {paymentMessage.text}
                </p>
              )}

              {!isRejected &&
                order.paymentMethod === 'online_razorpay_test' &&
                (order.paymentStatus === 'pending' || order.paymentStatus === 'failed') &&
                order.total > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl px-4 py-3">
                    <p className="text-xs text-[#4A4A4A]">
                      {razorpayReady === false
                        ? 'Online payment is currently unavailable.'
                        : order.paymentStatus === 'failed'
                          ? 'Your previous online test payment did not complete. Retry below.'
                          : 'Complete your Razorpay Test Mode payment to verify this order.'}
                    </p>
                    <button
                      disabled={payingOrderId === order.id || razorpayReady === false}
                      onClick={() => void handleRetryPayment(order)}
                      className="px-4 py-2 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {razorpayReady === false
                        ? 'Currently Unavailable'
                        : payingOrderId === order.id
                          ? 'Opening Checkout...'
                          : 'Retry Payment (Test Mode)'}
                    </button>
                  </div>
                )}

              {/* Status progress bar */}
              {!isRejected ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {CUSTOMER_TRACKING_STEPS.map((step, idx) => {
                    const done = idx <= activeStepIdx;
                    return (
                      <div key={step} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            done ? 'bg-[#E34F4D]' : 'bg-[#FFDBE2]'
                          }`}
                        />
                        <p
                          className={`text-[11px] leading-tight ${
                            done ? 'text-[#303030] font-medium' : 'text-[#9E9E9E]'
                          }`}
                        >
                          {step.replace('Ready for Pickup / Delivery', 'Ready')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
                  This order could not be accepted. Please call Cake+ Tiruppur (9787 855 755) if you
                  have questions.
                </p>
              )}

              {/* Order Items */}
              <div className="space-y-2.5 text-sm">
                {order.items.map((item, i) => (
                  <div key={`${item.productId}-${i}`} className="flex justify-between gap-4">
                    <div className="text-[#4A4A4A]">
                      <span className="font-mono text-[#303030]">{item.quantity}×</span> {item.name}
                      {(item.cakeType || item.weight) && (
                        <span className="block text-xs text-[#6E6E6E]">
                          {[item.cakeType, item.weight].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[#303030] tabular-nums shrink-0 text-xs">
                      {order.customCake?.quoteStatus === 'pending_quote' && item.price === 0
                        ? `Ref. from ${formatCurrency(order.customCake.estimatedPrice)}`
                        : formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Custom Cake Spec */}
              {order.customCake && (() => {
                const cc = order.customCake;
                const refIds = cc.referenceImageIds?.length
                  ? cc.referenceImageIds
                  : cc.referenceImageId
                    ? [cc.referenceImageId]
                    : [];
                return (
                  <div className="pt-4 border-t border-[#F4C4CF] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D]">
                        Custom Cake Requirements ({cc.method === 'upload' ? 'Image Upload' : 'Guided Builder'})
                      </p>
                      {cc.quoteStatus === 'pending_quote' && (
                        <span className="text-[11px] font-semibold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-0.5 rounded-lg">
                          Awaiting Owner Price Confirmation
                        </span>
                      )}
                      {cc.quoteStatus === 'confirmed' && (
                        <span className="text-[11px] font-semibold text-[#2F5E4E] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 rounded-lg">
                          Quote Confirmed by Owner
                        </span>
                      )}
                    </div>

                    {refIds.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {refIds.map((imgId, idx) => (
                          <div
                            key={`${imgId}-${idx}`}
                            className="aspect-square rounded-xl overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF]"
                          >
                            <SafeImage
                              imageId={imgId}
                              alt={`Uploaded custom cake reference ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                      {cc.occasion && (
                        <div>
                          <dt className="text-[#6E6E6E]">Occasion</dt>
                          <dd className="text-[#303030] font-medium">{cc.occasion}</dd>
                        </div>
                      )}
                      {cc.shape && (
                        <div>
                          <dt className="text-[#6E6E6E]">Shape</dt>
                          <dd className="text-[#303030] font-medium">{cc.shape}</dd>
                        </div>
                      )}
                      {cc.cakeType && (
                        <div>
                          <dt className="text-[#6E6E6E]">Cake Type</dt>
                          <dd className="text-[#303030] font-medium">{cc.cakeType}</dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-[#6E6E6E]">Flavour</dt>
                        <dd className="text-[#303030] font-medium">{cc.flavour}</dd>
                      </div>
                      <div>
                        <dt className="text-[#6E6E6E]">Size &amp; Weight</dt>
                        <dd className="text-[#303030] font-medium">
                          {cc.size} ({cc.weight})
                        </dd>
                      </div>
                      {cc.frosting && (
                        <div>
                          <dt className="text-[#6E6E6E]">Frosting</dt>
                          <dd className="text-[#303030] font-medium">{cc.frosting}</dd>
                        </div>
                      )}
                      {cc.filling && (
                        <div>
                          <dt className="text-[#6E6E6E]">Filling</dt>
                          <dd className="text-[#303030] font-medium">{cc.filling}</dd>
                        </div>
                      )}
                      {cc.designStyle && (
                        <div>
                          <dt className="text-[#6E6E6E]">Design Theme</dt>
                          <dd className="text-[#303030] font-medium">{cc.designStyle}</dd>
                        </div>
                      )}
                      {cc.colorCombination && (
                        <div>
                          <dt className="text-[#6E6E6E]">Colour Palette</dt>
                          <dd className="text-[#303030] font-medium">{cc.colorCombination}</dd>
                        </div>
                      )}
                      {cc.decorations && cc.decorations.length > 0 && (
                        <div className="col-span-2 sm:col-span-3">
                          <dt className="text-[#6E6E6E]">Additional Decorations</dt>
                          <dd className="text-[#303030] font-medium">{cc.decorations.join(', ')}</dd>
                        </div>
                      )}
                      {cc.messageOnCake && (
                        <div className="col-span-2 sm:col-span-3">
                          <dt className="text-[#6E6E6E]">Message on Cake</dt>
                          <dd className="text-[#303030] font-medium italic">“{cc.messageOnCake}”</dd>
                        </div>
                      )}
                    </dl>
                    {cc.dietaryNotes && (
                      <p className="text-xs text-[#B91C1C] font-medium">
                        Dietary notes: {cc.dietaryNotes}
                      </p>
                    )}
                    {cc.additionalInstructions && (
                      <p className="text-xs text-[#4A4A4A]">
                        Notes: {cc.additionalInstructions}
                      </p>
                    )}
                    {cc.quoteNote && (
                      <p className="text-xs text-[#2F5E4E] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3.5 py-2.5">
                        Owner quote note: {cc.quoteNote}
                      </p>
                    )}
                  </div>
                );
              })()}

              {order.kitchenNotes && (
                <p className="text-xs text-[#4A4A4A] bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg px-3.5 py-2.5">
                  Cake+ kitchen note: {order.kitchenNotes}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
