import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { FigmaIcon } from './FigmaIcon';
import {
  useLastNonNull,
  usePresenceTransition,
} from './TransitionPrimitives';
import { ApiError, checkoutApi } from '../services/api';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import type { ChildOrderRecord } from '../types/marketplace';
import khqrLogoSvg from '../assets/KHQR - asset/KHQR Logo.svg';
import khqrLogoRedSvg from '../assets/KHQR - asset/KHQR Logo red.svg';

interface PaidReceiptDetails {
  amount: number;
  currency: 'USD' | 'KHR';
  verifiedAt: string;
  hash: string | null;
  billNumber: string;
  transactionReference: string | null;
  fromAccountId: string | null;
  toAccountId: string | null;
  merchantName: string;
  payerName: string | null;
  orderNumber: string | null;
  parentOrderNumber: string | null;
}

const BAKONG_BANK_NAMES: Record<string, string> = {
  aclb: 'ACLEDA',
  abaa: 'ABA Bank',
  bkrt: 'Bakong',
  wing: 'Wing Bank',
  cadi: 'Canadia Bank',
  ftbb: 'FTB Bank',
  sath: 'Sathapana Bank',
  vatt: 'Vattanac Bank',
  pras: 'KB PRASAC',
  amkt: 'AMK',
  chip: 'Chip Mong Bank',
  ppcb: 'PPCBank',
  jtrb: 'J Trust Royal',
  prin: 'Prince Bank',
  cpbp: 'Cambodia Post Bank',
  phib: 'Phillip Bank',
  mayb: 'Maybank',
  hlbb: 'Hong Leong Bank',
  mbcb: 'MB Bank',
  shbk: 'Shinhan Bank',
  woor: 'Woori Bank',
  lolc: 'LOLC',
  trmc: 'TrueMoney',
  lyhr: 'Ly Hour PayPro',
};

function parseBakongAccountDisplay(accountId?: string | null): {
  handle: string | null;
  bank: string | null;
} {
  if (!accountId || !accountId.trim()) return { handle: null, bank: null };
  const trimmed = accountId.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex === -1) {
    return { handle: trimmed, bank: null };
  }
  const suffix = trimmed.slice(atIndex + 1).toLowerCase();
  const bank = BAKONG_BANK_NAMES[suffix] ?? suffix.toUpperCase();
  return {
    handle: trimmed,
    bank,
  };
}

function formatBakongReceiptDateTime(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const day = String(safe.getDate()).padStart(2, '0');
  const month = safe.toLocaleString('en-US', { month: 'short' });
  const year = safe.getFullYear();
  const hours = String(safe.getHours()).padStart(2, '0');
  const mins = String(safe.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year} - ${hours}:${mins}`;
}

function formatReceiptAmount(amount: number, currency: 'USD' | 'KHR'): string {
  if (currency === 'KHR') {
    return Math.round(amount).toLocaleString('en-US');
  }
  const fixed = amount.toFixed(2);
  return Number(fixed).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

async function renderKhqrCardPngBlob(params: {
  qrSize: number;
  qrData: Uint8Array;
  merchantName: string;
  formattedAmount: string;
  currency: 'USD' | 'KHR';
  currencySymbol: string;
}): Promise<Blob> {
  const {
    qrSize,
    qrData,
    merchantName,
    formattedAmount,
    currency,
    currencySymbol,
  } = params;

  const pad = 48;
  const cardW = 870;
  const cardH = 1262;
  const cardRadius = 72;
  const canvasW = cardW + pad * 2;
  const canvasH = cardH + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.10)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, cardRadius);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, cardRadius);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pad, pad, cardW, cardH);

  const headerH = Math.round(cardH * 0.12);
  ctx.fillStyle = '#E1232E';
  ctx.fillRect(pad, pad, cardW, headerH);

  const overhang = 72;
  ctx.beginPath();
  ctx.moveTo(pad + cardW - overhang, pad + headerH);
  ctx.lineTo(pad + cardW, pad + headerH);
  ctx.lineTo(pad + cardW, pad + headerH + overhang);
  ctx.closePath();
  ctx.fillStyle = '#E1232E';
  ctx.fill();

  try {
    const logoImg = await loadImage(khqrLogoSvg);
    const logoTargetH = headerH * 0.34;
    const aspect =
      logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0
        ? logoImg.naturalWidth / logoImg.naturalHeight
        : 3.2;
    const logoTargetW = logoTargetH * aspect;
    ctx.drawImage(
      logoImg,
      pad + (cardW - logoTargetW) / 2,
      pad + (headerH - logoTargetH) / 2,
      logoTargetW,
      logoTargetH,
    );
  } catch {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 54px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KHQR', pad + cardW / 2, pad + headerH / 2);
  }

  const marginX = Math.round(cardW * 0.145);
  const qrPadY = Math.round(cardW * 0.116);
  const qrBoxSize = cardW - marginX * 2;
  const qrSectionHeight = qrBoxSize + qrPadY * 2;
  const dividerY = pad + cardH - qrSectionHeight;

  const infoTop = pad + headerH;
  const infoCenterY = infoTop + (dividerY - infoTop) / 2;
  const infoMaxW = cardW - marginX * 2;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#111111';
  ctx.font = '500 39px Inter, system-ui, -apple-system, sans-serif';
  const safeMerchantName = fitTextWithEllipsis(ctx, merchantName, infoMaxW);
  ctx.fillText(safeMerchantName, pad + marginX, infoCenterY - 14);

  ctx.fillStyle = '#000000';
  ctx.font = '700 78px Inter, system-ui, -apple-system, sans-serif';
  const amountWidth = ctx.measureText(formattedAmount).width;
  ctx.fillText(formattedAmount, pad + marginX, infoCenterY + 72);

  ctx.fillStyle = '#111111';
  ctx.font = '400 39px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(currency, pad + marginX + amountWidth + 18, infoCenterY + 72);

  ctx.save();
  ctx.beginPath();
  ctx.setLineDash([18, 18]);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 3.5;
  ctx.moveTo(pad, dividerY);
  ctx.lineTo(pad + cardW, dividerY);
  ctx.stroke();
  ctx.restore();

  const qrOriginX = pad + marginX;
  const qrOriginY = dividerY + qrPadY;
  const cell = qrBoxSize / qrSize;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrOriginX, qrOriginY, qrBoxSize, qrBoxSize);

  ctx.fillStyle = '#000000';
  for (let y = 0; y < qrSize; y += 1) {
    const y0 = Math.floor(qrOriginY + y * cell);
    const y1 = Math.ceil(qrOriginY + (y + 1) * cell);
    for (let x = 0; x < qrSize; x += 1) {
      if (qrData[y * qrSize + x]) {
        const x0 = Math.floor(qrOriginX + x * cell);
        const x1 = Math.ceil(qrOriginX + (x + 1) * cell);
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  const centerX = qrOriginX + qrBoxSize / 2;
  const centerY = qrOriginY + qrBoxSize / 2;
  const outerRadius = 57;
  const innerRadius = 48;

  ctx.beginPath();
  ctx.arc(centerX, centerY, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX, centerY, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(currencySymbol, centerX, centerY + 2);

  ctx.restore();

  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, cardRadius);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to export KHQR image.'));
      }
    }, 'image/png');
  });
}

interface KhqrModalProps {
  open: boolean;
  storeOrders: ChildOrderRecord[];
  onClose: () => void;
  onCancel?: () => Promise<void> | void;
  onTimeout?: (orderNumber?: string) => void;
  onRetry?: (orderNumber?: string) => Promise<void> | void;
  onAllPaid: (orderNumber?: string) => void;
  allowBackdropClose?: boolean;
}

export function KhqrModal({
  open,
  storeOrders,
  onClose,
  onCancel,
  onTimeout,
  onRetry,
  onAllPaid,
  allowBackdropClose = true,
}: KhqrModalProps) {
  const payableOrders = useMemo(
    () =>
      storeOrders.filter(
        (o) =>
          Boolean(o.khqr?.khqr_payload) &&
          o.payment_status !== 'paid' &&
          o.khqr?.payment_status !== 'successful',
      ),
    [storeOrders],
  );
  const isVisible = open && payableOrders.length > 0;
  const activeOrders = useLastNonNull(isVisible ? payableOrders : null);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(
    isVisible,
    180,
  );
  useBodyScrollLock(isVisible);
  if (!shouldRender || !activeOrders || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <KhqrModalContent
      key={activeOrders
        .map((o) => `${o.khqr?.bill_number ?? ''}-${o.khqr?.expires_at ?? ''}`)
        .join('|')}
      payableOrders={activeOrders}
      isOpen={isOpen}
      isClosing={isClosing}
      onClose={onClose}
      onCancel={onCancel}
      onTimeout={onTimeout}
      onRetry={onRetry}
      onAllPaid={onAllPaid}
      allowBackdropClose={allowBackdropClose}
    />,
    document.body,
  );
}

function KhqrModalContent({
  payableOrders,
  isOpen,
  isClosing,
  onClose,
  onCancel,
  onTimeout,
  onRetry,
  onAllPaid,
  allowBackdropClose,
}: {
  payableOrders: ChildOrderRecord[];
  isOpen: boolean;
  isClosing: boolean;
  onClose: () => void;
  onCancel?: () => Promise<void> | void;
  onTimeout?: (orderNumber?: string) => void;
  onRetry?: (orderNumber?: string) => Promise<void> | void;
  onAllPaid: (orderNumber?: string) => void;
  allowBackdropClose: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paidMap, setPaidMap] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [statusTone, setStatusTone] = useState<
    'pending' | 'paid' | 'timeout' | 'error'
  >('pending');
  const [allCompleted, setAllCompleted] = useState(false);
  const [paidReceipt, setPaidReceipt] = useState<PaidReceiptDetails | null>(
    null,
  );
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingKhqr, setDownloadingKhqr] = useState(false);
  const [downloadedBillNumber, setDownloadedBillNumber] = useState<
    string | null
  >(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  const [timeoutOrderSaved, setTimeoutOrderSaved] = useState(true);
  const [serverExpiresMap, setServerExpiresMap] = useState<
    Record<string, number>
  >({});
  const [nowTs, setNowTs] = useState(() => Date.now());

  const inFlightRef = useRef(false);
  const completedRef = useRef(false);
  const timeoutHandledRef = useRef(false);
  const finalCheckRetriesRef = useRef(0);
  const finalRetryTimerRef = useRef<number | null>(null);
  const timedOutOrderRef = useRef<string | undefined>(undefined);
  const confirmedOrderRef = useRef<string | undefined>(undefined);
  const downloadFeedbackTimerRef = useRef<number | null>(null);
  const activeBillRef = useRef<string>('');
  const mountedRef = useRef(true);
  const checkStatusRef = useRef<
    ((isFinalTimeoutCheck?: boolean) => Promise<void>) | null
  >(null);

  const currentOrder = payableOrders[activeIndex] || payableOrders[0];
  const khqr = currentOrder.khqr!;
  const isCurrentOrderPaid =
    Boolean(paidMap[khqr.bill_number]) ||
    currentOrder.payment_status === 'paid' ||
    khqr.payment_status === 'successful';
  const currency =
    (khqr.currency || 'USD').toUpperCase() === 'KHR' ? 'KHR' : 'USD';
  const currencySymbol = currency === 'KHR' ? '៛' : '$';
  const merchantName = (currentOrder.store?.name || 'Kova Merchant').trim();

  const formattedAmount = useMemo(() => {
    const numeric = Number(khqr.amount || 0);
    if (currency === 'KHR') {
      return Math.round(numeric).toLocaleString('en-US');
    }
    return numeric.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }, [khqr.amount, currency]);

  const rawExpiresMs = khqr.expires_at ? new Date(khqr.expires_at).getTime() : 0;
  const expiresMs = serverExpiresMap[khqr.bill_number] ?? rawExpiresMs;
  const secondsLeft =
    expiresMs > 0 ? Math.max(0, Math.floor((expiresMs - nowTs) / 1000)) : 0;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  useEffect(() => {
    activeBillRef.current = khqr.bill_number;
  }, [khqr.bill_number]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const handleCancelClick = useCallback(async () => {
    if (cancelling || statusTone === 'paid') return;
    if (onCancel) {
      setCancelling(true);
      try {
        await onCancel();
      } finally {
        setCancelling(false);
      }
    } else {
      onClose();
    }
  }, [cancelling, statusTone, onCancel, onClose]);

  const handleContinueAfterPaid = useCallback(() => {
    const nextUnpaidIndex = payableOrders.findIndex(
      (o) => !paidMap[o.khqr!.bill_number],
    );
    if (allCompleted || nextUnpaidIndex === -1) {
      onAllPaid(confirmedOrderRef.current);
      return;
    }
    setStatusTone('pending');
    setStatusMessage('');
    setPaidReceipt(null);
    setCopiedOrderId(false);
    setActiveIndex(nextUnpaidIndex);
  }, [allCompleted, payableOrders, paidMap, onAllPaid]);

  const handleContinueAfterPaidRef = useRef(handleContinueAfterPaid);
  useEffect(() => {
    handleContinueAfterPaidRef.current = handleContinueAfterPaid;
  }, [handleContinueAfterPaid]);

  useEffect(() => {
    if (statusTone !== 'paid') return;
    const timer = window.setTimeout(() => {
      handleContinueAfterPaidRef.current();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [statusTone]);

  useEffect(() => {
    if (isClosing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || cancelling) return;
      if (statusTone === 'paid') {
        handleContinueAfterPaid();
      } else if (allowBackdropClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isClosing,
    onClose,
    allowBackdropClose,
    statusTone,
    cancelling,
    handleContinueAfterPaid,
  ]);

  const triggerTimeoutState = useCallback(
    (
      timedOutOrderNumber?: string,
      options?: { orderSaved?: boolean; message?: string },
    ) => {
      if (timeoutHandledRef.current || completedRef.current) return;
      timeoutHandledRef.current = true;
      timedOutOrderRef.current = timedOutOrderNumber;
      const orderSaved = options?.orderSaved ?? true;
      setTimeoutOrderSaved(orderSaved);
      setStatusTone('timeout');
      setStatusMessage(
        options?.message ||
          (orderSaved
            ? 'Payment timed out. Your order has been saved as Awaiting Payment.'
            : 'Payment timed out and your order could not be saved because some items are no longer available. Please return to checkout.'),
      );
    },
    [],
  );

  const handleRetryPayment = useCallback(async () => {
    if (!onRetry || retrying) return;
    setRetrying(true);
    setRetryError('');
    try {
      await onRetry(timedOutOrderRef.current);
    } catch (err) {
      if (mountedRef.current) {
        setRetryError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to generate a new KHQR right now. Please try again.',
        );
      }
    } finally {
      if (mountedRef.current) {
        setRetrying(false);
      }
    }
  }, [onRetry, retrying]);

  const checkStatus = useCallback(
    async (isFinalTimeoutCheck = false) => {
      const targetBill = khqr.bill_number;
      const targetAmount = khqr.amount;
      const targetCurrency = khqr.currency;
      const targetOrderNumber = currentOrder.order_number || null;
      const targetMerchantName = merchantName;

      if (
        !targetBill ||
        paidMap[targetBill] ||
        inFlightRef.current ||
        completedRef.current ||
        cancelling ||
        timeoutHandledRef.current
      ) {
        return;
      }

      inFlightRef.current = true;
      try {
        const res = await checkoutApi.checkBakongStatus(targetBill);
        if (!mountedRef.current) return;
        if (res.data.payment_status === 'successful') {
          const confirmedOrderNumber =
            res.data.parent_order_number || res.data.order_number;
          confirmedOrderRef.current = confirmedOrderNumber;
          const nextPaid = { ...paidMap, [targetBill]: true };
          setPaidMap((prev) => ({ ...prev, [targetBill]: true }));

          const allDone = payableOrders.every(
            (o) => nextPaid[o.khqr!.bill_number],
          );
          if (allDone) {
            completedRef.current = true;
            setAllCompleted(true);
          }

          if (activeBillRef.current === targetBill || allDone) {
            setCopiedOrderId(false);
            setPaidReceipt({
              amount: Number(res.data.amount ?? targetAmount ?? 0),
              currency:
                (res.data.currency || targetCurrency || 'USD').toUpperCase() ===
                'KHR'
                  ? 'KHR'
                  : 'USD',
              verifiedAt: res.data.verified_at || new Date().toISOString(),
              hash: res.data.hash ?? null,
              billNumber: res.data.bill_number || targetBill,
              transactionReference: res.data.transaction_reference ?? null,
              fromAccountId: res.data.from_account_id ?? null,
              toAccountId: res.data.to_account_id ?? null,
              merchantName: (res.data.merchant_name || targetMerchantName).trim(),
              payerName: res.data.payer_name ?? null,
              orderNumber: res.data.order_number || targetOrderNumber,
              parentOrderNumber: res.data.parent_order_number ?? null,
            });
            setStatusTone('paid');
            setStatusMessage('Payment confirmed!');
          }
          return;
        }

        if (
          res.data.payment_status === 'pending' &&
          typeof res.data.seconds_remaining === 'number'
        ) {
          const remaining = Math.max(0, Math.floor(res.data.seconds_remaining));
          if (remaining > 0) {
            finalCheckRetriesRef.current = 0;
            const syncedExpiry = Date.now() + remaining * 1000;
            setServerExpiresMap((prev) => ({
              ...prev,
              [targetBill]: syncedExpiry,
            }));
            setNowTs(Date.now());
            return;
          }

          // Server is at the exact 0s boundary; re-poll shortly so backend returns authoritative 410 + order_number.
          if (isFinalTimeoutCheck && activeBillRef.current === targetBill) {
            if (finalCheckRetriesRef.current < 2) {
              finalCheckRetriesRef.current += 1;
              if (finalRetryTimerRef.current !== null) {
                window.clearTimeout(finalRetryTimerRef.current);
              }
              finalRetryTimerRef.current = window.setTimeout(() => {
                finalRetryTimerRef.current = null;
                if (mountedRef.current) {
                  void checkStatusRef.current?.(true);
                }
              }, 1200);
              return;
            }
            triggerTimeoutState();
          }
          return;
        }

        if (isFinalTimeoutCheck && activeBillRef.current === targetBill) {
          triggerTimeoutState();
        }
      } catch (err) {
        if (!mountedRef.current) return;
        if (err instanceof ApiError && err.status === 410) {
          const errPayload = err.errors as
            | Record<string, unknown>
            | undefined;
          const timedOutOrderNumber =
            typeof errPayload?.parent_order_number === 'string'
              ? errPayload.parent_order_number
              : typeof errPayload?.order_number === 'string'
                ? errPayload.order_number
                : undefined;
          const orderSaved = errPayload?.order_saved !== false;
          if (activeBillRef.current === targetBill) {
            triggerTimeoutState(timedOutOrderNumber, {
              orderSaved,
              message: err.message || undefined,
            });
          }
        } else if (isFinalTimeoutCheck && activeBillRef.current === targetBill) {
          if (finalCheckRetriesRef.current < 2) {
            finalCheckRetriesRef.current += 1;
            if (finalRetryTimerRef.current !== null) {
              window.clearTimeout(finalRetryTimerRef.current);
            }
            finalRetryTimerRef.current = window.setTimeout(() => {
              finalRetryTimerRef.current = null;
              if (mountedRef.current) {
                void checkStatusRef.current?.(true);
              }
            }, 1500);
          } else {
            triggerTimeoutState();
          }
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      khqr.bill_number,
      khqr.amount,
      khqr.currency,
      currentOrder.order_number,
      merchantName,
      paidMap,
      payableOrders,
      cancelling,
      triggerTimeoutState,
    ],
  );

  useEffect(() => {
    checkStatusRef.current = checkStatus;
  }, [checkStatus]);

  useEffect(() => {
    if (
      expiresMs > 0 &&
      secondsLeft === 0 &&
      statusTone === 'pending' &&
      !timeoutHandledRef.current &&
      !completedRef.current
    ) {
      void checkStatus(true);
    }
  }, [expiresMs, secondsLeft, statusTone, checkStatus]);

  useEffect(() => {
    if (statusTone !== 'pending') return;
    let stopped = false;

    const triggerCheck = () => {
      if (stopped || document.hidden) return;
      void checkStatusRef.current?.(false);
    };

    const initialTimer = window.setTimeout(triggerCheck, 4000);
    const poll = window.setInterval(triggerCheck, 4000);
    const onFocus = () => {
      if (!stopped) void checkStatusRef.current?.(false);
    };
    const onVisibility = () => {
      if (!stopped && !document.hidden) void checkStatusRef.current?.(false);
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [statusTone]);

  const qrMatrix = useMemo(() => {
    if (
      isCurrentOrderPaid ||
      statusTone === 'paid' ||
      statusTone === 'timeout' ||
      !khqr.khqr_payload ||
      !khqr.khqr_payload.trim()
    ) {
      return null;
    }
    try {
      const qr = QRCode.create(khqr.khqr_payload, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const data = qr.modules.data;
      const segments: string[] = [];
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (data[y * size + x]) {
            segments.push(`M${x} ${y}h1v1H${x}z`);
          }
        }
      }
      return { size, data, pathData: segments.join('') };
    } catch {
      return null;
    }
  }, [khqr.khqr_payload, isCurrentOrderPaid, statusTone]);

  const downloadedKhqr = downloadedBillNumber === khqr.bill_number;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (downloadFeedbackTimerRef.current !== null) {
        window.clearTimeout(downloadFeedbackTimerRef.current);
        downloadFeedbackTimerRef.current = null;
      }
      if (finalRetryTimerRef.current !== null) {
        window.clearTimeout(finalRetryTimerRef.current);
        finalRetryTimerRef.current = null;
      }
    };
  }, []);

  const handleDownloadKhqr = useCallback(async () => {
    if (
      downloadingKhqr ||
      cancelling ||
      isCurrentOrderPaid ||
      statusTone === 'paid' ||
      !qrMatrix
    ) {
      return;
    }
    setDownloadingKhqr(true);
    try {
      const blob = await renderKhqrCardPngBlob({
        qrSize: qrMatrix.size,
        qrData: qrMatrix.data,
        merchantName,
        formattedAmount,
        currency,
        currencySymbol,
      });

      const safeMerchant = merchantName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24);
      const fileRef = (khqr.bill_number || currentOrder.order_number || 'payment')
        .replace(/[^a-zA-Z0-9_-]+/g, '');
      const filename = `Kova-KHQR-${safeMerchant || 'merchant'}-${fileRef}.png`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);

      setDownloadedBillNumber(khqr.bill_number);
      if (downloadFeedbackTimerRef.current !== null) {
        window.clearTimeout(downloadFeedbackTimerRef.current);
      }
      downloadFeedbackTimerRef.current = window.setTimeout(() => {
        setDownloadedBillNumber(null);
        downloadFeedbackTimerRef.current = null;
      }, 2200);
    } catch {
      setStatusTone('error');
      setStatusMessage('Unable to download KHQR image right now.');
    } finally {
      setDownloadingKhqr(false);
    }
  }, [
    downloadingKhqr,
    cancelling,
    isCurrentOrderPaid,
    statusTone,
    qrMatrix,
    merchantName,
    formattedAmount,
    currency,
    currencySymbol,
    khqr.bill_number,
    currentOrder.order_number,
  ]);

  const isPaidState = statusTone === 'paid';
  const isTimeoutState = statusTone === 'timeout';

  const handleCopyOrderId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedOrderId(true);
      window.setTimeout(() => setCopiedOrderId(false), 1800);
    } catch {
    }
  };

  if (isPaidState) {
    const receiptCurrency = paidReceipt?.currency ?? currency;
    const receiptSymbol = receiptCurrency === 'KHR' ? '៛' : '$';
    const receiptAmount = formatReceiptAmount(
      paidReceipt?.amount ?? Number(khqr.amount || 0),
      receiptCurrency,
    );
    const receiptMerchant = paidReceipt?.merchantName || merchantName;
    const rawOrderId =
      paidReceipt?.parentOrderNumber ||
      paidReceipt?.orderNumber ||
      paidReceipt?.billNumber ||
      khqr.bill_number;
    const displayOrderId = rawOrderId.startsWith('#')
      ? rawOrderId
      : `#${rawOrderId}`;
    const dateTimeText = formatBakongReceiptDateTime(paidReceipt?.verifiedAt);
    const fromInfo = parseBakongAccountDisplay(paidReceipt?.fromAccountId);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="KHQR payment receipt"
        data-khqr-modal="true"
        className={`fixed inset-0 z-[75] overflow-hidden flex items-center justify-center px-3.5 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] ${
          isClosing ? 'pointer-events-none' : ''
        }`}
      >
        <div
          role="presentation"
          className={`t-modal-backdrop fixed inset-0 bg-black/60 backdrop-blur-[4px] touch-none ${
            isOpen ? 'is-open' : ''
          } ${isClosing ? 'is-closing' : ''}`}
        />
        <div
          className={`t-modal ${isOpen ? 'is-open' : ''} ${
            isClosing ? 'is-closing' : ''
          } relative z-10 w-full max-w-[364px] sm:max-w-[392px] max-h-full overflow-y-auto overscroll-contain no-scrollbar mx-auto my-auto drop-shadow-[0_20px_50px_rgba(0,0,0,0.32)]`}
        >
          <div className="rounded-t-[22px] sm:rounded-t-[24px] overflow-hidden">
            <div className="bg-white px-4 sm:px-6 pt-6 sm:pt-8 pb-5 sm:pb-6 flex flex-col items-center text-center">
              <div className="relative w-20 h-20 sm:w-[92px] sm:h-[92px] flex items-center justify-center">
                <span
                  className="khqr-success-ring absolute inset-1.5 rounded-full bg-[#389B3C]/20 pointer-events-none"
                  aria-hidden="true"
                />
                <span
                  className="khqr-success-ring-delay absolute inset-1.5 rounded-full border-2 border-[#389B3C]/30 pointer-events-none"
                  aria-hidden="true"
                />
                <span
                  data-state="in"
                  className="t-success-check relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full bg-[#389B3C] ring-[3px] ring-[#E8F5E9] items-center justify-center"
                >
                  <svg
                    viewBox="0 0 42 42"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-8 h-8 sm:w-[38px] sm:h-[38px]"
                    aria-hidden="true"
                  >
                    <path
                      d="M10.5 21.8L17.6 28.8L31.8 14.2"
                      stroke="#FFFFFF"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </div>

              <p className="khqr-fade-up mt-2.5 sm:mt-3 text-[28px] sm:text-[34px] font-extrabold text-[#111111] leading-tight tracking-[-0.025em] tabular-nums">
                -{receiptSymbol} {receiptAmount}
              </p>

              <p className="khqr-fade-up mt-1 text-[13.5px] sm:text-[14.5px] text-[#767676] font-medium max-w-full truncate">
                To{' '}
                <span className="font-bold text-[#555555] uppercase">
                  {receiptMerchant}
                </span>
              </p>
            </div>

            <div className="khqr-receipt-notch relative z-[1] h-7 -my-px flex items-center px-3.5">
              <div className="w-full border-t-[1.5px] border-dashed border-[#D8D8D8]" />
            </div>

            <div className="bg-white px-4 sm:px-6 pt-2 pb-4 sm:pb-5 text-[12px] sm:text-[13px] leading-[1.45]">
              <div className="flex items-center gap-2 sm:gap-2.5 py-2.5 sm:py-3 border-b border-[#EFEFEF]">
                <span className="w-[96px] sm:w-[114px] shrink-0 font-bold text-[#171717] whitespace-nowrap">
                  Order ID
                </span>
                <span className="shrink-0 text-[#767676] font-semibold">:</span>
                <div className="flex-1 flex items-center justify-between gap-1.5 min-w-0">
                  <span
                    className="font-mono text-[11.5px] sm:text-[12.5px] text-[#555555] truncate"
                    title={displayOrderId}
                  >
                    {displayOrderId}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyOrderId(displayOrderId)}
                    aria-label="Copy order ID"
                    title={copiedOrderId ? 'Copied!' : 'Copy order ID'}
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      copiedOrderId
                        ? 'bg-[#e7f6e7] text-[#389B3C]'
                        : 'hover:bg-[#f4f4f4] text-[#171717]'
                    }`}
                  >
                    <FigmaIcon
                      name={copiedOrderId ? 'check' : 'copy'}
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                    />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-2.5 py-2.5 sm:py-3 border-b border-[#EFEFEF]">
                <span className="w-[96px] sm:w-[114px] shrink-0 font-bold text-[#171717] whitespace-nowrap">
                  Date And Time
                </span>
                <span className="shrink-0 text-[#767676] font-semibold">:</span>
                <span className="flex-1 min-w-0 text-[#555555] tabular-nums truncate">
                  {dateTimeText}
                </span>
              </div>

              <div className="flex items-start gap-2 sm:gap-2.5 py-2.5 sm:py-3 border-b border-[#EFEFEF]">
                <span className="w-[96px] sm:w-[114px] shrink-0 font-bold text-[#171717] whitespace-nowrap">
                  From
                </span>
                <span className="shrink-0 text-[#767676] font-semibold">:</span>
                <div className="flex-1 flex flex-col text-[#555555] min-w-0">
                  {paidReceipt?.payerName && (
                    <span className="truncate">{paidReceipt.payerName}</span>
                  )}
                  {fromInfo.handle && (
                    <span className="break-all">{fromInfo.handle}</span>
                  )}
                  <span className="text-[#666666]">
                    {fromInfo.bank || 'Bakong KHQR'}
                  </span>
                </div>
              </div>

              <div className="pt-3.5 sm:pt-4 flex flex-col items-center gap-2 text-center">
                <p className="text-[12px] sm:text-[12.5px] text-[#767676]">
                  {allCompleted
                    ? 'Redirecting to your orders...'
                    : 'Opening the next store KHQR...'}
                </p>
                <div className="w-48 sm:w-56 h-1 rounded-full bg-[#ececec] overflow-hidden">
                  <div className="khqr-redirect-bar block h-full w-full rounded-full bg-[#ff6e20]" />
                </div>
              </div>
            </div>

            <div className="bg-[#F2F3F5] px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-center">
              <img
                src={khqrLogoRedSvg}
                alt="Bakong KHQR"
                className="h-[22px] sm:h-[26px] w-auto select-none pointer-events-none"
                draggable={false}
              />
            </div>
          </div>

          <svg
            viewBox="0 0 360 12"
            preserveAspectRatio="none"
            className="w-full h-[10px] sm:h-[11px] block -mt-px"
            aria-hidden="true"
          >
            <polygon
              fill="#F2F3F5"
              points="0,0 360,0 360,2 351,12 342,2 333,12 324,2 315,12 306,2 297,12 288,2 279,12 270,2 261,12 252,2 243,12 234,2 225,12 216,2 207,12 198,2 189,12 180,2 171,12 162,2 153,12 144,2 135,12 126,2 117,12 108,2 99,12 90,2 81,12 72,2 63,12 54,2 45,12 36,2 27,12 18,2 9,12 0,2"
            />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KHQR payment"
      data-khqr-modal="true"
      className={`fixed inset-0 z-[75] overflow-hidden flex items-center justify-center px-3.5 sm:px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget && allowBackdropClose && !cancelling) {
          onClose();
        }
      }}
    >
      <div
        role="presentation"
        onClick={() => {
          if (allowBackdropClose && !cancelling) {
            onClose();
          }
        }}
        className={`t-modal-backdrop fixed inset-0 bg-black/55 backdrop-blur-[4px] touch-none ${
          isOpen ? 'is-open' : ''
        } ${isClosing ? 'is-closing' : ''}`}
      />
      <div
        className={`t-modal ${isOpen ? 'is-open' : ''} ${
          isClosing ? 'is-closing' : ''
        } relative z-10 w-full ${
          isTimeoutState
            ? 'max-w-[460px]'
            : 'max-w-[420px] sm:max-w-[440px] lg:max-w-[740px]'
        } max-h-full overflow-y-auto overscroll-contain bg-white rounded-[22px] sm:rounded-[24px] shadow-[0_24px_64px_rgba(0,0,0,0.22)] px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9 mx-auto my-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        {isTimeoutState ? (
          <div className="py-6 sm:py-8 flex flex-col items-center justify-center text-center">
            <div className="w-[76px] h-[76px] rounded-full bg-[#ffefe6] flex items-center justify-center">
              <FigmaIcon name="clock" className="w-8 h-8 text-[#ff6e20]" />
            </div>

            <span className="mt-5 px-3.5 py-1 rounded-full bg-[#ffefe6] text-[#ff6e20] text-[12px] font-semibold">
              {timeoutOrderSaved ? 'Awaiting Payment' : 'Session Expired'}
            </span>

            <h3 className="mt-3 text-[22px] font-bold text-[#111111] tracking-[-0.015em]">
              Payment Timed Out
            </h3>

            <p className="mt-2.5 text-[13.5px] text-[#767676] leading-[1.55] max-w-[320px]">
              {statusMessage ||
                'Your order is saved as Awaiting Payment. Generate a fresh QR to try again, or view the order anytime.'}
            </p>

            {retryError && (
              <p className="mt-3 text-[12.5px] font-medium text-[#E1232E] max-w-[320px]">
                {retryError}
              </p>
            )}

            <div className="mt-6 w-full max-w-[260px] flex flex-col items-center gap-2.5">
              {onRetry && timeoutOrderSaved && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={() => void handleRetryPayment()}
                  className="w-full min-h-[44px] px-6 py-2.5 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
                >
                  {retrying ? 'Generating New KHQR...' : 'Try Again — New KHQR'}
                </button>
              )}

              <button
                type="button"
                disabled={retrying}
                onClick={() => {
                  if (timeoutOrderSaved && onTimeout) {
                    onTimeout(timedOutOrderRef.current);
                  } else {
                    onClose();
                  }
                }}
                className={`w-full min-h-[44px] px-8 py-2.5 rounded-full text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  onRetry && timeoutOrderSaved
                    ? 'border border-[#E2E2E2] bg-white hover:bg-[#F7F7F7] text-[#333333]'
                    : 'bg-[#ff6e20] hover:bg-[#e85d12] text-white'
                }`}
              >
                {timeoutOrderSaved ? 'View Order' : 'Return to Checkout'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {payableOrders.length > 1 && (
              <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
                {payableOrders.map((ord, idx) => {
                  const isPaid = Boolean(paidMap[ord.khqr!.bill_number]);
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      disabled={isPaid}
                      onClick={() => {
                        if (!isPaid) setActiveIndex(idx);
                      }}
                      className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-colors ${
                        isPaid
                          ? 'bg-[#e7f6e7] text-[#029500] cursor-default opacity-90'
                          : idx === activeIndex
                            ? 'bg-[#E1232E] text-white cursor-pointer'
                            : 'bg-[#f4f4f4] text-[#666666] hover:bg-[#ebebeb] cursor-pointer'
                      }`}
                    >
                      {ord.store?.name || `Store ${idx + 1}`}{' '}
                      {isPaid ? '(Paid)' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col-reverse lg:flex-row items-center justify-between gap-6 lg:gap-9">
              <div className="flex-1 min-w-0 flex flex-col items-center justify-center text-center w-full">
                <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-[#8E8E93] mb-3">
                  Pay with Bakong
                </p>

                <img
                  src={khqrLogoRedSvg}
                  alt="KHQR"
                  className="h-[34px] sm:h-[38px] w-auto select-none pointer-events-none"
                  draggable={false}
                />

                <p className="mt-5 text-[20px] sm:text-[22px] font-medium text-[#111111] leading-snug max-w-[260px] truncate">
                  {merchantName}
                </p>

                <p className="mt-1.5 text-[28px] sm:text-[32px] font-normal text-[#8E8E93] leading-none tabular-nums tracking-[-0.01em]">
                  <span className="mr-1.5">{currencySymbol}</span>
                  {formattedAmount}
                </p>

                <div className="mt-4 min-h-[20px] flex items-center justify-center">
                  {statusTone === 'error' ? (
                    <span className="text-[13px] font-semibold text-[#E1232E]">
                      {statusMessage}
                    </span>
                  ) : expiresMs > 0 ? (
                    <span className="text-[12.5px] text-[#8E8E93] tabular-nums">
                      Valid for{' '}
                      <strong className="font-semibold text-[#111111]">
                        {mm}:{ss}
                      </strong>
                    </span>
                  ) : null}
                </div>

                <div className="mt-5 w-full max-w-[260px] flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    disabled={cancelling || downloadingKhqr || !qrMatrix}
                    onClick={() => void handleDownloadKhqr()}
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] active:bg-[#d9530c] disabled:opacity-60 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <FigmaIcon
                      name={downloadedKhqr ? 'check' : 'download'}
                      className="w-4 h-4 text-white"
                    />
                    <span>
                      {downloadingKhqr
                        ? 'Downloading...'
                        : downloadedKhqr
                          ? 'KHQR Downloaded'
                          : 'Download KHQR'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => void handleCancelClick()}
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full border border-[#E2E2E2] bg-white hover:bg-[#F7F7F7] active:bg-[#EFEFEF] disabled:opacity-60 text-[13.5px] font-medium text-[#333333] whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center shrink-0 max-w-full">
                <div className="w-[260px] h-[377px] sm:w-[290px] sm:h-[420.5px] bg-white shadow-[0_0_16px_rgba(0,0,0,0.10)] overflow-hidden flex flex-col rounded-[24px]">
                  <div className="relative bg-[#E1232E] h-[12%] shrink-0 flex items-center justify-center select-none">
                    <img
                      src={khqrLogoSvg}
                      alt="KHQR"
                      className="h-[34%] w-auto select-none pointer-events-none"
                      draggable={false}
                    />
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      className="absolute right-0 -bottom-[23.5px] pointer-events-none"
                      aria-hidden="true"
                    >
                      <polygon points="0,0 24,0 24,24" fill="#E1232E" />
                    </svg>
                  </div>

                  <div className="flex-1 min-h-0 px-[14.5%] flex flex-col justify-center text-left">
                    <p className="text-[12px] sm:text-[13px] font-medium text-[#111111] leading-snug truncate">
                      {merchantName}
                    </p>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="text-[23px] sm:text-[26px] font-bold text-black leading-none tracking-[-0.02em] tabular-nums">
                        {formattedAmount}
                      </span>
                      <span className="text-[12px] sm:text-[13px] font-normal text-[#111111]">
                        {currency}
                      </span>
                    </div>
                  </div>

                  <svg
                    className="w-full h-[1.5px] shrink-0 block"
                    viewBox="0 0 290 2"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="1"
                      x2="290"
                      y2="1"
                      stroke="#000000"
                      strokeOpacity="0.35"
                      strokeWidth="1.2"
                      strokeDasharray="6 6"
                    />
                  </svg>

                  <div className="shrink-0 px-[14.5%] py-[11.6%] flex items-center justify-center">
                    {qrMatrix ? (
                      <div className="relative w-full aspect-square bg-white flex items-center justify-center">
                        <svg
                          viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
                          className="w-full h-full block"
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={`KHQR payment code for ${merchantName}`}
                        >
                          <rect
                            width={qrMatrix.size}
                            height={qrMatrix.size}
                            fill="#FFFFFF"
                          />
                          <path d={qrMatrix.pathData} fill="#000000" />
                        </svg>

                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-[34px] h-[34px] sm:w-[38px] sm:h-[38px] rounded-full bg-white p-[3px] flex items-center justify-center">
                            <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-white">
                              <span className="text-[16px] sm:text-[18px] font-bold leading-none select-none">
                                {currencySymbol}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full aspect-square rounded-[16px] bg-[#fafafa] border border-[#ececec] p-4 flex flex-col items-center justify-center text-center gap-2">
                        <FigmaIcon
                          name="alert-circle"
                          className="w-7 h-7 text-[#e5322d]"
                        />
                        <p className="text-[12px] font-semibold text-[#111111]">
                          Unable to render KHQR code
                        </p>
                        <p className="text-[11px] text-[#767676]">
                          Please cancel and retry generating payment.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <p className="mt-4 text-[13px] leading-[1.45] text-[#8E8E93] text-center max-w-[260px]">
                  Scan or download KHQR to pay with Bakong, ABA, ACLEDA, or any
                  banking app
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
