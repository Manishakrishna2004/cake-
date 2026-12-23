import { Package } from 'lucide-react';
import { CUSTOMER_TRACKING_STEPS, type AppView, type Order } from '../types/bakery';
import { formatCurrency, formatShortDate, formatTimestamp } from '../lib/dateUtils';
import { SafeImage } from './SafeImage';

interface OrdersViewProps {
  orders: Order[];
  onNavigate: (view: AppView) => void;
}

export function OrdersView({ orders, onNavigate }: OrdersViewProps) {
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
          const mappedIdx = CUSTOMER_TRACKING_STEPS.findIndex((s) => s === order.status);
          const activeStepIdx =
            order.status === 'Preparation Completed'
              ? 3
              : mappedIdx >= 0
                ? mappedIdx
                : 0;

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
                  <p className="font-mono text-base font-semibold text-[#303030] tabular-nums">
                    {formatCurrency(order.total)}
                  </p>
                </div>
              </div>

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
                    <span className="font-mono text-[#303030] tabular-nums shrink-0">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Custom Cake Spec */}
              {order.customCake && (
                <div className="pt-4 border-t border-[#F4C4CF] grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {order.customCake.referenceImageId && (
                    <div className="md:col-span-3 aspect-square rounded-lg overflow-hidden bg-[#FFF7F8] border border-[#F4C4CF]">
                      <SafeImage
                        imageId={order.customCake.referenceImageId}
                        alt="Uploaded custom cake reference"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div
                    className={
                      order.customCake.referenceImageId ? 'md:col-span-9' : 'md:col-span-12'
                    }
                  >
                    <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-2">
                      Custom Cake Requirements ({order.customCake.method === 'upload' ? 'Image Upload' : 'Guided Form'})
                    </p>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                      {order.customCake.cakeType && (
                        <div>
                          <dt className="text-[#6E6E6E]">Cake Type</dt>
                          <dd className="text-[#303030] font-medium">{order.customCake.cakeType}</dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-[#6E6E6E]">Flavour</dt>
                        <dd className="text-[#303030] font-medium">{order.customCake.flavour}</dd>
                      </div>
                      <div>
                        <dt className="text-[#6E6E6E]">Size &amp; Weight</dt>
                        <dd className="text-[#303030] font-medium">
                          {order.customCake.size} ({order.customCake.weight})
                        </dd>
                      </div>
                      {order.customCake.occasion && (
                        <div>
                          <dt className="text-[#6E6E6E]">Occasion</dt>
                          <dd className="text-[#303030] font-medium">{order.customCake.occasion}</dd>
                        </div>
                      )}
                      {order.customCake.designStyle && (
                        <div>
                          <dt className="text-[#6E6E6E]">Design</dt>
                          <dd className="text-[#303030] font-medium">{order.customCake.designStyle}</dd>
                        </div>
                      )}
                      {order.customCake.colorCombination && (
                        <div>
                          <dt className="text-[#6E6E6E]">Colour Palette</dt>
                          <dd className="text-[#303030] font-medium">
                            {order.customCake.colorCombination}
                          </dd>
                        </div>
                      )}
                      {order.customCake.messageOnCake && (
                        <div>
                          <dt className="text-[#6E6E6E]">Message</dt>
                          <dd className="text-[#303030] font-medium italic">
                            “{order.customCake.messageOnCake}”
                          </dd>
                        </div>
                      )}
                    </dl>
                    {order.customCake.additionalInstructions && (
                      <p className="mt-3 text-xs text-[#4A4A4A]">
                        Notes: {order.customCake.additionalInstructions}
                      </p>
                    )}
                  </div>
                </div>
              )}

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
