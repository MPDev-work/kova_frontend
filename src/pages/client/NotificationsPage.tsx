import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { groupNotifications } from '../../components/NotificationModal';
import { useStore } from '../../context/StoreContext';
import { formatRelativeTime } from '../../utils/currency';
import { NotificationsSkeleton } from '../../components/Skeleton';

export function NotificationsPage() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
    orders,
  } = useStore();
  const navigate = useNavigate();

  const groupedNotifications = useMemo(
    () => groupNotifications(notifications),
    [notifications],
  );

  const handleClearAll = () => {
    void clearAllNotifications().catch(() => {});
  };

  const hasAny = groupedNotifications.length > 0 || orders.length > 0;

  return (
    <div className="kova-container px-1.5 md:px-2.5 lg:px-6 pt-3 sm:pt-5 pb-12 flex flex-col gap-1.5 md:gap-2.5">
      <p className="text-[12px] text-[#767676]">
        Home &nbsp;/&nbsp; Notifications
      </p>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold text-black leading-[1.2]">
            Notifications
          </h1>
          <p className="text-[15px] text-[#767676] mt-1">
            Live message alerts, order updates, and payment confirmations.
          </p>
        </div>
        {isSignedIn && (
          <div className="flex items-center gap-2.5 flex-wrap">
            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="bg-white border border-[#ececec] hover:border-[#ff6e20] text-[13.5px] font-semibold text-black px-5 py-2.5 rounded-full transition-colors"
              >
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="bg-[#fff0f0] hover:bg-[#e5322d] text-[#e5322d] hover:text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full transition-colors"
              >
                Clear all
              </button>
            )}
            <Link
              to="/account/notification-preferences"
              className="bg-white border border-[#ececec] hover:border-[#ff6e20] text-[13.5px] font-semibold text-black px-5 py-2.5 rounded-full transition-colors"
            >
              Preferences
            </Link>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#ececec] overflow-hidden rounded-[24px]">
        {bootstrapping && isSignedIn ? (
          <div className="p-2 sm:p-3">
            <NotificationsSkeleton count={4} />
          </div>
        ) : !isSignedIn ? (
          <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
            <FigmaIcon name="bell" className="w-8 h-8 text-[#979797]" />
            <p className="text-[16px] font-semibold text-black">
              Sign in to view notifications
            </p>
            <Link
              to="/login"
              className="bg-[#ff6e20] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full"
            >
              Sign in
            </Link>
          </div>
        ) : !hasAny ? (
          <div className="py-12 px-4 text-center flex flex-col items-center gap-2">
            <FigmaIcon name="bell" className="w-8 h-8 text-[#979797]" />
            <p className="text-[15px] font-semibold text-black">
              No notifications yet
            </p>
            <p className="text-[13px] text-[#767676]">
              New messages, order updates, and Bakong KHQR confirmations will
              appear here.
            </p>
          </div>
        ) : (
          <div className="kova-notif-list divide-y divide-[#ececec]">
            {groupedNotifications.map((group) => {
              const notif = group.latest;
              const isUnread = group.unreadIds.length > 0;
              const isOrder = notif.type === 'order' || notif.type === 'payment';
              const isPayment = notif.type === 'payment';
              const isPromo = notif.type === 'promotion';
              const isPriceDrop = notif.type === 'price_drop';
              const countBadge =
                group.unreadIds.length > 1
                  ? group.unreadIds.length
                  : group.items.length > 1
                    ? group.items.length
                    : null;
              return (
                <button
                  key={group.key}
                  type="button"
                  data-unread={isUnread ? 'true' : 'false'}
                  onClick={() => {
                    group.unreadIds.forEach((id) => {
                      void markNotificationRead(id);
                    });
                    if (isOrder) {
                      const orderKey =
                        notif.data?.order_number ||
                        (notif.data?.order_id
                          ? String(notif.data.order_id)
                          : undefined) ||
                        notif.title.match(/#([A-Za-z0-9-]+)/)?.[1];
                      const isSellerStore = Boolean(
                        user?.store?.id &&
                          notif.data?.store_id &&
                          Number(notif.data.store_id) ===
                            Number(user.store.id),
                      );
                      if (isSellerStore) {
                        navigate(
                          orderKey
                            ? `/seller/orders?order=${encodeURIComponent(orderKey)}`
                            : '/seller/orders',
                        );
                      } else {
                        navigate(
                          orderKey
                            ? `/account/orders?order=${encodeURIComponent(orderKey)}`
                            : '/account/orders',
                        );
                      }
                    } else if (isPromo) {
                      navigate(
                        notif.action_url ||
                          (notif.data?.store_slug
                            ? `/store/${encodeURIComponent(notif.data.store_slug)}`
                            : '/products?promo=1'),
                      );
                    } else if (isPriceDrop) {
                      navigate(
                        notif.action_url ||
                          (notif.data?.product_slug
                            ? `/product/${encodeURIComponent(notif.data.product_slug)}`
                            : '/wishlist'),
                      );
                    } else {
                      navigate(
                        notif.data?.ticket_id
                          ? `/help/tickets?chat=${notif.data.ticket_id}`
                          : '/help/tickets',
                      );
                    }
                  }}
                  className="kova-notif-item w-full text-left px-4 sm:px-5 py-4 bg-transparent hover:bg-[#f5f5f5] flex items-start gap-3.5 transition-colors cursor-pointer"
                >
                  <div className="relative shrink-0 mt-0.5">
                    <span
                      className={`kova-notif-icon w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.06)] ring-1 bg-white ${
                        isUnread
                          ? 'ring-black/8 text-[#111111]'
                          : 'ring-black/6 text-[#94A3B8]'
                      }`}
                    >
                      {notif.avatar_url ? (
                        <img
                          src={notif.avatar_url}
                          alt={group.title}
                          className={`w-full h-full object-cover ${
                            isUnread ? '' : 'opacity-70'
                          }`}
                        />
                      ) : isPayment ? (
                        <FigmaIcon
                          name="zap"
                          className="w-[17px] h-[17px]"
                        />
                      ) : isOrder ? (
                        <FigmaIcon
                          name="shopping-bag"
                          className="w-[17px] h-[17px]"
                        />
                      ) : isPromo || isPriceDrop ? (
                        <FigmaIcon
                          name="tag"
                          className="w-[17px] h-[17px]"
                        />
                      ) : (
                        <FigmaIcon
                          name="message-circle"
                          className="w-[17px] h-[17px]"
                        />
                      )}
                    </span>
                    {countBadge && (
                      <span
                        className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-bold flex items-center justify-center border-2 border-white ${
                          isUnread ? 'bg-[#ff6e20]' : 'bg-[#94A3B8]'
                        }`}
                      >
                        {countBadge}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`kova-notif-title flex items-center gap-1.5 min-w-0 text-[14.5px] leading-snug ${
                          isUnread
                            ? 'font-semibold text-[#111111]'
                            : 'font-medium text-[#64748B]'
                        }`}
                      >
                        {isUnread && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#ff6e20] shrink-0" />
                        )}
                        <span className="truncate">{group.title}</span>
                      </p>
                      <span
                        className={`kova-notif-time text-[12px] shrink-0 whitespace-nowrap ${
                          isUnread ? 'text-[#71717A]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {formatRelativeTime(notif.created_at)}
                      </span>
                    </div>
                    {notif.body && (
                      <p
                        className={`kova-notif-body mt-1 text-[13.5px] leading-relaxed line-clamp-2 ${
                          isUnread ? 'text-[#52525B]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {notif.body}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}

            {orders.map((order) => (
              <Link
                key={`order-${order.id}`}
                to={`/account/orders/${order.order_number}`}
                data-unread="false"
                className="kova-notif-item w-full text-left px-4 sm:px-5 py-4 bg-transparent hover:bg-[#f5f5f5] flex items-start gap-3.5 transition-colors"
              >
                <span className="kova-notif-icon w-10 h-10 rounded-full bg-white text-[#94A3B8] flex items-center justify-center shrink-0 mt-0.5 shadow-[0_1px_3px_rgba(0,0,0,0.06)] ring-1 ring-black/6">
                  <FigmaIcon name="bell" className="w-[17px] h-[17px]" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="kova-notif-title text-[14.5px] font-medium leading-snug text-[#64748B] truncate">
                      Order #{order.order_number} · {order.status}
                    </p>
                    <span className="kova-notif-time text-[12px] text-[#94A3B8] shrink-0 whitespace-nowrap">
                      {formatRelativeTime(order.created_at)}
                    </span>
                  </div>
                  <p className="kova-notif-body text-[13.5px] leading-relaxed text-[#94A3B8] mt-1">
                    Total ${order.total_amount.toFixed(2)} · Payment:{' '}
                    {order.payment_status}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
