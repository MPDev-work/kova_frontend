import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FigmaIcon } from './FigmaIcon';
import { RightSlideModal } from './RightSlideModal';
import { useClientDrawer } from '../context/ClientDrawerContext';
import { useStore } from '../context/StoreContext';
import { formatRelativeTime } from '../utils/currency';
import type { UserNotificationItem } from '../types/marketplace';

export interface GroupedNotification {
  key: string;
  latest: UserNotificationItem;
  items: UserNotificationItem[];
  unreadIds: number[];
  title: string;
  senderName: string | null;
}

function extractSenderName(notif: UserNotificationItem): string | null {
  if (notif.data?.sender_name) return notif.data.sender_name;
  const match = notif.title.match(/from\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

// eslint-disable-next-line react-refresh/only-export-components
export function groupNotifications(
  notifications: UserNotificationItem[],
): GroupedNotification[] {
  const groups: GroupedNotification[] = [];
  const indexByKey = new Map<string, number>();

  for (const notif of notifications) {
    const senderName = extractSenderName(notif);
    const isMessage = notif.type === 'message';
    const groupKey =
      isMessage && senderName
        ? `msg:${notif.data?.ticket_id ?? notif.action_url ?? ''}:${senderName.toLowerCase()}`
        : `single:${notif.id}`;

    const existingIdx = indexByKey.get(groupKey);
    if (existingIdx !== undefined) {
      const group = groups[existingIdx];
      group.items.push(notif);
      if (!notif.read_at) {
        group.unreadIds.push(notif.id);
      }
    } else {
      indexByKey.set(groupKey, groups.length);
      groups.push({
        key: groupKey,
        latest: notif,
        items: [notif],
        unreadIds: notif.read_at ? [] : [notif.id],
        title: notif.title,
        senderName,
      });
    }
  }

  return groups.map((group) => {
    const unreadCount = group.unreadIds.length;
    const totalCount = group.items.length;
    let title = group.latest.title;

    if (group.latest.type === 'message' && group.senderName) {
      if (unreadCount > 1) {
        title = `${unreadCount} new messages from ${group.senderName}`;
      } else if (unreadCount === 0 && totalCount > 1) {
        title = `${totalCount} messages from ${group.senderName}`;
      }
    }

    return {
      ...group,
      title,
    };
  });
}

interface NotificationModalProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationModal({ open, onClose }: NotificationModalProps) {
  const {
    isSignedIn,
    user,
    notifications,
    unreadNotificationsCount,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
  } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const { openMessages } = useClientDrawer();

  const grouped = useMemo(
    () => groupNotifications(notifications),
    [notifications],
  );

  useEffect(() => {
    if (open && isSignedIn) {
      void refreshNotifications(false);
    }
  }, [open, isSignedIn, refreshNotifications]);

  const getNotificationTargetUrl = (notif: UserNotificationItem) => {
    const isAdminUser = Boolean(
      user?.roles?.some((r) => r === 'admin' || r === 'root_admin'),
    );

    if (notif.type === 'order' || notif.type === 'payment') {
      if (isAdminUser || location.pathname.startsWith('/admin')) {
        return '/admin/bakong';
      }
      const orderKey =
        notif.data?.order_number ||
        (notif.data?.order_id ? String(notif.data.order_id) : undefined) ||
        notif.title.match(/#([A-Za-z0-9-]+)/)?.[1];
      const isStoreOwner = Boolean(
        user?.roles?.includes('store_owner') || user?.store,
      );
      if (
        isStoreOwner &&
        ((user?.store?.id &&
          notif.data?.store_id &&
          Number(notif.data.store_id) === Number(user.store.id)) ||
          location.pathname.startsWith('/seller'))
      ) {
        return orderKey
          ? `/seller/orders?order=${encodeURIComponent(orderKey)}`
          : '/seller/orders';
      }
      if (notif.action_url) return notif.action_url;
      return orderKey
        ? `/account/orders?order=${encodeURIComponent(orderKey)}`
        : '/account/orders';
    }

    if (notif.type === 'promotion') {
      if (notif.action_url) return notif.action_url;
      if (notif.data?.store_slug) {
        return `/store/${encodeURIComponent(notif.data.store_slug)}`;
      }
      return '/products?promo=1';
    }

    if (notif.type === 'price_drop') {
      if (notif.action_url) return notif.action_url;
      if (notif.data?.product_slug) {
        return `/product/${encodeURIComponent(notif.data.product_slug)}`;
      }
      return '/wishlist';
    }

    const ticketId = notif.data?.ticket_id;
    const isStoreOwner = Boolean(
      user?.roles?.includes('store_owner') || user?.store,
    );
    const matchesSellerStore = Boolean(
      isStoreOwner &&
        user?.store?.id &&
        notif.data?.store_id &&
        Number(notif.data.store_id) === Number(user.store.id),
    );

    if (ticketId) {
      if (matchesSellerStore || location.pathname.startsWith('/seller')) {
        return `/seller/messages?chat=${ticketId}`;
      }
      if (
        (isAdminUser && !notif.data?.store_id) ||
        location.pathname.startsWith('/admin')
      ) {
        return `/admin/tickets?chat=${ticketId}`;
      }
      return `/help/tickets?chat=${ticketId}`;
    }

    if (location.pathname.startsWith('/seller')) return '/seller/messages';
    if (location.pathname.startsWith('/admin')) return '/admin/tickets';
    return '/help/tickets';
  };

  const handlePrimaryClick = (group: GroupedNotification) => {
    group.unreadIds.forEach((id) => {
      void markNotificationRead(id);
    });
    onClose();
    const targetUrl = getNotificationTargetUrl(group.latest);
    if (targetUrl.startsWith('/help/tickets')) {
      const ticketId = group.latest.data?.ticket_id
        ? Number(group.latest.data.ticket_id)
        : null;
      openMessages({ chatId: ticketId });
      return;
    }
    navigate(targetUrl);
  };

  const handleClearAll = () => {
    void clearAllNotifications().catch(() => {});
  };

  const subtitle =
    unreadNotificationsCount > 0
      ? `${unreadNotificationsCount} unread notification${
          unreadNotificationsCount === 1 ? '' : 's'
        }`
      : 'You are all caught up';

  const handleOpenAllMessages = () => {
    onClose();
    if (location.pathname.startsWith('/seller')) {
      navigate('/seller/messages');
    } else if (location.pathname.startsWith('/admin')) {
      navigate('/admin/tickets');
    } else {
      openMessages();
    }
  };

  const footerContent = (
    <div className="px-3.5 py-2.5 flex flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar">
      <button
        type="button"
        onClick={handleOpenAllMessages}
        className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
      >
        Open all messages
      </button>
      <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
        {unreadNotificationsCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="bg-white border border-[#ececec] hover:border-[#ff6e20] text-[12px] font-semibold text-black px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Mark all read
          </button>
        )}
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="bg-[#fff0f0] hover:bg-[#e5322d] text-[#e5322d] hover:text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );

  const renderNotificationCards = () => (
    <div className="kova-notif-list divide-y divide-[#ececec]">
      {grouped.map((group) => {
        const notif = group.latest;
        const isUnread = group.unreadIds.length > 0;
        const isOrder = notif.type === 'order';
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
            onClick={() => handlePrimaryClick(group)}
            className="kova-notif-item w-full text-left px-4 py-3.5 bg-transparent hover:bg-[#f5f5f5] flex items-start gap-3 transition-colors cursor-pointer"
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
                ) : isOrder ? (
                  <FigmaIcon name="shopping-bag" className="w-[17px] h-[17px]" />
                ) : isPayment ? (
                  <FigmaIcon name="zap" className="w-[17px] h-[17px]" />
                ) : isPromo || isPriceDrop ? (
                  <FigmaIcon name="tag" className="w-[17px] h-[17px]" />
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
                  className={`kova-notif-title flex items-center gap-1.5 min-w-0 text-[13.5px] leading-snug ${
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
                  className={`kova-notif-time text-[11.5px] shrink-0 whitespace-nowrap ${
                    isUnread ? 'text-[#71717A]' : 'text-[#94A3B8]'
                  }`}
                >
                  {formatRelativeTime(notif.created_at)}
                </span>
              </div>
              {notif.body && (
                <p
                  className={`kova-notif-body mt-1 text-[13px] leading-relaxed line-clamp-2 ${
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
    </div>
  );

  const signedOutEmptyState = (
    <div className="flex-1 min-h-full w-full bg-white px-6 py-10 flex flex-col items-center justify-center text-center gap-2.5">
      <span className="w-14 h-14 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
        <FigmaIcon name="bell" className="w-7 h-7" />
      </span>
      <h3 className="text-[18px] font-semibold text-black">
        Sign in to view notifications
      </h3>
      <p className="text-[13px] text-[#767676] max-w-[300px]">
        Get real-time order updates, seller replies, and support alerts.
      </p>
      <button
        type="button"
        onClick={() => {
          onClose();
          navigate('/login');
        }}
        className="mt-1 bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-full transition-colors cursor-pointer"
      >
        Sign in
      </button>
    </div>
  );

  const emptyNotificationsState = (
    <div className="flex-1 min-h-full w-full bg-white px-6 py-10 flex flex-col items-center justify-center text-center gap-2.5">
      <span className="w-14 h-14 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
        <FigmaIcon name="message-circle" className="w-6 h-6" />
      </span>
      <h3 className="text-[17px] font-semibold text-black">
        No notifications yet
      </h3>
    </div>
  );

  return (
    <RightSlideModal
      open={open}
      onClose={onClose}
      title="Notifications"
      subtitle={subtitle}
      widthClass="w-[75vw] sm:w-[420px]"
      bodyClassName="p-0 flex flex-col bg-white"
      footer={footerContent}
      ariaLabel="Notifications"
    >
      {!isSignedIn ? (
        signedOutEmptyState
      ) : grouped.length === 0 ? (
        emptyNotificationsState
      ) : (
        renderNotificationCards()
      )}
    </RightSlideModal>
  );
}
