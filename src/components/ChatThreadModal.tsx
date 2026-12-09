import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChatMessageBody, PendingAttachmentsBar } from './ChatMessageContent';
import { DashboardModal } from './DashboardPrimitives';
import { FigmaIcon } from './FigmaIcon';
import { VerifiedBadge } from './VerifiedBadge';
import { useStore } from '../context/StoreContext';
import { ApiError, customerApi, isAbortError } from '../services/api';
import { formatShortDate } from '../utils/currency';
import { validateUploadFile } from '../utils/mediaUpload';
import {
  broadcastMessengerSync,
  extractReplyPayload,
  mergeTicketState,
  registerActiveMessengerView,
} from '../utils/messengerSync';
import type { SupportTicket } from '../types/marketplace';

interface ChatThreadModalProps {
  ticketId: number | null;
  onClose: () => void;
  onMessageSent?: () => void;
}

export function ChatThreadModal({
  ticketId,
  onClose,
  onMessageSent,
}: ChatThreadModalProps) {
  const { user, refreshTickets, refreshNotifications } = useStore();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const sending = false;
  const threadEndRef = useRef<HTMLDivElement>(null);
  const prevThreadMetaRef = useRef<{ id: number | null; count: number }>({
    id: null,
    count: 0,
  });
  const forceScrollBottomRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const ticketIdRef = useRef<number | null>(ticketId);
  const ticketRef = useRef<SupportTicket | null>(ticket);
  const lastActivityMsRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const silentInFlightRef = useRef(false);
  const silentQueuedRef = useRef(false);
  const reschedulePollRef = useRef<() => void>(() => {});
  const viewId = useId();

  useEffect(() => {
    ticketIdRef.current = ticketId;
  }, [ticketId]);

  useEffect(() => {
    ticketRef.current = ticket;
  }, [ticket]);

  const fetchModalThread = useCallback(async (id: number, silent = false) => {
    if (silent && silentInFlightRef.current) {
      silentQueuedRef.current = true;
      return;
    }

    const currentSilent = silent;
    for (;;) {
      if (!currentSilent) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      if (!currentSilent) {
        abortRef.current = controller;
        setLoading(true);
      } else {
        silentInFlightRef.current = true;
      }

      try {
        const data = await customerApi.getTicket(id, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || ticketIdRef.current !== id) return;
        const prev = ticketRef.current;
        const prevCount = prev?.messages?.length ?? 0;
        const merged = mergeTicketState(prev, data);
        if (merged !== prev) {
          ticketRef.current = merged;
          setTicket(merged);
          if ((merged.messages?.length ?? 0) > prevCount) {
            lastActivityMsRef.current = Date.now();
          }
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        if (!currentSilent && ticketIdRef.current === id) {
          setTicket(null);
        }
      } finally {
        if (!currentSilent) {
          if (abortRef.current === controller) abortRef.current = null;
          if (ticketIdRef.current === id) setLoading(false);
        } else {
          silentInFlightRef.current = false;
        }
      }

      if (
        currentSilent &&
        silentQueuedRef.current &&
        ticketIdRef.current === id
      ) {
        silentQueuedRef.current = false;
        continue;
      }
      break;
    }
  }, []);

  useEffect(() => {
    if (!ticketId) return;
    return registerActiveMessengerView({
      id: `ctm_${viewId}`,
      mode: 'customer',
      getActiveTicketId: () => ticketIdRef.current,
      onSyncSignal: (detail) => {
        const currentId = ticketIdRef.current;
        if (
          currentId &&
          (!detail.ticketIds || detail.ticketIds.includes(currentId))
        ) {
          lastActivityMsRef.current = Date.now();
          void fetchModalThread(currentId, true);
          reschedulePollRef.current();
        }
      },
    });
  }, [ticketId, viewId, fetchModalThread]);

  useEffect(() => {
    if (!ticketId) {
      abortRef.current?.abort();
      prevThreadMetaRef.current = { id: null, count: 0 };
      const resetTimer = window.setTimeout(() => {
        setTicket(null);
        setInlineError(null);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }

    lastActivityMsRef.current = Date.now();
    const initTimer = window.setTimeout(() => {
      setReplyText('');
      setReplyAttachments([]);
      setInlineError(null);
      if (replyTextareaRef.current) {
        replyTextareaRef.current.style.height = 'auto';
      }
      void fetchModalThread(ticketId, false);
    }, 0);

    let cancelled = false;
    let pollTimer: number | null = null;

    const getDelayMs = () => {
      const focused =
        typeof document !== 'undefined' &&
        typeof document.hasFocus === 'function'
          ? document.hasFocus()
          : true;
      const recentlyActive = Date.now() - lastActivityMsRef.current < 30_000;
      if (focused && recentlyActive) return 1500;
      if (focused) return 2500;
      return 4000;
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (document.visibilityState !== 'visible') return;
      pollTimer = window.setTimeout(() => {
        if (cancelled || document.visibilityState !== 'visible') return;
        void fetchModalThread(ticketId, true);
        scheduleNext();
      }, getDelayMs());
    };

    const triggerImmediateSync = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      lastActivityMsRef.current = Date.now();
      void fetchModalThread(ticketId, true);
      scheduleNext();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerImmediateSync();
      } else if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
    };

    reschedulePollRef.current = scheduleNext;
    scheduleNext();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', triggerImmediateSync);
    window.addEventListener('online', triggerImmediateSync);

    return () => {
      cancelled = true;
      reschedulePollRef.current = () => {};
      window.clearTimeout(initTimer);
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      abortRef.current?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', triggerImmediateSync);
      window.removeEventListener('online', triggerImmediateSync);
    };
  }, [ticketId, fetchModalThread]);

  const activeTicketId = ticket?.id ?? null;
  const activeMessageCount = ticket?.messages?.length ?? 0;

  useEffect(() => {
    if (!activeTicketId || loading) return;
    const prev = prevThreadMetaRef.current;
    const switchedChat = prev.id !== activeTicketId;
    const hasNewMessages =
      prev.id === activeTicketId && activeMessageCount > prev.count;

    prevThreadMetaRef.current = {
      id: activeTicketId,
      count: activeMessageCount,
    };

    if (switchedChat) {
      threadEndRef.current?.scrollIntoView({ behavior: 'auto' });
      return;
    }

    if (forceScrollBottomRef.current) {
      forceScrollBottomRef.current = false;
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (hasNewMessages) {
      const scroller = threadEndRef.current?.closest('.overflow-y-auto');
      if (
        !scroller ||
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140
      ) {
        threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [activeTicketId, activeMessageCount, loading]);

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 6 - replyAttachments.length;
    if (remaining <= 0) {
      setInlineError('You can attach up to 6 images per message.');
      return;
    }
    setUploadingImage(true);
    setInlineError(null);
    try {
      const validFiles: File[] = [];
      for (const file of Array.from(files)) {
        const error = validateUploadFile(file, 'image');
        if (error) {
          setInlineError(error);
          continue;
        }
        validFiles.push(file);
        if (validFiles.length >= remaining) break;
      }
      if (validFiles.length === 0) return;

      const uploadedUrls = await Promise.all(
        validFiles.map((file) => customerApi.uploadChatImage(file)),
      );
      setReplyAttachments((prev) => [...prev, ...uploadedUrls]);
    } catch (err) {
      setInlineError(
        err instanceof ApiError ? err.message : 'Unable to upload image.',
      );
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const textToSend = replyText.trim();
    const attachmentsToSend = [...replyAttachments];
    if (!ticket || (!textToSend && attachmentsToSend.length === 0)) return;

    const targetTicketId = ticket.id;
    const isStaffReply = Boolean(
      user && ticket.user_id && ticket.user_id !== user.id,
    );
    const tempMsgId = -(Date.now() * 1000 + Math.floor(Math.random() * 1000));
    const optimisticMsg = {
      id: tempMsgId,
      message: textToSend,
      attachments: attachmentsToSend.length > 0 ? attachmentsToSend : null,
      metadata: null,
      is_admin_reply: isStaffReply,
      created_at: new Date().toISOString(),
      user: user
        ? { id: user.id, name: user.name, avatar: user.avatar }
        : undefined,
    };

    setInlineError(null);
    lastActivityMsRef.current = Date.now();
    forceScrollBottomRef.current = true;
    setReplyText('');
    setReplyAttachments([]);
    if (replyTextareaRef.current) {
      replyTextareaRef.current.style.height = 'auto';
    }

    setTicket((prev) => {
      if (!prev || prev.id !== targetTicketId) return prev;
      const next: SupportTicket = {
        ...prev,
        messages: [...(prev.messages || []), optimisticMsg],
        latest_message: optimisticMsg,
        updated_at: optimisticMsg.created_at,
      };
      ticketRef.current = next;
      return next;
    });

    try {
      const rawRes = await customerApi.replyTicket(
        targetTicketId,
        textToSend,
        attachmentsToSend,
      );
      const parsed = extractReplyPayload(rawRes.data ?? rawRes);
      const confirmedSet = new Set([tempMsgId]);

      if (parsed.ticket) {
        const merged = mergeTicketState(
          ticketRef.current,
          parsed.ticket,
          confirmedSet,
        );
        if (ticketIdRef.current === targetTicketId) {
          ticketRef.current = merged;
          setTicket(merged);
        }
      } else if (parsed.message) {
        const confirmedMsg = parsed.message;
        setTicket((prev) => {
          if (!prev || prev.id !== targetTicketId) return prev;
          const prevMsgs = prev.messages || [];
          const hasTemp = prevMsgs.some((m) => m.id === tempMsgId);
          const withoutDup = prevMsgs.filter((m) => m.id !== confirmedMsg.id);
          const nextMsgs = hasTemp
            ? withoutDup.map((m) => (m.id === tempMsgId ? confirmedMsg : m))
            : [...withoutDup, confirmedMsg];
          const next: SupportTicket = {
            ...prev,
            messages: nextMsgs,
            latest_message: confirmedMsg,
            updated_at: confirmedMsg.created_at,
          };
          ticketRef.current = next;
          return next;
        });
      } else {
        const fresh = await customerApi.getTicket(targetTicketId);
        const merged = mergeTicketState(ticketRef.current, fresh, confirmedSet);
        if (ticketIdRef.current === targetTicketId) {
          ticketRef.current = merged;
          setTicket(merged);
        }
      }

      broadcastMessengerSync([targetTicketId]);
      reschedulePollRef.current();
      void refreshTickets();
      void refreshNotifications(false);
      onMessageSent?.();
    } catch (err) {
      setTicket((prev) => {
        if (!prev || prev.id !== targetTicketId) return prev;
        const remaining = (prev.messages || []).filter(
          (m) => m.id !== tempMsgId,
        );
        const next: SupportTicket = {
          ...prev,
          messages: remaining,
        };
        ticketRef.current = next;
        return next;
      });
      if (textToSend) setReplyText(textToSend);
      if (attachmentsToSend.length > 0) setReplyAttachments(attachmentsToSend);
      setInlineError(
        err instanceof ApiError ? err.message : 'Unable to send reply.',
      );
    }
  };

  const viewingAsStaff = Boolean(
    ticket && user && ticket.user_id && ticket.user_id !== user.id,
  );
  const headerName = ticket
    ? viewingAsStaff
      ? ticket.user?.name || 'Customer'
      : ticket.store?.name || 'Kova Support'
    : 'Conversation';
  const headerAvatar = ticket
    ? viewingAsStaff
      ? ticket.user?.avatar || null
      : ticket.store?.logo || null
    : null;
  const headerVerified = Boolean(
    ticket && !viewingAsStaff && ticket.store?.is_verified,
  );
  const headerSubtitle = ticket
    ? `${formatShortDate(ticket.created_at)}${
        ticket.order ? ` · Order #${ticket.order.order_number}` : ''
      }`
    : undefined;

  return (
    <DashboardModal
      open={Boolean(ticketId)}
      onClose={onClose}
      title={headerName}
      subtitle={headerSubtitle}
      widthClass="max-w-[680px]"
      footer={
        ticket &&
        (ticket.is_blocked ? (
          <div className="w-full flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2 text-[13px] text-[#767676]">
              <FigmaIcon
                name="slash"
                className="w-4 h-4 text-[#d93025] shrink-0"
              />
              <span>
                {ticket.blocked_by_me
                  ? 'You blocked this conversation.'
                  : 'This conversation is blocked.'}
              </span>
            </div>
            {ticket.blocked_by_me && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    setInlineError(null);
                    await customerApi.bulkTicketAction('unblock', [ticket.id]);
                    const fresh = await customerApi.getTicket(ticket.id);
                    const merged = mergeTicketState(ticketRef.current, fresh);
                    ticketRef.current = merged;
                    setTicket(merged);
                    broadcastMessengerSync([ticket.id]);
                    onMessageSent?.();
                  } catch (err) {
                    setInlineError(
                      err instanceof ApiError
                        ? err.message
                        : 'Unable to unblock conversation.',
                    );
                  }
                }}
                className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 py-1.5 rounded-full transition-colors"
              >
                Unblock
              </button>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleSendReply}
            className="w-full flex flex-col gap-2"
          >
            {inlineError && (
              <div
                role="alert"
                className="bg-[#fff4ed] border border-[#ff6e20]/30 text-[#b44406] rounded-[12px] px-3 py-2 text-[12px] font-medium flex items-center justify-between gap-2"
              >
                <span className="min-w-0 break-words">{inlineError}</span>
                <button
                  type="button"
                  onClick={() => setInlineError(null)}
                  aria-label="Dismiss alert"
                  className="w-5 h-5 rounded-full hover:bg-[#ff6e20]/15 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <FigmaIcon name="x" className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <PendingAttachmentsBar
              attachments={replyAttachments}
              onRemove={(idx) =>
                setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))
              }
            />

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handleImageUpload(e.target.files)}
              />
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                title="Send photo"
                aria-label="Send photo"
                className="w-10 h-10 rounded-full bg-white hover:bg-[#ffefe6] hover:text-[#ff6e20] border border-[#ececec] text-[#555555] flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
              >
                <FigmaIcon name="image-plus" className="w-4 h-4" />
              </button>
              <textarea
                ref={replyTextareaRef}
                rows={1}
                value={replyText}
                onChange={(e) => {
                  lastActivityMsRef.current = Date.now();
                  setReplyText(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 132)}px`;
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={uploadingImage ? 'Uploading photo...' : 'Message'}
                className="flex-1 bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-[20px] px-4 py-2.5 text-[13.5px] leading-[1.45] text-black outline-none min-w-0 resize-none max-h-[132px] overflow-y-auto no-scrollbar"
              />
              <button
                type="submit"
                disabled={
                  sending ||
                  uploadingImage ||
                  (!replyText.trim() && replyAttachments.length === 0)
                }
                className="inline-flex items-center gap-1.5 bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[13px] font-semibold px-5 py-2.5 rounded-full transition-colors shrink-0"
              >
                <FigmaIcon name="send" className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </div>
          </form>
        ))
      }
    >
      {loading ? (
        <div className="py-12 text-center text-[13.5px] text-[#767676]">
          Loading conversation...
        </div>
      ) : !ticket ? (
        <div className="py-12 text-center text-[14px] text-[#767676]">
          Conversation not found.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 flex flex-wrap items-center justify-between gap-3 rounded-[14px]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-full border border-[#ececec] bg-[#ffefe6] text-[#ff6e20] overflow-hidden shrink-0 flex items-center justify-center text-[13px] font-bold">
                {headerAvatar ? (
                  <img
                    src={headerAvatar}
                    alt={headerName}
                    className="w-full h-full object-cover"
                  />
                ) : viewingAsStaff ? (
                  headerName.charAt(0).toUpperCase()
                ) : ticket.store ? (
                  <FigmaIcon name="home" className="w-4 h-4" />
                ) : (
                  <FigmaIcon name="message-circle" className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {!viewingAsStaff && ticket.store ? (
                    <Link
                      to={`/store/${ticket.store.slug}`}
                      onClick={onClose}
                      className="text-[14px] font-semibold text-black hover:text-[#ff6e20] truncate"
                    >
                      {headerName}
                    </Link>
                  ) : (
                    <p className="text-[14px] font-semibold text-black truncate">
                      {headerName}
                    </p>
                  )}
                  {headerVerified && <VerifiedBadge size="xs" />}
                </div>
                <p className="text-[12px] text-[#767676] truncate">
                  {viewingAsStaff
                    ? ticket.user?.email || formatShortDate(ticket.created_at)
                    : ticket.store
                      ? 'Store support'
                      : 'Kova customer support'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {ticket.order && (
                <Link
                  to={`/account/orders?order=${encodeURIComponent(ticket.order.order_number)}`}
                  onClick={onClose}
                  className="text-[11.5px] font-semibold bg-white border border-[#ececec] hover:border-[#ff6e20] text-black px-2.5 py-1 rounded-full transition-colors"
                >
                  Order #{ticket.order.order_number}
                </Link>
              )}
              <span className="bg-white border border-[#ececec] text-black text-[12px] font-semibold px-3 py-1 rounded-full capitalize">
                Status: {ticket.status.replace('_', ' ')}
              </span>
            </div>
          </div>

          <div className="bg-[#fafafa] border border-[#ececec] p-2.5 flex flex-col min-h-[240px] rounded-[14px]">
            {(() => {
              const hasInitial =
                Boolean(ticket.message?.trim()) ||
                Boolean(ticket.attachments && ticket.attachments.length > 0);
              const isOwnInitial = !viewingAsStaff;
              const customerName = ticket.user?.name || 'Customer';
              const replies = ticket.messages || [];

              const toMinuteKey = (iso: string) => {
                const d = new Date(iso);
                if (Number.isNaN(d.getTime())) return iso;
                return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}-${d.getMinutes()}`;
              };

              const initialMinuteKey = toMinuteKey(ticket.created_at);
              const firstReply = replies[0];
              const firstReplyIsOwn = firstReply
                ? viewingAsStaff
                  ? firstReply.is_admin_reply
                  : !firstReply.is_admin_reply
                : false;
              const initialSameAsNext = Boolean(
                hasInitial &&
                firstReply &&
                firstReplyIsOwn === isOwnInitial &&
                initialMinuteKey !== '' &&
                initialMinuteKey === toMinuteKey(firstReply.created_at),
              );

              return (
                <>
                  {hasInitial && (
                    <div
                      className={`max-w-[82%] flex flex-col ${
                        isOwnInitial
                          ? 'self-end items-end'
                          : 'self-start items-start'
                      }`}
                    >
                      <ChatMessageBody
                        message={ticket.message}
                        attachments={ticket.attachments}
                        isOwn={isOwnInitial}
                        isFirstInGroup
                        isLastInGroup={!initialSameAsNext}
                      />
                      {!initialSameAsNext && (
                        <span className="text-[11px] text-[#8a8a8a] mt-1 px-1">
                          {isOwnInitial ? 'You' : customerName} ·{' '}
                          {formatShortDate(ticket.created_at)}
                        </span>
                      )}
                    </div>
                  )}

                  {replies.map((msg, idx) => {
                    const isOwn = viewingAsStaff
                      ? msg.is_admin_reply
                      : !msg.is_admin_reply;
                    const msgMinuteKey = toMinuteKey(msg.created_at);
                    const prevMsg = idx > 0 ? replies[idx - 1] : null;
                    const nextMsg =
                      idx < replies.length - 1 ? replies[idx + 1] : null;

                    const sameGroupAsPrev = prevMsg
                      ? (viewingAsStaff
                          ? prevMsg.is_admin_reply
                          : !prevMsg.is_admin_reply) === isOwn &&
                        msgMinuteKey !== '' &&
                        msgMinuteKey === toMinuteKey(prevMsg.created_at)
                      : idx === 0 && initialSameAsNext;

                    const sameGroupAsNext = nextMsg
                      ? (viewingAsStaff
                          ? nextMsg.is_admin_reply
                          : !nextMsg.is_admin_reply) === isOwn &&
                        msgMinuteKey !== '' &&
                        msgMinuteKey === toMinuteKey(nextMsg.created_at)
                      : false;

                    const senderName = isOwn
                      ? 'You'
                      : msg.is_admin_reply
                        ? ticket.store?.name || 'Kova Support'
                        : msg.user?.name || ticket.user?.name || 'Customer';
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[82%] flex flex-col ${
                          isOwn
                            ? 'self-end items-end'
                            : 'self-start items-start'
                        } ${
                          idx === 0 && !hasInitial
                            ? ''
                            : sameGroupAsPrev
                              ? 'mt-[2px]'
                              : 'mt-3'
                        }`}
                      >
                        <ChatMessageBody
                          message={msg.message}
                          attachments={msg.attachments}
                          metadata={msg.metadata}
                          isOwn={isOwn}
                          viewerMode={viewingAsStaff ? 'seller' : 'customer'}
                          onCardNavigate={onClose}
                          isFirstInGroup={!sameGroupAsPrev}
                          isLastInGroup={!sameGroupAsNext}
                        />
                        {!sameGroupAsNext && (
                          <span className="text-[11px] text-[#8a8a8a] mt-1 px-1">
                            {senderName} · {formatShortDate(msg.created_at)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </>
              );
            })()}
            <div ref={threadEndRef} />
          </div>
        </div>
      )}
    </DashboardModal>
  );
}
