import { useEffect, useMemo, useRef, useState } from 'react';
import { type FigmaIconName } from './FigmaIcon';
import { SellerCard } from './SellerUiPrimitives';
import { NumberPopIn } from './TransitionPrimitives';

export interface DonutSliceItem {
  id: string;
  label: string;
  shortLabel?: string;
  value: number;
  valueText: string;
  percent: number;
  color: string;
  icon?: FigmaIconName;
}

export interface DonutBreakdownTab {
  id: string;
  label: string;
  headlineLabel: string;
  headlineMain: string;
  headlineDecimal?: string;
  headlineMeta?: string;
  centerDefaultCaption?: string;
  centerEmptyLabel?: string;
  items: DonutSliceItem[];
}

export interface DonutBreakdownCardProps {
  title: string;
  tabs: DonutBreakdownTab[];
  className?: string;
}

const CX = 150;
const CY = 152;
const OUTER_R = 122;
const INNER_R = 76;
const START_DEG = -186;
const END_DEG = 6;
const TOTAL_SWEEP_DEG = END_DEG - START_DEG;
const CORNER_RADIUS = 8;

function polarPoint(cx: number, cy: number, radius: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function fmt(n: number) {
  return n.toFixed(2);
}

function buildRoundedArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number,
  cornerRadius: number,
): string {
  const sweepDeg = endDeg - startDeg;
  if (!Number.isFinite(sweepDeg) || sweepDeg <= 0.2) return '';

  const sweepRad = (sweepDeg * Math.PI) / 180;
  const thickness = outerR - innerR;
  const cr = Math.min(
    cornerRadius,
    thickness / 2 - 0.5,
    (innerR * sweepRad) / 2.2,
  );

  if (cr <= 0.5) {
    const outerStart = polarPoint(cx, cy, outerR, startDeg);
    const outerEnd = polarPoint(cx, cy, outerR, endDeg);
    const innerEnd = polarPoint(cx, cy, innerR, endDeg);
    const innerStart = polarPoint(cx, cy, innerR, startDeg);
    const largeArc = sweepDeg > 180 ? 1 : 0;
    return [
      `M ${fmt(outerStart.x)} ${fmt(outerStart.y)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${fmt(outerEnd.x)} ${fmt(outerEnd.y)}`,
      `L ${fmt(innerEnd.x)} ${fmt(innerEnd.y)}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${fmt(innerStart.x)} ${fmt(innerStart.y)}`,
      'Z',
    ].join(' ');
  }

  const outerAnglePad = Math.min(
    (cr / outerR) * (180 / Math.PI),
    sweepDeg * 0.45,
  );
  const innerAnglePad = Math.min(
    (cr / innerR) * (180 / Math.PI),
    sweepDeg * 0.45,
  );

  const vOS = polarPoint(cx, cy, outerR, startDeg);
  const vOE = polarPoint(cx, cy, outerR, endDeg);
  const vIE = polarPoint(cx, cy, innerR, endDeg);
  const vIS = polarPoint(cx, cy, innerR, startDeg);

  const pOSArc = polarPoint(cx, cy, outerR, startDeg + outerAnglePad);
  const pOEArc = polarPoint(cx, cy, outerR, endDeg - outerAnglePad);
  const pOERad = polarPoint(cx, cy, outerR - cr, endDeg);
  const pIERad = polarPoint(cx, cy, innerR + cr, endDeg);
  const pIEArc = polarPoint(cx, cy, innerR, endDeg - innerAnglePad);
  const pISArc = polarPoint(cx, cy, innerR, startDeg + innerAnglePad);
  const pISRad = polarPoint(cx, cy, innerR + cr, startDeg);
  const pOSRad = polarPoint(cx, cy, outerR - cr, startDeg);

  const outerLargeArc = sweepDeg - 2 * outerAnglePad > 180 ? 1 : 0;
  const innerLargeArc = sweepDeg - 2 * innerAnglePad > 180 ? 1 : 0;

  return [
    `M ${fmt(pOSArc.x)} ${fmt(pOSArc.y)}`,
    `A ${outerR} ${outerR} 0 ${outerLargeArc} 1 ${fmt(pOEArc.x)} ${fmt(pOEArc.y)}`,
    `Q ${fmt(vOE.x)} ${fmt(vOE.y)} ${fmt(pOERad.x)} ${fmt(pOERad.y)}`,
    `L ${fmt(pIERad.x)} ${fmt(pIERad.y)}`,
    `Q ${fmt(vIE.x)} ${fmt(vIE.y)} ${fmt(pIEArc.x)} ${fmt(pIEArc.y)}`,
    `A ${innerR} ${innerR} 0 ${innerLargeArc} 0 ${fmt(pISArc.x)} ${fmt(pISArc.y)}`,
    `Q ${fmt(vIS.x)} ${fmt(vIS.y)} ${fmt(pISRad.x)} ${fmt(pISRad.y)}`,
    `L ${fmt(pOSRad.x)} ${fmt(pOSRad.y)}`,
    `Q ${fmt(vOS.x)} ${fmt(vOS.y)} ${fmt(pOSArc.x)} ${fmt(pOSArc.y)}`,
    'Z',
  ].join(' ');
}

const FULL_TRACK_PATH = buildRoundedArcPath(
  CX,
  CY,
  OUTER_R,
  INNER_R,
  START_DEG,
  END_DEG,
  CORNER_RADIUS,
);

export function DonutBreakdownCard({
  title,
  tabs,
  className = '',
}: DonutBreakdownCardProps) {
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id ?? '');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const gaugeHostRef = useRef<HTMLDivElement | null>(null);
  const [gaugeWidth, setGaugeWidth] = useState<number | null>(null);

  useEffect(() => {
    const host = gaugeHostRef.current;
    if (!host || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const next = Math.round(entry.contentRect.width);
      setGaugeWidth((prev) => (prev === next ? prev : next));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  const items = useMemo(() => activeTab?.items ?? [], [activeTab]);

  const totalValue = useMemo(
    () => items.reduce((sum, item) => sum + Math.max(0, item.value), 0),
    [items],
  );

  const rawActiveId = hoveredId ?? pinnedId;
  const activeSliceId =
    rawActiveId && items.some((i) => i.id === rawActiveId) ? rawActiveId : null;
  const focusedSlice = activeSliceId
    ? items.find((i) => i.id === activeSliceId) ?? null
    : null;

  const slices = useMemo(() => {
    if (totalValue <= 0) return [];
    const nonZero = items.filter((item) => item.value > 0);
    if (nonZero.length === 0) return [];

    const gapDeg = nonZero.length > 1 ? 3.5 : 0;
    const availableDeg =
      TOTAL_SWEEP_DEG - gapDeg * Math.max(0, nonZero.length - 1);
    const rawSweeps = nonZero.map(
      (item) => (Math.max(0, item.value) / totalValue) * availableDeg,
    );
    const minDeg =
      nonZero.length > 1
        ? Math.min(7, availableDeg / nonZero.length)
        : availableDeg;
    const smallTotal = rawSweeps.reduce(
      (sum, d) => (d < minDeg ? sum + minDeg : sum),
      0,
    );
    const largeRawTotal = rawSweeps.reduce(
      (sum, d) => (d >= minDeg ? sum + d : sum),
      0,
    );
    const remainingDeg = Math.max(0, availableDeg - smallTotal);
    const finalSweeps = rawSweeps.map((d) =>
      d < minDeg
        ? minDeg
        : largeRawTotal > 0
          ? (d / largeRawTotal) * remainingDeg
          : availableDeg / nonZero.length,
    );

    const out: { item: DonutSliceItem; path: string }[] = [];
    let cursor = START_DEG;
    nonZero.forEach((item, idx) => {
      const sweep = finalSweeps[idx];
      const path = buildRoundedArcPath(
        CX,
        CY,
        OUTER_R,
        INNER_R,
        cursor,
        cursor + sweep,
        CORNER_RADIUS,
      );
      if (path) {
        out.push({ item, path });
      }
      cursor += sweep + gapDeg;
    });
    return out;
  }, [items, totalValue]);

  if (!activeTab) return null;

  const handleSelectTab = (tabId: string) => {
    setActiveTabId(tabId);
    setHoveredId(null);
    setPinnedId(null);
  };

  const compactGauge = gaugeWidth !== null && gaugeWidth < 250;

  return (
    <SellerCard
      padding="md"
      className={`flex flex-col justify-between gap-4 h-full ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-[#71717A] leading-snug truncate">
            {activeTab.headlineLabel}
          </p>
          <h2 className="text-[18px] sm:text-[19px] font-semibold text-[#111111] tracking-[-0.02em] leading-tight mt-0.5 truncate">
            {title}
          </h2>
        </div>

        {tabs.length > 1 && (
          <div
            role="tablist"
            aria-label={`${title} view`}
            className="kova-donut-toggle inline-flex items-center rounded-[10px] border border-[#E6E6E8] bg-[#F7F7F8] p-0.5 shrink-0"
          >
            {tabs.map((tab) => {
              const isSelected = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`kova-donut-toggle-btn px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20]/45 ${
                    isSelected
                      ? 'is-active bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#71717A] hover:text-[#111111]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div
        ref={gaugeHostRef}
        className="relative w-full max-w-[290px] mx-auto my-auto flex flex-col items-center transition-[max-width] duration-300 ease-[var(--ease-smooth-out)]"
      >
        <svg
          viewBox="0 0 300 176"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`${title} arc gauge`}
        >
          {totalValue <= 0 || slices.length === 0 ? (
            <path d={FULL_TRACK_PATH} className="kova-gauge-track" fill="#F0F0F2" />
          ) : (
            slices.map(({ item, path }) => {
              const isFocused = activeSliceId === item.id;
              return (
                <path
                  key={item.id}
                  d={path}
                  fill={item.color}
                  opacity={activeSliceId && !isFocused ? 0.32 : 1}
                  style={{
                    transformOrigin: `${CX}px ${CY}px`,
                  }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() =>
                    setHoveredId((prev) => (prev === item.id ? null : prev))
                  }
                  onClick={() =>
                    setPinnedId((prev) => (prev === item.id ? null : item.id))
                  }
                  className={`transition-[opacity,transform,filter] duration-300 ease-[var(--ease-smooth-out)] cursor-pointer ${
                    isFocused ? 'scale-[1.015]' : ''
                  }`}
                />
              );
            })
          )}
        </svg>

        <div className="pointer-events-none absolute inset-x-0 bottom-[10px] flex flex-col items-center text-center px-10">
          {focusedSlice ? (
            <>
              <span
                className={`${
                  compactGauge ? 'text-[18px]' : 'text-[20px] sm:text-[22px]'
                } font-bold tracking-[-0.025em] text-[#111111] leading-none tabular-nums truncate max-w-[136px] transition-[font-size] duration-200`}
              >
                {focusedSlice.valueText}
              </span>
              <span className="text-[11.5px] font-medium text-[#71717A] mt-1.5 truncate max-w-[140px]">
                {focusedSlice.shortLabel ?? focusedSlice.label} ·{' '}
                {focusedSlice.percent}%
              </span>
            </>
          ) : (
            <>
              <div className="flex items-baseline justify-center">
                <span
                  className={`${
                    compactGauge ? 'text-[20px]' : 'text-[24px] sm:text-[26px]'
                  } font-bold tracking-[-0.03em] text-[#111111] leading-none tabular-nums transition-[font-size] duration-200`}
                >
                  <NumberPopIn value={activeTab.headlineMain} ariaLive="off" />
                </span>
                {activeTab.headlineDecimal && (
                  <span
                    className={`${
                      compactGauge ? 'text-[15px]' : 'text-[17px] sm:text-[18px]'
                    } font-semibold text-[#8a8a8a] leading-none tabular-nums`}
                  >
                    {activeTab.headlineDecimal}
                  </span>
                )}
              </div>
              <span className="text-[11.5px] font-medium text-[#71717A] mt-1.5 truncate max-w-[150px]">
                {activeTab.headlineMeta ?? activeTab.centerEmptyLabel ?? ''}
              </span>
            </>
          )}
        </div>
      </div>

      <div
        key={activeTab.id}
        className="kova-donut-pane flex flex-wrap items-start justify-around gap-x-3 gap-y-2 pt-1"
      >
        {items.length === 0 ? (
          <p className="text-[12.5px] text-[#71717A] py-1.5 text-center w-full">
            {activeTab.centerEmptyLabel ?? 'No data available for this period.'}
          </p>
        ) : (
          items.map((item) => {
            const isFocused = activeSliceId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() =>
                  setHoveredId((prev) => (prev === item.id ? null : prev))
                }
                onClick={() =>
                  setPinnedId((prev) => (prev === item.id ? null : item.id))
                }
                className={`kova-donut-row rounded-[10px] px-1.5 py-1 text-left transition-colors hover:bg-[#F7F7F8] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20]/45 ${
                  isFocused ? 'is-active bg-[#F7F7F8]' : ''
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[12px] font-medium text-[#71717A] whitespace-nowrap">
                    {item.shortLabel ?? item.label}
                  </span>
                </span>
                <span className="pl-4 mt-0.5 flex items-baseline gap-1.5">
                  <span className="text-[13.5px] font-bold text-[#111111] tabular-nums leading-tight">
                    {item.percent}%
                  </span>
                  <span className="text-[10.5px] font-medium text-[#8a8a8a] tabular-nums whitespace-nowrap">
                    {item.valueText}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </SellerCard>
  );
}
