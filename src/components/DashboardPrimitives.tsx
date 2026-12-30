import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FigmaIcon } from './FigmaIcon';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { NumberPopIn, usePresenceTransition } from './TransitionPrimitives';

export type BadgeTone = 'green' | 'orange' | 'red' | 'neutral' | 'blue';

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: 'bg-[#e7f6e7] text-[#029500]',
  orange: 'bg-[#ffefe6] text-[#ff6e20]',
  red: 'bg-[#fdecec] text-[#e5322d]',
  neutral: 'bg-[#f4f4f4] text-[#666666]',
  blue: 'bg-[#eaf3ff] text-[#1877f2]',
};

function inferStatusTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (
    [
      'approved',
      'active',
      'published',
      'successful',
      'success',
      'paid',
      'connected',
      'delivered',
      'completed',
      'verified',
      'healthy',
      'resolved_customer',
      'resolved_store',
      'in stock',
      'live',
    ].includes(s)
  ) {
    return 'green';
  }
  if (
    [
      'pending',
      'processing',
      'requested',
      'shipped',
      'ready',
      'scheduled',
      'in review',
      'open',
      'under_review',
      'low stock',
    ].includes(s)
  ) {
    return 'orange';
  }
  if (
    [
      'suspended',
      'rejected',
      'failed',
      'cancelled',
      'canceled',
      'disconnected',
      'out of stock',
      'escalated',
      'urgent',
      'refunded',
      'enforced',
    ].includes(s)
  ) {
    return 'red';
  }
  return 'neutral';
}

export function StatusPill({
  label,
  tone,
  className = '',
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolved = tone ?? inferStatusTone(label);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-[3px] rounded-full text-[11px] font-semibold leading-tight capitalize whitespace-nowrap ${TONE_CLASSES[resolved]} ${className}`}
    >
      {label.replace(/_/g, ' ')}
    </span>
  );
}

export function DashboardTableFrame({
  children,
  radiusClass = 'rounded-[14px] sm:rounded-[12px]',
  className = '',
}: {
  children: ReactNode;
  radiusClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`kova-table-frame overflow-hidden min-w-0 ${radiusClass} ${className}`}
    >
      <div className="overflow-x-auto no-scrollbar">{children}</div>
    </div>
  );
}

export function TableCheckbox({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={`kova-table-checkbox t-check ${checked ? 'is-checked' : ''}`}
    >
      <svg
        viewBox="0 0 12 12"
        fill="none"
        className="w-3 h-3"
        aria-hidden="true"
      >
        <path
          d="M2.5 6.2L4.9 8.6L9.5 3.6"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export function TableStatus({
  label,
  tone,
  className = '',
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolved = tone ?? inferStatusTone(label);
  return (
    <span
      className={`kova-table-status kova-table-status-${resolved} ${className}`}
    >
      <span className="kova-table-status-dot" aria-hidden="true" />
      <span className="capitalize">{label.replace(/_/g, ' ')}</span>
    </span>
  );
}

export function TableBadgePill({
  label,
  tone = 'neutral',
  className = '',
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolved = tone ?? inferStatusTone(label);
  return (
    <span
      className={`kova-table-pill kova-table-pill-${resolved} ${className}`}
    >
      {label.replace(/_/g, ' ')}
    </span>
  );
}

export function TableMeter({
  percent,
  label,
  tone = 'default',
}: {
  percent: number;
  label: string;
  tone?: 'default' | 'orange' | 'red' | 'muted';
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const width = clamped === 0 ? 6 : Math.max(10, clamped);
  return (
    <span className={`kova-table-meter kova-table-meter-${tone}`}>
      <span className="kova-table-meter-track" aria-hidden="true">
        <span
          className="kova-table-meter-fill"
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="kova-table-meter-label">{label}</span>
    </span>
  );
}

export function DashboardPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[25px] sm:text-[26px] font-bold text-black tracking-[-0.02em] leading-[1.2]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13px] text-[#767676] mt-1 leading-[1.45]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {actions}
        </div>
      )}
    </div>
  );
}

export interface KpiCardItem {
  label: string;
  value: string;
  sub: string;
  badge?: string;
  tone?: BadgeTone;
}

export function KpiCard({
  label,
  value,
  sub,
  badge,
  tone = 'neutral',
}: KpiCardItem) {
  return (
    <div className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0 rounded-[24px]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-[#767676] truncate">
          {label}
        </p>
        {badge && <StatusPill label={badge} tone={tone} />}
      </div>
      <p className="text-[24px] sm:text-[26px] font-bold text-black tracking-[-0.025em] leading-[1.1] whitespace-nowrap">
        <NumberPopIn value={value} />
      </p>
      <p className="text-[11.5px] text-[#8a8a8a] truncate">{sub}</p>
    </div>
  );
}

export function KpiGrid({ items }: { items: KpiCardItem[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
      {items.map((item) => (
        <KpiCard key={item.label} {...item} />
      ))}
    </div>
  );
}

export interface FilterTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export function FilterPillTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: FilterTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`px-3.5 py-[7px] rounded-full text-[12px] transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#ff6e20] text-white font-semibold border border-[#ff6e20]'
                : 'bg-white text-[#555555] font-medium border border-[#ececec] hover:border-[#cccccc] hover:text-black'
            }`}
          >
            {opt.label}
            {opt.count !== undefined ? ` (${opt.count})` : ''}
          </button>
        );
      })}
    </div>
  );
}

export interface TrendSeriesPoint {
  label: string;
  primary: number;
  secondary?: number;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function TrendAreaChart({
  title,
  subtitle,
  badge,
  badgeTone = 'green',
  primaryLabel,
  secondaryLabel,
  secondaryDashed = false,
  points,
  emptyHint = 'Live chart updates automatically as orders and payments settle.',
}: {
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: BadgeTone;
  primaryLabel: string;
  secondaryLabel?: string;
  secondaryDashed?: boolean;
  points: TrendSeriesPoint[];
  emptyHint?: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safePoints: TrendSeriesPoint[] =
    points.length >= 2
      ? points
      : [
          { label: points[0]?.label || 'Start', primary: 0, secondary: 0 },
          {
            label: points[0]?.label || 'Today',
            primary: points[0]?.primary ?? 0,
            secondary: points[0]?.secondary ?? 0,
          },
        ];

  const width = 680;
  const height = 205;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 16;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(
    ...safePoints.map((p) => Math.max(p.primary, p.secondary ?? 0)),
    0,
  );
  const hasData = maxVal > 0;
  const ceiling = hasData ? maxVal * 1.15 : 100;

  const mapY = (val: number) =>
    hasData
      ? padTop + innerH - (Math.max(val, 0) / ceiling) * innerH
      : padTop + innerH - 6;

  const primaryCoords = safePoints.map((p, idx) => ({
    x: padLeft + (innerW * idx) / (safePoints.length - 1),
    y: mapY(p.primary),
  }));

  const secondaryCoords = safePoints.map((p, idx) => ({
    x: padLeft + (innerW * idx) / (safePoints.length - 1),
    y: mapY(p.secondary ?? 0),
  }));

  const primaryPath = buildSmoothPath(primaryCoords);
  const secondaryPath = secondaryLabel ? buildSmoothPath(secondaryCoords) : '';
  const areaPath =
    primaryCoords.length > 0
      ? `${primaryPath} L ${primaryCoords[primaryCoords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${primaryCoords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx !== null ? safePoints[hoveredIdx] : null;

  return (
    <section className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-3 min-w-0 rounded-[24px]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15.5px] font-bold text-black leading-snug">
            {title}
          </h2>
          <p className="text-[12px] text-[#8a8a8a] mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-[#767676]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ff6e20]" />
              {primaryLabel}
            </span>
            {secondaryLabel && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#029500]" />
                {secondaryLabel}
              </span>
            )}
          </div>
          {badge && <StatusPill label={badge} tone={badgeTone} />}
        </div>
      </div>

      <div className="relative w-full pt-1">
        {hovered && hoveredIdx !== null && (
          <div className="absolute right-2 top-0 z-10 bg-black text-white rounded-[10px] px-3 py-1.5 text-[11px] shadow-md pointer-events-none">
            <p className="font-semibold text-white/80">{hovered.label}</p>
            <p className="font-bold text-[#ff8b4d]">
              {primaryLabel}: ${hovered.primary.toFixed(2)}
            </p>
            {secondaryLabel && hovered.secondary !== undefined && (
              <p className="font-semibold text-[#6ee777]">
                {secondaryLabel}: ${hovered.secondary.toFixed(2)}
              </p>
            )}
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[196px] overflow-visible"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient
              id={`kovaGrad-${gradId}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#ff6e20" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ff6e20" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + innerH * ratio;
            return (
              <line
                key={ratio}
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#f0f0f0"
                strokeWidth="1"
              />
            );
          })}

          {areaPath && <path d={areaPath} fill={`url(#kovaGrad-${gradId})`} />}

          {secondaryPath && (
            <path
              d={secondaryPath}
              fill="none"
              stroke="#029500"
              strokeWidth="2"
              strokeDasharray={secondaryDashed ? '5 4' : undefined}
              strokeLinecap="round"
            />
          )}

          {primaryPath && (
            <path
              d={primaryPath}
              fill="none"
              stroke="#ff6e20"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {primaryCoords.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 5 : 3.5}
                fill={hoveredIdx === idx ? '#ff6e20' : '#ffffff'}
                stroke="#ff6e20"
                strokeWidth="2"
                className="transition-[r,fill] duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>

        <div className="flex items-center justify-between px-1 pt-1 text-[10.5px] text-[#979797]">
          {safePoints.map((pt, idx) => {
            const show =
              safePoints.length <= 7 ||
              idx === 0 ||
              idx === safePoints.length - 1 ||
              idx % Math.ceil(safePoints.length / 6) === 0;
            return (
              <span
                key={`${pt.label}-${idx}`}
                className={show ? '' : 'hidden sm:inline'}
              >
                {show ? pt.label : ''}
              </span>
            );
          })}
        </div>

        {!hasData && (
          <p className="text-[11.5px] text-[#8a8a8a] text-center pt-1.5">
            {emptyHint}
          </p>
        )}
      </div>
    </section>
  );
}

export interface BreakdownBarItem {
  label: string;
  rightText: string;
  percent: number;
  color: 'orange' | 'green' | 'neutral' | 'red';
}

const BAR_COLORS: Record<BreakdownBarItem['color'], string> = {
  orange: 'bg-[#ff6e20]',
  green: 'bg-[#029500]',
  neutral: 'bg-[#767676]',
  red: 'bg-[#e5322d]',
};

export function ProgressBreakdownCard({
  title,
  subtitle,
  items,
  footerPills,
}: {
  title: string;
  subtitle: string;
  items: BreakdownBarItem[];
  footerPills?: { label: string; tone: BadgeTone }[];
}) {
  return (
    <section className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-w-0 rounded-[24px]">
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-[15.5px] font-bold text-black leading-snug">
            {title}
          </h2>
          <p className="text-[12px] text-[#8a8a8a] mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-col gap-3.5">
          {items.map((item) => (
            <div key={item.label} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-semibold text-black truncate">
                  {item.label}
                </span>
                <span className="text-[#767676] font-medium shrink-0">
                  <NumberPopIn value={item.rightText} ariaLive="off" />
                </span>
              </div>
              <div className="w-full h-[7px] rounded-full bg-[#f1f1f1] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-[var(--ease-smooth-out)] ${BAR_COLORS[item.color]}`}
                  style={{
                    width: `${Math.max(Math.min(item.percent, 100), item.percent > 0 ? 4 : 0)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {footerPills && footerPills.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#f1f1f1]">
          {footerPills.map((p) => (
            <StatusPill key={p.label} label={p.label} tone={p.tone} />
          ))}
        </div>
      )}
    </section>
  );
}

export function TablePagination({
  page,
  lastPage,
  total,
  perPage,
  itemLabel = 'items',
  onPageChange,
}: {
  page: number;
  lastPage: number;
  total: number;
  perPage: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}) {
  if (total === 0) return null;
  const start = (page - 1) * perPage + 1;
  const end = Math.min(page * perPage, total);

  const pages: number[] = [];
  for (let p = 1; p <= lastPage; p++) {
    if (p === 1 || p === lastPage || Math.abs(p - page) <= 1) {
      pages.push(p);
    }
  }

  return (
    <div className="pt-1 px-0.5 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#8a8a8a]">
      <span>
        Showing {start}–{end} of {total} {itemLabel}
      </span>
      {lastPage > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="px-3 py-1.5 rounded-full border border-[#ececec] bg-white text-black font-medium hover:border-[#cccccc] disabled:opacity-40"
          >
            Prev
          </button>
          {pages.map((p, idx) => {
            const prev = pages[idx - 1];
            const showGap = prev !== undefined && p - prev > 1;
            return (
              <span key={p} className="inline-flex items-center gap-1.5">
                {showGap && <span className="px-1 text-[#979797]">...</span>}
                <button
                  type="button"
                  onClick={() => onPageChange(p)}
                  className={`w-8 h-8 rounded-full font-semibold transition-colors ${
                    p === page
                      ? 'bg-[#ff6e20] text-white'
                      : 'bg-white border border-[#ececec] text-black hover:border-[#cccccc]'
                  }`}
                >
                  {p}
                </button>
              </span>
            );
          })}
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => onPageChange(page + 1)}
            className="px-3 py-1.5 rounded-full border border-[#ececec] bg-white text-black font-medium hover:border-[#cccccc] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function SlideOverDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  headerActions,
  hideCloseButton = false,
  widthClass = 'max-w-[620px]',
  bodyClassName,
  fullscreen = false,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  headerActions?: ReactNode;
  hideCloseButton?: boolean;
  widthClass?: string;
  bodyClassName?: string;
  fullscreen?: boolean;
}) {
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 180);
  const [closingSnapshot, setClosingSnapshot] = useState<{
    title: string;
    subtitle?: string;
    children: ReactNode;
    footer?: ReactNode;
    headerActions?: ReactNode;
    hideCloseButton: boolean;
    widthClass: string;
    bodyClassName?: string;
    fullscreen: boolean;
  } | null>(null);
  useBodyScrollLock(open);

  useEffect(() => {
    let raf = 0;
    if (open) {
      raf = requestAnimationFrame(() => {
        setClosingSnapshot((prev) => {
          if (
            prev &&
            Object.is(prev.title, title) &&
            Object.is(prev.subtitle, subtitle) &&
            Object.is(prev.children, children) &&
            Object.is(prev.footer, footer) &&
            Object.is(prev.headerActions, headerActions) &&
            Object.is(prev.hideCloseButton, hideCloseButton) &&
            Object.is(prev.widthClass, widthClass) &&
            Object.is(prev.bodyClassName, bodyClassName) &&
            Object.is(prev.fullscreen, fullscreen)
          ) {
            return prev;
          }
          return {
            title,
            subtitle,
            children,
            footer,
            headerActions,
            hideCloseButton,
            widthClass,
            bodyClassName,
            fullscreen,
          };
        });
      });
    } else if (!shouldRender) {
      raf = requestAnimationFrame(() => {
        setClosingSnapshot((prev) => (prev === null ? prev : null));
      });
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [
    open,
    shouldRender,
    title,
    subtitle,
    children,
    footer,
    headerActions,
    hideCloseButton,
    widthClass,
    bodyClassName,
    fullscreen,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        document.getElementById('kova-confirm-delete-title') ||
        document.querySelector('[data-khqr-modal="true"]') ||
        document.querySelector('[data-kova-top-modal="true"]')
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!shouldRender || typeof document === 'undefined') return null;

  const displayTitle = open ? title : (closingSnapshot?.title ?? title);
  const displaySubtitle = open
    ? subtitle
    : (closingSnapshot?.subtitle ?? subtitle);
  const displayChildren = open
    ? children
    : (closingSnapshot?.children ?? children);
  const displayFooter = open ? footer : (closingSnapshot?.footer ?? footer);
  const displayHeaderActions = open
    ? headerActions
    : (closingSnapshot?.headerActions ?? headerActions);
  const displayHideCloseButton = open
    ? hideCloseButton
    : (closingSnapshot?.hideCloseButton ?? hideCloseButton);
  const displayWidthClass = open
    ? widthClass
    : (closingSnapshot?.widthClass ?? widthClass);
  const displayBodyClassName = open
    ? bodyClassName
    : (closingSnapshot?.bodyClassName ?? bodyClassName);
  const displayFullscreen = open
    ? fullscreen
    : (closingSnapshot?.fullscreen ?? fullscreen);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle || 'Dialog'}
      data-kova-modal="true"
      className={`fixed inset-0 z-[70] flex items-center justify-center overflow-hidden ${
        displayFullscreen ? 'p-0' : 'p-2.5 sm:p-5'
      } ${isClosing ? 'pointer-events-none' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="presentation"
        className={`t-modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-[3px] touch-none ${
          isOpen ? 'is-open' : ''
        } ${isClosing ? 'is-closing' : ''}`}
        onClick={onClose}
      />
      <div
        className={`t-modal kova-modal-shell ${isOpen ? 'is-open' : ''} ${
          isClosing ? 'is-closing' : ''
        } relative z-10 w-full ${
          displayFullscreen
            ? 'kova-modal-fullscreen h-[100dvh] max-w-none max-h-none rounded-none'
            : `${displayWidthClass} rounded-[20px] max-h-[88vh] my-auto`
        } bg-white border border-[#ebebeb] shadow-[0_24px_64px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`kova-modal-header border-b border-[#ebebeb] flex justify-between gap-3 shrink-0 items-center ${
            displayFullscreen
              ? 'px-3.5 sm:px-4 py-2.5'
              : 'px-5 py-3'
          }`}
        >
          <div className="min-w-0">
            <h2
              className={`font-semibold text-[#0a0a0a] tracking-[-0.015em] leading-[1.3] ${
                displayFullscreen
                  ? 'truncate text-[15.5px] sm:text-[16.5px]'
                  : 'text-[16.5px]'
              }`}
            >
              {displayTitle}
            </h2>
            {displaySubtitle && (
              <p
                className={`text-[#737373] leading-[1.4] ${
                  displayFullscreen
                    ? 'text-[12px] mt-0.5 truncate'
                    : 'text-[12.5px] mt-0.5'
                }`}
              >
                {displaySubtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {displayHeaderActions}
            {!displayHideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="kova-modal-close-btn w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#f7f7f7] hover:bg-[#ebebeb] text-[#525252] hover:text-[#0a0a0a] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <FigmaIcon name="x" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${
            displayFullscreen
              ? 'kova-modal-body kova-modal-fullscreen-body bg-[#f7f7f7]'
              : 'kova-modal-body'
          } ${
            displayBodyClassName ??
            (displayFullscreen ? 'p-3 sm:p-5' : 'px-5 py-4')
          }`}
        >
          {displayChildren}
        </div>

        {displayFooter && (
          <div
            className={`kova-modal-footer border-t border-[#ebebeb] flex flex-nowrap items-center justify-end gap-2.5 overflow-x-auto shrink-0 ${
              displayFullscreen
                ? 'px-3.5 sm:px-4 py-2.5 bg-white'
                : 'px-5 py-3'
            }`}
          >
            {displayFooter}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export const DashboardModal = SlideOverDrawer;
