import { Bell, CheckCheck, Clock, Package, Sparkles, X } from 'lucide-react';
import { formatCurrency, formatTimestamp } from '../lib/dateUtils';
import type { BakeryNotification } from '../types/bakery';
import { SafeImage } from './SafeImage';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: BakeryNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectProduct: (productId: string) => void;
  onSelectOrder: () => void;
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onSelectProduct,
  onSelectOrder,
}: NotificationsDrawerProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-white h-full border-l border-[#F4C4CF] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#F4C4CF] bg-[#FFF7F8] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#303030]">Notifications</h2>
            <p className="text-xs text-[#6E6E6E] font-mono tabular-nums">
              {unreadCount} unread · {notifications.length} total
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                onClick={onMarkAllRead}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#E34F4D] hover:text-[#cc413f] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 text-[#6E6E6E] hover:text-[#303030] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F4C4CF]">
          {notifications.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="w-8 h-8 text-[#FD85B2] mx-auto mb-3 stroke-[1.5]" />
              <p className="text-sm font-semibold text-[#303030] mb-1">All caught up</p>
              <p className="text-xs text-[#6E6E6E]">
                New Cake+ products, order updates, and 2-day delivery reminders will appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              const isNewProduct = n.type === 'new_product';
              const isPromoOrOffer =
                n.type === 'festival_promotion' ||
                n.type === 'announcement' ||
                n.type === 'offer_broadcast';
              const isReminder = n.type === 'deadline_reminder' || n.type === 'overdue_alert';

              const handleClick = () => {
                if (!n.isRead) onMarkRead(n.id);
                if (isNewProduct && n.productId) {
                  onSelectProduct(n.productId);
                  onClose();
                } else if (n.orderId) {
                  onSelectOrder();
                  onClose();
                }
              };

              return (
                <button
                  key={n.id}
                  onClick={handleClick}
                  className={`w-full text-left p-5 hover:bg-[#FFF7F8] cursor-pointer flex gap-3.5 items-start ${
                    !n.isRead ? 'bg-[#FFF7F8]' : 'bg-white'
                  }`}
                >
                  {(isNewProduct || isPromoOrOffer) && n.productImage ? (
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#FFDBE2]/50 shrink-0 border border-[#F4C4CF]">
                      <SafeImage
                        src={n.productImage}
                        alt={n.productName || 'Cake Plus update'}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        n.type === 'overdue_alert'
                          ? 'bg-[#FEF2F2] text-[#E34F4D]'
                          : isReminder
                            ? 'bg-[#FFFBEB] text-[#B45309]'
                            : isNewProduct || isPromoOrOffer
                              ? 'bg-[#F0FDF4] text-[#2F5E4E]'
                              : 'bg-[#FFDBE2]/60 text-[#303030]'
                      }`}
                    >
                      {isNewProduct || isPromoOrOffer ? (
                        <Sparkles className="w-4 h-4" />
                      ) : isReminder ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <Package className="w-4 h-4" />
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#303030] leading-snug">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="text-[10px] font-semibold text-[#E34F4D] shrink-0">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4A4A4A] leading-relaxed mt-1">{n.message}</p>
                    <div className="flex items-center gap-2 text-[11px] text-[#6E6E6E] mt-2 font-mono">
                      <span>{formatTimestamp(n.createdAt)}</span>
                      {isNewProduct && n.productPrice !== undefined && (
                        <>
                          <span>·</span>
                          <span className="text-[#E34F4D] font-semibold">
                            {formatCurrency(n.productPrice)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
