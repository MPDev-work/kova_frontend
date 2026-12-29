import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { NumberPopIn, usePresenceTransition } from './TransitionPrimitives';
import { SelectDropdown } from './SelectDropdown';

export type SellerStatBadgeTone =
  | 'green'
  | 'orange'
  | 'red'
  | 'blue'
  | 'neutral';

export type SellerStatTrend = 'up' | 'down' | 'flat';

export interface SellerStatItem {
  label: string;
  value: string;
  badge?: string;
  badgeTone?: SellerStatBadgeTone;
  badgeTrend?: SellerStatTrend;
  sub?: string;
  tooltip?: string;
}

export interface SellerStatsStripProps {
  items: SellerStatItem[];
  className?: string;
}

const STAT_TREND_TEXT_CLASSES: Record<SellerStatBadgeTone, string> = {
  green: 'kova-seller-stat-trend-green text-[#16A34A]',
  orange: 'kova-seller-stat-trend-orange text-[#EA580C]',
  red: 'kova-seller-stat-trend-red text-[#DC2626]',
  blue: 'kova-seller-stat-trend-blue text-[#2563EB]',
  neutral: 'kova-seller-stat-trend-neutral text-[#8E8E93]',
};

function StatTrendCircleIcon({ direction }: { direction: SellerStatTrend }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className="w-[15px] h-[15px] shrink-0"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="7.5" fill="currentColor" />
      {direction === 'up' && (
        <path
          d="M8 11.2V5M8 5L5.4 7.6M8 5L10.6 7.6"
          stroke="var(--dash-surface, #ffffff)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {direction === 'down' && (
        <path
          d="M8 4.8V11M8 11L5.4 8.4M8 11L10.6 8.4"
          stroke="var(--dash-surface, #ffffff)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {direction === 'flat' && (
        <path
          d="M5.2 8H10.8"
          stroke="var(--dash-surface, #ffffff)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function resolveBadgeTrend(item: SellerStatItem): SellerStatTrend | null {
  if (item.badgeTrend) return item.badgeTrend;
  if (!item.badge) return null;
  const trimmed = item.badge.trim();
  if (trimmed.startsWith('+')) return 'up';
  if (trimmed.startsWith('-')) return 'down';
  if (item.badgeTone === 'red') return 'down';
  if (trimmed.includes('%')) {
    const numeric = Number.parseFloat(trimmed.replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(numeric)) {
      if (numeric > 0) return 'up';
      if (numeric < 0) return 'down';
      return 'flat';
    }
  }
  return null;
}

const STAT_BADGE_CLASSES: Record<SellerStatBadgeTone, string> = {
  green: 'kova-seller-stat-badge-green bg-[#EAF7EE] text-[#15803D]',
  orange: 'kova-seller-stat-badge-orange bg-[#FFEFE6] text-[#DF540C]',
  red: 'kova-seller-stat-badge-red bg-[#FDECEC] text-[#DC2626]',
  blue: 'kova-seller-stat-badge-blue bg-[#EAF3FF] text-[#1D4ED8]',
  neutral: 'kova-seller-stat-badge-neutral bg-[#F4F4F5] text-[#52525B]',
};

export function DashboardInfoTooltip({
  content,
  label,
  className = '',
}: {
  content: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 120);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'top' | 'bottom';
  }>({
    top: -9999,
    left: -9999,
    arrowLeft: 24,
    placement: 'top',
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tip = tooltipRef.current;
    if (!trigger || !tip) return;

    const rect = trigger.getBoundingClientRect();
    const tipW = tip.offsetWidth;
    const tipH = tip.offsetHeight;
    const gap = 10;
    const pad = 12;

    const placement: 'top' | 'bottom' =
      rect.top - tipH - gap < pad ? 'bottom' : 'top';
    const top =
      placement === 'top' ? rect.top - tipH - gap : rect.bottom + gap;
    const centerX = rect.left + rect.width / 2;
    const left = Math.max(
      pad,
      Math.min(centerX - tipW / 2, window.innerWidth - tipW - pad),
    );
    const arrowLeft = Math.max(14, Math.min(centerX - left, tipW - 14));

    setCoords({ top, left, arrowLeft, placement });
  }, []);

  useLayoutEffect(() => {
    if (!shouldRender) return;
    updatePosition();
  }, [shouldRender, content, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleScroll = () => {
      clearTimers();
      setOpen(false);
    };
    const handleResize = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearTimers();
        setOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current && target && !triggerRef.current.contains(target)) {
        clearTimers();
        setOpen(false);
      }
    };

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, clearTimers, updatePosition]);

  const scheduleOpen = () => {
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 60);
  };

  const scheduleClose = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 70);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-open={open ? 'true' : 'false'}
        aria-label={label ? `${label} info` : 'More information'}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={scheduleOpen}
        onMouseLeave={scheduleClose}
        onFocus={() => {
          clearTimers();
          setOpen(true);
        }}
        onBlur={() => {
          clearTimers();
          setOpen(false);
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearTimers();
          setOpen((prev) => !prev);
        }}
        className={`kova-info-tooltip-trigger inline-flex items-center justify-center w-5 h-5 -my-[3px] rounded-full shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20]/45 ${className}`}
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="w-3.5 h-3.5"
          aria-hidden="true"
        >
          <circle
            cx="8"
            cy="8"
            r="6.25"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path
            d="M8 7.25V11"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="8" cy="5.1" r="0.7" fill="currentColor" />
        </svg>
      </button>
      {shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            data-placement={coords.placement}
            style={{ top: coords.top, left: coords.left }}
            className={`kova-info-tooltip ${isOpen ? 'is-open' : ''} ${
              isClosing ? 'is-closing' : ''
            }`}
          >
            <span>{content}</span>
            <span
              aria-hidden="true"
              className="kova-info-tooltip-arrow"
              style={{ left: coords.arrowLeft }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

export function SellerStatsStrip({
  items,
  className = '',
}: SellerStatsStripProps) {
  if (items.length === 0) return null;

  const gridColsClass =
    items.length === 1
      ? 'grid-cols-1'
      : items.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : items.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  return (
    <section
      aria-label="Key statistics"
      className={`kova-seller-stats-strip rounded-[14px] border border-[#EAEAEA] bg-white grid ${gridColsClass} divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFEF] overflow-hidden ${className}`}
    >
      {items.map((item) => {
        const badgeTone = item.badgeTone ?? 'neutral';
        const trend = resolveBadgeTrend(item);
        const badgeLabel =
          item.badge && trend && trend !== 'flat'
            ? item.badge.replace(/^[+-]\s*/, '')
            : item.badge;

        return (
          <div
            key={item.label}
            className="p-4 sm:p-5 flex flex-col justify-between gap-1.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-[12.5px] font-medium text-[#71717A] truncate">
                  {item.label}
                </p>
                {item.tooltip && (
                  <DashboardInfoTooltip content={item.tooltip} label={item.label} />
                )}
              </div>
              {badgeLabel &&
                (trend ? (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold leading-none whitespace-nowrap tabular-nums shrink-0 ${STAT_TREND_TEXT_CLASSES[badgeTone]}`}
                  >
                    <StatTrendCircleIcon direction={trend} />
                    <span>{badgeLabel}</span>
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center px-2 py-[2.5px] rounded-[7px] text-[11.5px] font-semibold leading-tight whitespace-nowrap tabular-nums shrink-0 ${STAT_BADGE_CLASSES[badgeTone]}`}
                  >
                    {badgeLabel}
                  </span>
                ))}
            </div>

            <p className="text-[24px] font-semibold text-[#111111] tracking-[-0.025em] leading-[1.15] whitespace-nowrap tabular-nums">
              <NumberPopIn value={item.value} />
            </p>

            {item.sub && (
              <p className="text-[11.5px] text-[#8E8E93] truncate">
                {item.sub}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

export interface SellerRevenueBarPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export interface SellerRevenueBarChartProps {
  title?: string;
  headlineValue: string;
  subBadge?: string;
  subBadgeTone?: SellerStatBadgeTone;
  subtitle?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  headerRight?: ReactNode;
  points: SellerRevenueBarPoint[];
  emptyHint?: string;
  className?: string;
}

function computeNiceChartMax(maxVal: number): number {
  if (!Number.isFinite(maxVal) || maxVal <= 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(maxVal));
  const normalized = maxVal / magnitude;
  const candidates = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const target = normalized * 1.08;
  const chosen = candidates.find((c) => c >= target) ?? 10;
  return chosen * magnitude;
}

function formatAxisTick(value: number): string {
  if (value <= 0) return '$0';
  if (value >= 1000) {
    const k = value / 1000;
    return `$${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  if (value >= 10) {
    return `$${Math.round(value)}`;
  }
  return `$${value.toFixed(2)}`;
}

function formatTooltipCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function SellerRevenueBarChart({
  title = 'Revenue & sales performance',
  headlineValue,
  subBadge,
  subBadgeTone = 'green',
  subtitle,
  primaryLabel = 'Gross',
  secondaryLabel = 'Net',
  headerRight,
  points,
  emptyHint = 'No sales recorded for this period yet.',
  className = '',
}: SellerRevenueBarChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const [lastIndex, setLastIndex] = useState<number>(0);

  const safePoints = points.map((p) => ({
    label: p.label,
    primary: Number.isFinite(p.primary) ? Math.max(0, p.primary) : 0,
    secondary:
      p.secondary !== undefined && Number.isFinite(p.secondary)
        ? Math.max(0, p.secondary)
        : undefined,
  }));

  const activeIndex = hoveredIndex ?? pinnedIndex;
  const validActiveIndex =
    activeIndex !== null && activeIndex < safePoints.length
      ? activeIndex
      : null;
  const displayIndex =
    validActiveIndex !== null
      ? validActiveIndex
      : Math.min(lastIndex, Math.max(0, safePoints.length - 1));

  const maxPrimary = safePoints.reduce(
    (acc, pt) => Math.max(acc, pt.primary),
    0,
  );
  const totalPrimary = safePoints.reduce((acc, pt) => acc + pt.primary, 0);
  const yMax = computeNiceChartMax(maxPrimary);
  const yTicks = [yMax, yMax * (2 / 3), yMax / 3, 0];
  const isDense = safePoints.length >= 20;
  const labelStep =
    safePoints.length > 12 ? Math.ceil(safePoints.length / 6) : 1;
  const barGapClass = isDense
    ? 'gap-[3px] sm:gap-[5px]'
    : 'gap-1.5 sm:gap-2.5';
  const barRadiusClass = isDense
    ? 'rounded-[4px] sm:rounded-[6px]'
    : 'rounded-[10px]';

  const activePoint = safePoints[displayIndex];
  const activeRawPct =
    activePoint && maxPrimary > 0 ? (activePoint.primary / yMax) * 100 : 0;
  const activeBarHeightPct =
    activePoint && activePoint.primary > 0
      ? Math.max(6, Math.min(100, activeRawPct))
      : 0;
  const activeSharePct =
    activePoint && totalPrimary > 0
      ? Math.round((activePoint.primary / totalPrimary) * 100)
      : 0;
  const isPeakPoint =
    Boolean(activePoint) &&
    maxPrimary > 0 &&
    activePoint.primary === maxPrimary;

  const centerPct =
    safePoints.length > 0
      ? ((displayIndex + 0.5) / safePoints.length) * 100
      : 50;
  const popoverHorizontalStyle =
    centerPct < 18
      ? { left: '0%', transform: 'translateX(0)' }
      : centerPct > 82
        ? { left: '100%', transform: 'translateX(-100%)' }
        : { left: `${centerPct}%`, transform: 'translateX(-50%)' };

  const handleEnter = (idx: number) => {
    setHoveredIndex(idx);
    setLastIndex(idx);
  };

  return (
    <section
      aria-label={title}
      className={`kova-seller-card kova-seller-bar-chart rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col justify-between gap-5 min-w-0 h-full ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#71717A] truncate">
            {title}
          </p>
          <p className="text-[26px] sm:text-[30px] font-bold text-[#111111] tracking-[-0.03em] leading-[1.1] tabular-nums mt-1">
            <NumberPopIn value={headlineValue} ariaLive="polite" />
          </p>
          {subtitle && (
            <p className="text-[12px] text-[#8E8E93] mt-1 truncate">
              {subtitle}
            </p>
          )}
        </div>

        {(subBadge || headerRight) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            {subBadge && (
              <span
                className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold leading-none whitespace-nowrap tabular-nums ${STAT_TREND_TEXT_CLASSES[subBadgeTone]}`}
              >
                {subBadgeTone !== 'orange' && (
                  <StatTrendCircleIcon
                    direction={
                      subBadgeTone === 'red'
                        ? 'down'
                        : subBadgeTone === 'green'
                          ? 'up'
                          : 'flat'
                    }
                  />
                )}
                <NumberPopIn value={subBadge} ariaLive="off" />
              </span>
            )}
            {headerRight}
          </div>
        )}
      </div>

      {safePoints.length === 0 ? (
        <div className="kova-seller-bar-empty h-[210px] rounded-[10px] border border-dashed border-[#E6E6E8] bg-[#FAFAFB] flex items-center justify-center px-4 text-center">
          <p className="text-[12.5px] font-medium text-[#8E8E93]">
            {emptyHint}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-stretch gap-2.5 sm:gap-3.5 min-w-0">
            <div className="flex flex-col justify-between text-right text-[11px] font-medium text-[#8E8E93] tabular-nums select-none shrink-0 h-[196px] sm:h-[216px] py-0.5">
              {yTicks.map((tick, idx) => (
                <span key={idx} className="leading-none">
                  <NumberPopIn value={formatAxisTick(tick)} ariaLive="off" />
                </span>
              ))}
            </div>

            <div className="flex-1 min-w-0 flex flex-col">
              <div
                onMouseLeave={() => setHoveredIndex(null)}
                className={`relative h-[196px] sm:h-[216px] flex items-end ${barGapClass} min-w-0`}
              >
                {/* Horizontal subtle gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                >
                  {yTicks.map((_, idx) => (
                    <span
                      key={idx}
                      className={`kova-chart-gridline w-full block ${
                        idx === yTicks.length - 1
                          ? 'kova-chart-gridline-base'
                          : ''
                      }`}
                    />
                  ))}
                </div>

                {/* Active bar horizontal reference guide */}
                {validActiveIndex !== null && activeBarHeightPct > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ bottom: `${activeBarHeightPct}%` }}
                    className="kova-chart-ref-line pointer-events-none absolute inset-x-0 z-[5] transition-[bottom,opacity] duration-[160ms] ease-[var(--ease-smooth-out)]"
                  />
                )}

                {/* Floating animated card popup */}
                {activePoint && (
                  <div
                    role="status"
                    aria-live="polite"
                    style={{
                      ...popoverHorizontalStyle,
                      bottom: 'calc(100% + 10px)',
                    }}
                    className={`kova-chart-popover pointer-events-none absolute z-30 min-w-[176px] rounded-[12px] p-3 transition-[left,transform,opacity] duration-[160ms] ease-[var(--ease-smooth-out)] ${
                      validActiveIndex !== null
                        ? 'opacity-100 scale-100'
                        : 'opacity-0 scale-[0.96] translate-y-1'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="kova-chart-popover-title text-[12px] font-semibold leading-none">
                        {activePoint.label}
                      </span>
                      {activePoint.primary === 0 ? (
                        <span className="kova-chart-popover-chip text-[10.5px] font-medium px-1.5 py-[2px] rounded-[6px] leading-none">
                          No sales
                        </span>
                      ) : isPeakPoint ? (
                        <span className="kova-seller-stat-badge-orange bg-[#FFEFE6] text-[#DF540C] text-[10.5px] font-semibold px-1.5 py-[2px] rounded-[6px] leading-none">
                          Peak
                        </span>
                      ) : (
                        <span className="kova-chart-popover-chip text-[10.5px] font-semibold px-1.5 py-[2px] rounded-[6px] leading-none tabular-nums">
                          {activeSharePct}%
                        </span>
                      )}
                    </div>

                    <div className="kova-chart-popover-divider my-2 h-px w-full" />

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-4 text-[12px]">
                        <span className="kova-chart-popover-label font-medium">
                          {primaryLabel}
                        </span>
                        <span className="kova-chart-popover-value font-semibold tabular-nums">
                          {formatTooltipCurrency(activePoint.primary)}
                        </span>
                      </div>

                      {activePoint.secondary !== undefined && (
                        <div className="flex items-center justify-between gap-4 text-[12px]">
                          <span className="kova-chart-popover-label font-medium">
                            {secondaryLabel}
                          </span>
                          <span className="kova-chart-popover-secondary font-semibold tabular-nums">
                            {formatTooltipCurrency(activePoint.secondary)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {safePoints.map((pt, idx) => {
                  const rawPct = maxPrimary > 0 ? (pt.primary / yMax) * 100 : 0;
                  const barHeightPct =
                    pt.primary > 0 ? Math.max(6, Math.min(100, rawPct)) : 0;
                  const isActive = validActiveIndex === idx;
                  const isDimmed =
                    validActiveIndex !== null && validActiveIndex !== idx;

                  return (
                    <div
                      key={`${pt.label}-${idx}`}
                      className="relative z-10 flex-1 min-w-0 h-full flex flex-col items-center justify-end"
                    >
                      <button
                        type="button"
                        onMouseEnter={() => handleEnter(idx)}
                        onFocus={() => handleEnter(idx)}
                        onBlur={() =>
                          setHoveredIndex((cur) => (cur === idx ? null : cur))
                        }
                        onClick={() => {
                          setLastIndex(idx);
                          setPinnedIndex((cur) => (cur === idx ? null : idx));
                        }}
                        aria-pressed={pinnedIndex === idx}
                        aria-label={`${pt.label}: ${primaryLabel} ${formatTooltipCurrency(pt.primary)}`}
                        className={`kova-chart-track w-full max-w-[40px] h-full ${barRadiusClass} overflow-visible flex items-end justify-center p-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6E20] transition-[background-color] duration-150 ${
                          isActive ? 'is-active' : ''
                        }`}
                      >
                        {barHeightPct > 0 && (
                          <span
                            aria-hidden="true"
                            style={{ height: `${barHeightPct}%` }}
                            className={`kova-seller-bar-fill kova-chart-bar w-full ${barRadiusClass} transition-[height,opacity,transform,filter,box-shadow] duration-[220ms] ease-[var(--ease-smooth-out)] ${
                              isActive
                                ? 'is-active'
                                : isDimmed
                                  ? 'is-dimmed'
                                  : ''
                            }`}
                          />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className={`flex items-center ${barGapClass} pt-2.5 min-w-0`}>
                {safePoints.map((pt, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === safePoints.length - 1;
                  const tooCloseToLast =
                    !isLast &&
                    labelStep > 1 &&
                    safePoints.length - 1 - idx < Math.max(2, Math.floor(labelStep / 2));
                  const showLabel =
                    labelStep === 1 ||
                    isFirst ||
                    isLast ||
                    (idx % labelStep === 0 && !tooCloseToLast);
                  const isActive = validActiveIndex === idx;
                  const labelPosClass =
                    labelStep > 1
                      ? isFirst
                        ? 'left-0'
                        : isLast
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2'
                      : '';
                  return (
                    <div
                      key={`x-${pt.label}-${idx}`}
                      className="relative flex-1 min-w-0 h-5 flex items-center justify-center"
                    >
                      {showLabel && (
                        <span
                          className={`kova-chart-x-label inline-block px-1.5 py-[2px] rounded-[6px] text-[11px] font-medium whitespace-nowrap transition-colors duration-150 ${
                            labelStep > 1
                              ? `absolute top-0 ${labelPosClass}`
                              : 'max-w-full truncate'
                          } ${
                            isActive
                              ? 'is-active text-[#111111] font-semibold'
                              : 'text-[#8E8E93]'
                          }`}
                        >
                          {pt.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {maxPrimary === 0 && (
            <p className="text-[11.5px] text-[#8E8E93] text-center pt-1">
              {emptyHint}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export interface SellerToolbarProps {
  left?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function SellerToolbar({
  left,
  right,
  className = '',
}: SellerToolbarProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      {left ? (
        <div className="flex flex-wrap items-center gap-2 min-w-0">{left}</div>
      ) : (
        <div />
      )}
      {right && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          {right}
        </div>
      )}
    </div>
  );
}

export interface SellerToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: ReactNode;
}

export function SellerToolbarButton({
  active = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: SellerToolbarButtonProps) {
  return (
    <button
      type={type}
      className={`kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        active ? 'is-active border-[#FF6E20] bg-[#FFF6F1] text-[#FF6E20]' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface SellerPrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function SellerPrimaryButton({
  className = '',
  type = 'button',
  children,
  ...rest
}: SellerPrimaryButtonProps) {
  return (
    <button
      type={type}
      className={`kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-3.5 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export type SellerStatusBadgeTone =
  | 'indigo'
  | 'red'
  | 'amber'
  | 'green'
  | 'neutral';

export interface SellerStatusBadgeProps {
  label: string;
  tone?: SellerStatusBadgeTone;
  className?: string;
}

function inferSellerBadgeTone(label: string): SellerStatusBadgeTone {
  const normalized = label.trim().toLowerCase().replace(/_/g, ' ');
  if (
    [
      'in stock',
      'published',
      'active',
      'paid',
      'completed',
      'verified',
      'approved',
      'resolved',
      'resolved customer',
      'resolved store',
    ].includes(normalized)
  ) {
    return 'indigo';
  }
  if (
    [
      'out of stock',
      'cancelled',
      'canceled',
      'failed',
      'suspended',
      'rejected',
      'disconnected',
      'refunded',
      'escalated',
      'urgent',
      'expired',
    ].includes(normalized)
  ) {
    return 'red';
  }
  if (
    [
      'restock',
      'low stock',
      'pending',
      'draft',
      'processing',
      'shipped',
      'requested',
      'scheduled',
      'open',
      'under review',
      'in review',
      'paused',
    ].includes(normalized)
  ) {
    return 'amber';
  }
  if (
    ['live', 'connected', 'delivered', 'healthy', 'success'].includes(
      normalized,
    )
  ) {
    return 'green';
  }
  return 'neutral';
}

const STATUS_BADGE_CLASSES: Record<SellerStatusBadgeTone, string> = {
  indigo: 'kova-seller-badge-indigo bg-[#EEF2FF] text-[#4338CA]',
  red: 'kova-seller-badge-red bg-[#FEE2E2] text-[#DC2626]',
  amber: 'kova-seller-badge-amber bg-[#FEF3C7] text-[#B45309]',
  green: 'kova-seller-badge-green bg-[#DCFCE7] text-[#15803D]',
  neutral: 'kova-seller-badge-neutral bg-[#F4F4F5] text-[#52525B]',
};

export function SellerStatusBadge({
  label,
  tone,
  className = '',
}: SellerStatusBadgeProps) {
  const resolved = tone ?? inferSellerBadgeTone(label);
  const formatted = label.replace(/_/g, ' ');
  return (
    <span
      className={`kova-seller-badge inline-flex items-center rounded-[8px] px-2 py-[2px] text-[11.5px] font-medium leading-[1.35] whitespace-nowrap capitalize ${STATUS_BADGE_CLASSES[resolved]} ${className}`}
    >
      {formatted}
    </span>
  );
}

export interface SellerTableFrameProps {
  children: ReactNode;
  header?: ReactNode;
  className?: string;
}

export function SellerTableFrame({
  children,
  header,
  className = '',
}: SellerTableFrameProps) {
  return (
    <div
      className={`kova-seller-table-frame rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden min-w-0 ${className}`}
    >
      {header && (
        <div className="kova-seller-table-header px-[18px] py-3.5 border-b border-[#EAEAEA]">
          {header}
        </div>
      )}
      <div className="overflow-x-auto no-scrollbar">{children}</div>
    </div>
  );
}

export interface SellerFloatingBarProps {
  count: number;
  onClear: () => void;
  children: ReactNode;
  label?: string;
  className?: string;
  clearPosition?: 'left' | 'right';
  nowrap?: boolean;
}

export function SellerFloatingBar({
  count,
  onClear,
  children,
  label = 'Selected',
  className = '',
  clearPosition = 'right',
  nowrap = false,
}: SellerFloatingBarProps) {
  if (count <= 0) return null;

  const clearButton = (
    <button
      type="button"
      onClick={onClear}
      aria-label="Clear selection"
      title="Clear selection"
      className="w-8 h-8 rounded-[10px] text-[#71717A] hover:text-[#111111] hover:bg-[#F4F4F5] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className="w-3.5 h-3.5"
        aria-hidden="true"
      >
        <path
          d="M4 4L12 12M12 4L4 12"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );

  return (
    <div
      role="region"
      aria-label={`${count} ${label}`}
      className={`kova-seller-floating-bar sticky bottom-4 mx-auto bg-white border border-[#E5E5E7] shadow-[0_12px_32px_rgba(0,0,0,0.10)] rounded-[14px] ${
        clearPosition === 'left' ? 'p-2.5 pr-3.5' : 'p-2.5 pl-4'
      } ${
        nowrap
          ? 'w-max max-w-[calc(100vw-24px)] flex-nowrap overflow-x-auto'
          : 'w-fit max-w-full flex-wrap'
      } flex items-center gap-2 z-20 ${className}`}
    >
      {clearPosition === 'left' && clearButton}
      <span className="text-[12.5px] font-semibold text-[#111111] px-1 tabular-nums whitespace-nowrap shrink-0">
        {count} {label}
      </span>
      <span aria-hidden="true" className="h-4 w-px bg-[#E5E5E7] shrink-0" />
      <div
        className={
          nowrap
            ? 'flex flex-nowrap items-center gap-1.5 shrink-0'
            : 'flex flex-wrap items-center gap-1.5'
        }
      >
        {children}
      </div>
      {clearPosition === 'right' && clearButton}
    </div>
  );
}

export interface SellerPaginationProps {
  page: number;
  lastPage: number;
  total: number;
  perPage: number;
  onPageChange: (nextPage: number) => void;
  perPageOptions?: number[];
  onPerPageChange?: (nextPerPage: number) => void;
  itemLabel?: string;
  className?: string;
}

export function SellerPagination({
  page,
  lastPage,
  total,
  perPage,
  onPageChange,
  perPageOptions,
  onPerPageChange,
  itemLabel = 'items',
  className = '',
}: SellerPaginationProps) {
  const [jumpValue, setJumpValue] = useState('');

  if (total <= 0) return null;

  const safePerPage = Math.max(1, perPage);
  const computedLastPage = Math.max(
    1,
    lastPage,
    Math.ceil(total / safePerPage),
  );
  const safePage = Math.max(1, Math.min(page, computedLastPage));
  const start = Math.min((safePage - 1) * safePerPage + 1, total);
  const end = Math.min(safePage * safePerPage, total);

  const visiblePages: number[] = [];
  for (let p = 1; p <= computedLastPage; p++) {
    if (
      p === 1 ||
      p === computedLastPage ||
      Math.abs(p - safePage) <= 1 ||
      (safePage <= 2 && p <= 3) ||
      (safePage >= computedLastPage - 1 && p >= computedLastPage - 2)
    ) {
      visiblePages.push(p);
    }
  }

  const handleGoToPage = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpValue.trim(), 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(1, Math.min(computedLastPage, parsed));
    onPageChange(clamped);
    setJumpValue('');
  };

  return (
    <div
      className={`kova-seller-pagination pt-1 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#71717A] ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="tabular-nums">
          Showing <NumberPopIn value={`${start}–${end}`} ariaLive="off" /> of{' '}
          <NumberPopIn value={total} ariaLive="off" /> {itemLabel}
        </span>
        {perPageOptions && perPageOptions.length > 0 && onPerPageChange && (
          <div className="flex items-center gap-1.5">
            <span className="whitespace-nowrap text-[#8E8E93]">· Per page</span>
            <SelectDropdown
              ariaLabel="Showing per page"
              value={String(perPage)}
              onChange={(val) => onPerPageChange(Number(val))}
              options={perPageOptions.map((opt) => ({
                value: String(opt),
                label: String(opt),
              }))}
              minMenuWidth={84}
              className="kova-seller-select h-[30px] rounded-[8px] border border-[#E5E5E7] bg-white px-2 text-[12px] font-medium text-[#111111] outline-none"
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          aria-label="First page"
          className="kova-seller-page-nav w-7 h-7 rounded-[8px] border border-[#E5E5E7] bg-white hover:bg-[#F7F7F8] text-[#52525B] inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3.5 h-3.5"
            aria-hidden="true"
          >
            <path
              d="M11.5 11.5L8 8L11.5 4.5M7 11.5L3.5 8L7 4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          aria-label="Previous page"
          className="kova-seller-page-nav w-7 h-7 rounded-[8px] border border-[#E5E5E7] bg-white hover:bg-[#F7F7F8] text-[#52525B] inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3.5 h-3.5"
            aria-hidden="true"
          >
            <path
              d="M9.75 11.5L6.25 8L9.75 4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <div className="flex items-center gap-1 px-0.5">
          {visiblePages.map((p, idx) => {
            const prev = visiblePages[idx - 1];
            const showEllipsis = prev !== undefined && p - prev > 1;
            const isActive = p === safePage;
            return (
              <span key={p} className="inline-flex items-center gap-1">
                {showEllipsis && (
                  <span className="px-1 text-[#A1A1AA] select-none">…</span>
                )}
                <button
                  type="button"
                  onClick={() => onPageChange(p)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-w-7 h-7 px-1.5 rounded-[8px] text-[12px] tabular-nums inline-flex items-center justify-center transition-colors cursor-pointer ${
                    isActive
                      ? 'kova-seller-pagination-active bg-[#FF6E20] text-white font-semibold border border-[#FF6E20]'
                      : 'kova-seller-page-btn text-[#52525B] hover:bg-[#F4F4F5] font-medium border border-transparent'
                  }`}
                >
                  {p}
                </button>
              </span>
            );
          })}
        </div>

        <button
          type="button"
          disabled={safePage >= computedLastPage}
          onClick={() => onPageChange(Math.min(computedLastPage, safePage + 1))}
          aria-label="Next page"
          className="kova-seller-page-nav w-7 h-7 rounded-[8px] border border-[#E5E5E7] bg-white hover:bg-[#F7F7F8] text-[#52525B] inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3.5 h-3.5"
            aria-hidden="true"
          >
            <path
              d="M6.25 4.5L9.75 8L6.25 11.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          disabled={safePage >= computedLastPage}
          onClick={() => onPageChange(computedLastPage)}
          aria-label="Last page"
          className="kova-seller-page-nav w-7 h-7 rounded-[8px] border border-[#E5E5E7] bg-white hover:bg-[#F7F7F8] text-[#52525B] inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3.5 h-3.5"
            aria-hidden="true"
          >
            <path
              d="M4.5 4.5L8 8L4.5 11.5M9 4.5L12.5 8L9 11.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <form onSubmit={handleGoToPage} className="flex items-center gap-1.5">
        <span className="whitespace-nowrap">Go to page</span>
        <input
          type="number"
          min={1}
          max={computedLastPage}
          value={jumpValue}
          onChange={(e) => setJumpValue(e.target.value)}
          aria-label="Go to page number"
          className="kova-seller-jump-input w-[46px] h-[30px] rounded-[8px] border border-[#E5E5E7] bg-white px-1.5 text-center text-[12px] text-[#111111] outline-none focus:border-[#FF6E20] tabular-nums"
        />
        <button
          type="submit"
          className="h-[30px] px-2 rounded-[8px] text-[12px] font-semibold text-[#111111] hover:text-[#FF6E20] hover:bg-[#F7F7F8] inline-flex items-center gap-0.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <span>Go</span>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="w-3 h-3"
            aria-hidden="true"
          >
            <path
              d="M6.25 4.5L9.75 8L6.25 11.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </form>
    </div>
  );
}

export interface SellerCardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'compact' | 'sm' | 'md' | 'lg';
}

const CARD_PADDING: Record<NonNullable<SellerCardProps['padding']>, string> = {
  none: '',
  compact: 'p-2.5',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function SellerCard({
  children,
  className = '',
  padding = 'md',
}: SellerCardProps) {
  return (
    <div
      className={`kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white ${CARD_PADDING[padding]} ${className}`}
    >
      {children}
    </div>
  );
}

export interface SellerCustomerAvatarProps {
  name?: string | null;
  avatar?: string | null;
  size?: 'sm' | 'md';
  className?: string;
}

export function SellerCustomerAvatar({
  name,
  avatar,
  size = 'sm',
  className = '',
}: SellerCustomerAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src =
    typeof avatar === 'string' && avatar.trim() ? avatar.trim() : null;
  const displayName = (name || 'Customer').trim() || 'Customer';
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const sizeClass =
    size === 'md'
      ? 'w-9 h-9 rounded-[10px] text-[12px]'
      : 'w-7 h-7 rounded-[8px] text-[10.5px]';

  if (src && failedUrl !== src) {
    return (
      <img
        src={src}
        alt={displayName}
        onError={() => setFailedUrl(src)}
        className={`${sizeClass} object-cover border border-[#EAEAEA] bg-white shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} bg-[#ffefe6] text-[#ff6e20] font-bold flex items-center justify-center shrink-0 ${className}`}
    >
      {initials || 'C'}
    </span>
  );
}
