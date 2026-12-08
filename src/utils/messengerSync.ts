import type {
  SupportTicket,
  SupportTicketMessage,
  UserNotificationItem,
} from '../types/marketplace';

export type MessengerViewMode = 'customer' | 'seller' | 'admin';

export interface MessengerSyncSignal {
  ticketIds?: number[];
  source: 'notification' | 'broadcast';
}

export interface ActiveMessengerView {
  id: string;
  mode: MessengerViewMode;
  getActiveTicketId: () => number | null;
  onSyncSignal: (detail: MessengerSyncSignal) => void;
}

const MESSAGE_ROUTE_PREFIXES = [
  '/seller/messages',
  '/admin/tickets',
  '/help/tickets',
  '/help/contact',
];

const TAB_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
const BROADCAST_CHANNEL_NAME = 'kova_messenger_sync';

const activeViews = new Map<string, ActiveMessengerView>();
const activeStateListeners = new Set<(active: boolean) => void>();

let broadcastChannel: BroadcastChannel | null = null;
let broadcastInitialized = false;

export function isMessageRoute(pathname: string): boolean {
  if (!pathname) return false;
  return MESSAGE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function notifyActiveStateListeners(): void {
  const active = activeViews.size > 0;
  activeStateListeners.forEach((listener) => {
    try {
      listener(active);
    } catch {
    }
  });
}

function ensureBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastInitialized) {
    broadcastInitialized = true;
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (event: MessageEvent) => {
        const data = event.data as
          | { type?: unknown; ticketIds?: unknown; senderTabId?: unknown }
          | null
          | undefined;
        if (!data || data.type !== 'sync' || data.senderTabId === TAB_ID) {
          return;
        }
        const ticketIds = Array.isArray(data.ticketIds)
          ? data.ticketIds.filter(
              (id): id is number => typeof id === 'number' && Number.isFinite(id),
            )
          : undefined;
        activeViews.forEach((view) => {
          try {
            view.onSyncSignal({
              ticketIds: ticketIds && ticketIds.length > 0 ? ticketIds : undefined,
              source: 'broadcast',
            });
          } catch {
          }
        });
      };
    } catch {
      broadcastChannel = null;
    }
  }
  return broadcastChannel;
}

export function registerActiveMessengerView(
  view: ActiveMessengerView,
): () => void {
  ensureBroadcastChannel();
  const prevCount = activeViews.size;
  activeViews.set(view.id, view);
  if (prevCount === 0 && activeViews.size > 0) {
    notifyActiveStateListeners();
  }
  return () => {
    const deleted = activeViews.delete(view.id);
    if (deleted && activeViews.size === 0) {
      notifyActiveStateListeners();
    }
  };
}

export function isInMessageView(pathname?: string): boolean {
  if (activeViews.size > 0) return true;
  if (typeof pathname === 'string') {
    return isMessageRoute(pathname);
  }
  if (typeof window !== 'undefined') {
    return isMessageRoute(window.location.pathname);
  }
  return false;
}

export function getOpenMessengerTicketIds(): Set<number> {
  const ids = new Set<number>();
  activeViews.forEach((view) => {
    try {
      const id = view.getActiveTicketId();
      if (typeof id === 'number' && Number.isFinite(id) && id > 0) {
        ids.add(id);
      }
    } catch {
    }
  });
  return ids;
}

export function subscribeActiveMessengerChange(
  listener: (active: boolean) => void,
): () => void {
  activeStateListeners.add(listener);
  return () => {
    activeStateListeners.delete(listener);
  };
}

export function notifyIncomingMessageNotifications(
  items: UserNotificationItem[],
): void {
  if (items.length === 0 || activeViews.size === 0) return;
  const ticketIdSet = new Set<number>();
  for (const item of items) {
    const tid = item.data?.ticket_id;
    if (typeof tid === 'number' && Number.isFinite(tid) && tid > 0) {
      ticketIdSet.add(tid);
    }
  }
  const ticketIds = ticketIdSet.size > 0 ? Array.from(ticketIdSet) : undefined;
  activeViews.forEach((view) => {
    try {
      view.onSyncSignal({ ticketIds, source: 'notification' });
    } catch {
    }
  });
}

export function broadcastMessengerSync(ticketIds?: number[]): void {
  const ch = ensureBroadcastChannel();
  if (!ch) return;
  try {
    ch.postMessage({
      type: 'sync',
      ticketIds:
        ticketIds && ticketIds.length > 0
          ? ticketIds.filter((id) => Number.isFinite(id))
          : undefined,
      senderTabId: TAB_ID,
    });
  } catch {
  }
}

function asObjectRecord(val: unknown): Record<string, unknown> | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function isSupportTicketLike(val: unknown): val is SupportTicket {
  const rec = asObjectRecord(val);
  if (!rec) return false;
  return (
    typeof rec.id === 'number' &&
    (Array.isArray(rec.messages) ||
      typeof rec.ticket_number === 'string' ||
      typeof rec.status === 'string')
  );
}

function isSupportMessageLike(val: unknown): val is SupportTicketMessage {
  const rec = asObjectRecord(val);
  if (!rec) return false;
  return (
    typeof rec.id === 'number' &&
    typeof rec.is_admin_reply === 'boolean' &&
    typeof rec.created_at === 'string' &&
    !Array.isArray(rec.messages)
  );
}

export function extractReplyPayload(raw: unknown): {
  message: SupportTicketMessage | null;
  ticket: SupportTicket | null;
} {
  const root = asObjectRecord(raw);
  if (!root) return { message: null, ticket: null };

  const container = asObjectRecord(root.data) ?? root;
  const ticket = isSupportTicketLike(container.ticket)
    ? container.ticket
    : isSupportTicketLike(container)
      ? container
      : isSupportTicketLike(root.ticket)
        ? root.ticket
        : null;
  const message = isSupportMessageLike(container.message)
    ? container.message
    : isSupportMessageLike(container)
      ? container
      : isSupportMessageLike(root.message)
        ? root.message
        : null;

  return { message, ticket };
}

function messagesMatch(
  a: SupportTicketMessage[] | undefined,
  b: SupportTicketMessage[],
): boolean {
  const listA = a ?? [];
  if (listA.length !== b.length) return false;
  for (let i = 0; i < listA.length; i++) {
    if (
      listA[i].id !== b[i].id ||
      listA[i].created_at !== b[i].created_at ||
      listA[i].message !== b[i].message
    ) {
      return false;
    }
  }
  return true;
}

export function mergeTicketState<T extends SupportTicket>(
  prev: T | null,
  incoming: T,
  confirmedTempIds?: ReadonlySet<number>,
): T {
  if (!prev || prev.id !== incoming.id) {
    return incoming;
  }

  const realById = new Map<number, SupportTicketMessage>();
  for (const msg of prev.messages ?? []) {
    if (msg.id > 0) {
      realById.set(msg.id, msg);
    }
  }
  for (const msg of incoming.messages ?? []) {
    if (msg.id > 0) {
      realById.set(msg.id, msg);
    }
  }

  const incomingHasMessage = (pending: SupportTicketMessage): boolean => {
    const incomingList = incoming.messages ?? [];
    if (incomingList.length === 0) return false;
    const pendingText = (pending.message || '').trim();
    const pendingVoiceUrl = pending.metadata?.voice?.url ?? null;
    const pendingAttachCount = pending.attachments?.length ?? 0;
    const pendingTime = new Date(pending.created_at).getTime();

    return incomingList.some((m) => {
      if (m.id <= 0 || m.is_admin_reply !== pending.is_admin_reply) {
        return false;
      }
      const mTime = new Date(m.created_at).getTime();
      if (
        Number.isFinite(pendingTime) &&
        Number.isFinite(mTime) &&
        mTime < pendingTime - 15_000
      ) {
        return false;
      }
      if (pendingVoiceUrl && m.metadata?.voice?.url === pendingVoiceUrl) {
        return true;
      }
      if (
        pendingAttachCount > 0 &&
        (m.attachments?.length ?? 0) === pendingAttachCount &&
        (m.message || '').trim() === pendingText
      ) {
        return true;
      }
      return pendingText.length > 0 && (m.message || '').trim() === pendingText;
    });
  };

  const pendingOptimistic: SupportTicketMessage[] = [];
  for (const msg of prev.messages ?? []) {
    if (msg.id < 0 && !confirmedTempIds?.has(msg.id) && !incomingHasMessage(msg)) {
      pendingOptimistic.push(msg);
    }
  }
  for (const msg of incoming.messages ?? []) {
    if (
      msg.id < 0 &&
      !confirmedTempIds?.has(msg.id) &&
      !pendingOptimistic.some((p) => p.id === msg.id)
    ) {
      pendingOptimistic.push(msg);
    }
  }

  const realSorted = Array.from(realById.values()).sort((a, b) => a.id - b.id);
  const mergedMessages = [...realSorted, ...pendingOptimistic];

  const latestFromMerged =
    mergedMessages.length > 0 ? mergedMessages[mergedMessages.length - 1] : null;
  const candidateLatest =
    latestFromMerged ?? incoming.latest_message ?? prev.latest_message ?? null;

  const prevUpdatedMs = new Date(prev.updated_at).getTime();
  const nextUpdatedMs = new Date(incoming.updated_at).getTime();
  const latestCreatedMs = candidateLatest
    ? new Date(candidateLatest.created_at).getTime()
    : 0;
  const resolvedUpdatedAt =
    Number.isFinite(latestCreatedMs) &&
    latestCreatedMs > (Number.isFinite(nextUpdatedMs) ? nextUpdatedMs : 0)
      ? candidateLatest!.created_at
      : Number.isFinite(prevUpdatedMs) &&
          Number.isFinite(nextUpdatedMs) &&
          prevUpdatedMs > nextUpdatedMs
        ? prev.updated_at
        : incoming.updated_at;

  const sameMeta =
    prev.updated_at === resolvedUpdatedAt &&
    prev.is_blocked === incoming.is_blocked &&
    prev.blocked_by_me === incoming.blocked_by_me &&
    prev.peer_is_online === incoming.peer_is_online &&
    prev.peer_last_active_at === incoming.peer_last_active_at &&
    prev.status === incoming.status &&
    prev.is_unread === incoming.is_unread &&
    (prev.latest_message?.id ?? null) === (candidateLatest?.id ?? null);

  if (sameMeta && messagesMatch(prev.messages, mergedMessages)) {
    return prev;
  }

  return {
    ...prev,
    ...incoming,
    updated_at: resolvedUpdatedAt,
    latest_message: candidateLatest,
    messages: mergedMessages,
    messages_count: Math.max(
      mergedMessages.length,
      incoming.messages_count ?? 0,
    ),
  };
}

export function mergeTicketList<T extends SupportTicket>(
  prev: T[],
  incoming: T[],
  pendingTicketIds?: ReadonlySet<number>,
): T[] {
  const openIds = getOpenMessengerTicketIds();
  const prevById = new Map<number, T>();
  for (const item of prev) {
    prevById.set(item.id, item);
  }

  return incoming.map((item) => {
    const existing = prevById.get(item.id);
    const isOpen = openIds.has(item.id);
    const hasPendingSend = pendingTicketIds?.has(item.id) ?? false;

    let merged = item;
    if (existing && hasPendingSend) {
      const existingUpdated = new Date(existing.updated_at).getTime();
      const incomingUpdated = new Date(item.updated_at).getTime();
      if (
        (existing.latest_message && existing.latest_message.id < 0) ||
        (Number.isFinite(existingUpdated) &&
          Number.isFinite(incomingUpdated) &&
          existingUpdated > incomingUpdated)
      ) {
        merged = {
          ...item,
          latest_message: existing.latest_message ?? item.latest_message,
          updated_at: existing.updated_at,
        };
      }
    }

    if (isOpen && merged.is_unread) {
      merged = { ...merged, is_unread: false };
    }

    return merged;
  });
}
