import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DashboardDateRangeParams } from '../services/dashboardApi';
import { usePresenceTransition } from './TransitionPrimitives';

export type DateRangePresetId =
  | 'today'
  | 'yesterday'
  | 'last_week'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'last_year'
  | 'all_time'
  | 'custom';

export interface DashboardDateRangeValue {
  preset: DateRangePresetId;
  start: string | null; // YYYY-MM-DD (local)
  end: string | null; // YYYY-MM-DD (local)
}

export interface DashboardDateRangePickerProps {
  value: DashboardDateRangeValue;
  onChange: (next: DashboardDateRangeValue) => void;
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
  placeholder?: string;
}

interface PresetOption {
  id: Exclude<DateRangePresetId, 'custom' | 'last_30_days'>;
  label: string;
}

const SIDEBAR_PRESETS: PresetOption[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_week', label: 'Last week' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_year', label: 'This year' },
  { id: 'last_year', label: 'Last year' },
  { id: 'all_time', label: 'All time' },
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseIsoDate(iso: string | null): Date | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatDisplayDate(iso: string | null): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function parseDisplayDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  const match = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(trimmed);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  if (year < 1970 || year > 2100) return null;
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return toIsoDate(date);
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return 0;
  const utcS = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcE = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.floor((utcE - utcS) / 86_400_000) + 1;
}

function addMonths(year: number, month: number, delta: number) {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

function formatMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

// eslint-disable-next-line react-refresh/only-export-components
export function createPresetDateRange(
  preset: Exclude<DateRangePresetId, 'custom'>,
  refDate = new Date(),
): DashboardDateRangeValue {
  const today = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate(),
  );

  switch (preset) {
    case 'today': {
      const iso = toIsoDate(today);
      return { preset, start: iso, end: iso };
    }
    case 'yesterday': {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      const iso = toIsoDate(y);
      return { preset, start: iso, end: iso };
    }
    case 'last_week': {
      const end = new Date(today);
      end.setDate(end.getDate() - end.getDay() - 1);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      return { preset, start: toIsoDate(start), end: toIsoDate(end) };
    }
    case 'last_30_days': {
      const start = new Date(today);
      start.setDate(start.getDate() - 29);
      return { preset, start: toIsoDate(start), end: toIsoDate(today) };
    }
    case 'this_month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return { preset, start: toIsoDate(start), end: toIsoDate(end) };
    }
    case 'last_month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { preset, start: toIsoDate(start), end: toIsoDate(end) };
    }
    case 'this_year': {
      const start = new Date(today.getFullYear(), 0, 1);
      const end = new Date(today.getFullYear(), 11, 31);
      return { preset, start: toIsoDate(start), end: toIsoDate(end) };
    }
    case 'last_year': {
      const start = new Date(today.getFullYear() - 1, 0, 1);
      const end = new Date(today.getFullYear() - 1, 11, 31);
      return { preset, start: toIsoDate(start), end: toIsoDate(end) };
    }
    case 'all_time':
      return { preset, start: null, end: null };
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function toDashboardDateRangeParams(
  value: DashboardDateRangeValue,
): DashboardDateRangeParams {
  if (value.preset === 'all_time') return { range: 'all' };
  if (value.preset === 'today') return { range: 'today' };
  if (value.preset === 'last_30_days') return { range: '30d' };
  if (value.preset === 'this_year') return { range: 'year' };
  if (value.start && value.end) {
    return {
      range: 'custom',
      start_date: value.start,
      end_date: value.end,
    };
  }
  return { range: '30d' };
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatDateRangeTriggerLabel(
  value: DashboardDateRangeValue,
  fallback = 'Select date range',
): string {
  switch (value.preset) {
    case 'today':
      return 'Today';
    case 'yesterday':
      return 'Yesterday';
    case 'last_week':
      return 'Last week';
    case 'last_30_days':
      return 'Last 30 days';
    case 'this_month':
      return 'This month';
    case 'last_month':
      return 'Last month';
    case 'this_year':
      return 'This year';
    case 'last_year':
      return 'Last year';
    case 'all_time':
      return 'All time';
    case 'custom': {
      if (!value.start || !value.end) return fallback;
      const fmt = (iso: string) => {
        const d = parseIsoDate(iso);
        if (!d) return iso;
        return d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      };
      return value.start === value.end
        ? fmt(value.start)
        : `${fmt(value.start)} – ${fmt(value.end)}`;
    }
  }
}

interface CalendarCell {
  iso: string;
  day: number;
  col: number;
}

function buildMonthWeeks(year: number, month: number): (CalendarCell | null)[][] {
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks: (CalendarCell | null)[][] = [];
  let row: (CalendarCell | null)[] = Array.from({ length: 7 }, () => null);

  for (let d = 1; d <= daysInMonth; d += 1) {
    const col = (firstDow + d - 1) % 7;
    if (d > 1 && col === 0) {
      weeks.push(row);
      row = Array.from({ length: 7 }, () => null);
    }
    row[col] = {
      iso: `${year}-${pad2(month + 1)}-${pad2(d)}`,
      day: d,
      col,
    };
  }
  weeks.push(row);
  return weeks;
}

interface MonthPanelProps {
  year: number;
  month: number;
  todayIso: string;
  rangeStart: string | null;
  rangeEnd: string | null;
  hoverIso: string | null;
  showPrev: boolean;
  showNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelectDay: (iso: string) => void;
  onHoverDay: (iso: string | null) => void;
}

function MonthPanel({
  year,
  month,
  todayIso,
  rangeStart,
  rangeEnd,
  hoverIso,
  showPrev,
  showNext,
  onPrev,
  onNext,
  onSelectDay,
  onHoverDay,
}: MonthPanelProps) {
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

  const { activeStart, activeEnd, isPreview } = useMemo(() => {
    if (rangeStart && rangeEnd) {
      return rangeStart <= rangeEnd
        ? { activeStart: rangeStart, activeEnd: rangeEnd, isPreview: false }
        : { activeStart: rangeEnd, activeEnd: rangeStart, isPreview: false };
    }
    if (rangeStart && !rangeEnd && hoverIso) {
      return rangeStart <= hoverIso
        ? { activeStart: rangeStart, activeEnd: hoverIso, isPreview: true }
        : { activeStart: hoverIso, activeEnd: rangeStart, isPreview: true };
    }
    if (rangeStart && !rangeEnd) {
      return { activeStart: rangeStart, activeEnd: rangeStart, isPreview: false };
    }
    return { activeStart: null, activeEnd: null, isPreview: false };
  }, [rangeStart, rangeEnd, hoverIso]);

  return (
    <div className="kova-dp-calendar-card flex flex-col min-w-0 flex-1">
      <div className="flex items-center justify-between px-1 mb-3">
        {showPrev ? (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous month"
            className="kova-dp-nav-btn inline-flex items-center justify-center w-7 h-7 rounded-[8px] cursor-pointer transition-colors"
          >
            <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ) : (
          <span className="w-7 h-7 shrink-0" aria-hidden="true" />
        )}
        <span className="kova-dp-month-title text-[14px] font-semibold tracking-[-0.01em] select-none">
          {formatMonthYear(year, month)}
        </span>
        {showNext ? (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next month"
            className="kova-dp-nav-btn inline-flex items-center justify-center w-7 h-7 rounded-[8px] cursor-pointer transition-colors"
          >
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ) : (
          <span className="w-7 h-7 shrink-0" aria-hidden="true" />
        )}
      </div>

      <div className="grid grid-cols-7 mb-1.5" role="row">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            role="columnheader"
            className="kova-dp-weekday h-7 flex items-center justify-center text-[12px] font-medium select-none"
          >
            {wd}
          </div>
        ))}
      </div>

      <div
        className="flex flex-col gap-1"
        onMouseLeave={() => onHoverDay(null)}
        role="grid"
        aria-label={formatMonthYear(year, month)}
      >
        {weeks.map((week, wIdx) => (
          <div key={wIdx} className="grid grid-cols-7" role="row">
            {week.map((cell, cIdx) => {
              if (!cell) {
                return <div key={`empty-${cIdx}`} className="h-[34px]" />;
              }

              const inRange =
                activeStart !== null &&
                activeEnd !== null &&
                cell.iso >= activeStart &&
                cell.iso <= activeEnd;
              const isEndpointStart = activeStart === cell.iso;
              const isEndpointEnd = activeEnd === cell.iso;
              const isAnchor = isEndpointStart || isEndpointEnd;
              const isSingleDay =
                isEndpointStart && isEndpointEnd;

              const prevCell = cIdx > 0 ? week[cIdx - 1] : null;
              const nextCell = cIdx < 6 ? week[cIdx + 1] : null;
              const hasPrevInRange =
                inRange &&
                prevCell !== null &&
                activeStart !== null &&
                activeEnd !== null &&
                prevCell.iso >= activeStart &&
                prevCell.iso <= activeEnd;
              const hasNextInRange =
                inRange &&
                nextCell !== null &&
                activeStart !== null &&
                activeEnd !== null &&
                nextCell.iso >= activeStart &&
                nextCell.iso <= activeEnd;

              const roundLeft =
                !hasPrevInRange || cell.day === 1 || cIdx === 0;
              const roundRight =
                !hasNextInRange || cell.day === lastDayOfMonth || cIdx === 6;

              const isToday = cell.iso === todayIso;

              const bandClasses = [
                'kova-dp-day-cell relative h-[34px] flex items-center justify-center',
                inRange ? 'is-in-range' : '',
                inRange && isPreview ? 'is-preview' : '',
                inRange && roundLeft ? 'round-left' : '',
                inRange && roundRight ? 'round-right' : '',
                isEndpointStart && !isSingleDay ? 'is-range-start' : '',
                isEndpointEnd && !isSingleDay ? 'is-range-end' : '',
              ]
                .filter(Boolean)
                .join(' ');

              const btnClasses = [
                'kova-dp-day-btn relative z-10 w-full h-full flex items-center justify-center text-[13px] font-medium tabular-nums rounded-[8px] cursor-pointer transition-colors',
                isAnchor && !isPreview ? 'is-selected' : '',
                isAnchor && isPreview ? 'is-preview-anchor' : '',
                inRange && !isAnchor ? 'is-between' : '',
                isToday && !isAnchor ? 'is-today' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div key={cell.iso} className={bandClasses} role="gridcell">
                  <button
                    type="button"
                    className={btnClasses}
                    aria-label={parseIsoDate(cell.iso)?.toLocaleDateString(
                      'en-US',
                      {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      },
                    )}
                    aria-pressed={inRange}
                    onClick={() => onSelectDay(cell.iso)}
                    onMouseEnter={() => {
                      if (rangeStart && !rangeEnd) onHoverDay(cell.iso);
                    }}
                    onFocus={() => {
                      if (rangeStart && !rangeEnd) onHoverDay(cell.iso);
                    }}
                  >
                    {cell.day}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardDateRangePicker({
  value,
  onChange,
  ariaLabel = 'Dashboard date range',
  align = 'right',
  className = '',
  placeholder = 'Select date range',
}: DashboardDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 680 : false,
  );
  const [draft, setDraft] = useState<DashboardDateRangeValue>(value);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [startInputText, setStartInputText] = useState('');
  const [endInputText, setEndInputText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const initialView = useMemo(() => {
    const anchor = parseIsoDate(value.start) ?? new Date();
    return { year: anchor.getFullYear(), month: anchor.getMonth() };
  }, [value.start]);
  const [viewMonth, setViewMonth] = useState(initialView);

  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 180);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 679px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const syncInputsFromDraft = useCallback((next: DashboardDateRangeValue) => {
    setStartInputText(formatDisplayDate(next.start));
    setEndInputText(formatDisplayDate(next.end));
    setInputError(null);
  }, []);

  const openPicker = useCallback(() => {
    setDraft(value);
    syncInputsFromDraft(value);
    setHoverIso(null);
    const anchor = parseIsoDate(value.start) ?? new Date();
    setViewMonth({ year: anchor.getFullYear(), month: anchor.getMonth() });
    setOpen(true);
  }, [syncInputsFromDraft, value]);

  const closePicker = useCallback((restoreFocus = false) => {
    setOpen(false);
    setHoverIso(null);
    setInputError(null);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useLayoutEffect(() => {
    if (!open || !shouldRender || isMobile) return;
    const popEl = popoverRef.current;
    const trigEl = triggerRef.current;
    if (!popEl || !trigEl || typeof window === 'undefined') return;

    const position = () => {
      const rect = trigEl.getBoundingClientRect();
      const gap = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popW = popEl.offsetWidth;
      const popH = popEl.offsetHeight;

      const rawLeft = align === 'right' ? rect.right - popW : rect.left;
      const left = Math.max(12, Math.min(vw - popW - 12, rawLeft));

      const spaceBelow = vh - rect.bottom - gap - 12;
      const spaceAbove = rect.top - gap - 12;
      const openUp = spaceBelow < popH && spaceAbove > spaceBelow;
      const top = openUp
        ? Math.max(12, rect.top - gap - popH)
        : Math.max(12, Math.min(vh - popH - 12, rect.bottom + gap));

      popEl.style.left = `${left}px`;
      popEl.style.top = `${top}px`;
      popEl.setAttribute(
        'data-origin',
        openUp
          ? align === 'right'
            ? 'bottom-right'
            : 'bottom-left'
          : align === 'right'
            ? 'top-right'
            : 'top-left',
      );
    };

    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, shouldRender, isMobile, align, draft.preset]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closePicker(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePicker(true);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closePicker]);

  const handleSelectPreset = (
    presetId: Exclude<DateRangePresetId, 'custom' | 'last_30_days'>,
  ) => {
    const next = createPresetDateRange(presetId);
    setDraft(next);
    setHoverIso(null);
    syncInputsFromDraft(next);
    const anchor = parseIsoDate(next.start);
    if (anchor) {
      setViewMonth({ year: anchor.getFullYear(), month: anchor.getMonth() });
    }
  };

  const handleSelectDay = (iso: string) => {
    setInputError(null);
    if (!draft.start || (draft.start && draft.end) || draft.preset === 'all_time') {
      const next: DashboardDateRangeValue = {
        preset: 'custom',
        start: iso,
        end: null,
      };
      setDraft(next);
      setStartInputText(formatDisplayDate(iso));
      setEndInputText('');
      return;
    }

    const [start, end] =
      iso >= draft.start ? [draft.start, iso] : [iso, draft.start];
    const next: DashboardDateRangeValue = { preset: 'custom', start, end };
    setDraft(next);
    setHoverIso(null);
    setStartInputText(formatDisplayDate(start));
    setEndInputText(formatDisplayDate(end));
  };

  const commitStartInput = () => {
    if (!startInputText.trim()) return;
    const parsed = parseDisplayDateInput(startInputText);
    if (!parsed) {
      setInputError('Use DD/MM/YYYY format.');
      return;
    }
    setInputError(null);
    const nextEnd =
      draft.end && parsed > draft.end ? parsed : draft.end;
    const next: DashboardDateRangeValue = {
      preset: 'custom',
      start: parsed,
      end: nextEnd,
    };
    setDraft(next);
    setStartInputText(formatDisplayDate(parsed));
    if (nextEnd) setEndInputText(formatDisplayDate(nextEnd));
    const d = parseIsoDate(parsed);
    if (d) setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const commitEndInput = () => {
    if (!endInputText.trim()) return;
    const parsed = parseDisplayDateInput(endInputText);
    if (!parsed) {
      setInputError('Use DD/MM/YYYY format.');
      return;
    }
    setInputError(null);
    const nextStart =
      draft.start && parsed < draft.start ? parsed : (draft.start ?? parsed);
    const next: DashboardDateRangeValue = {
      preset: 'custom',
      start: nextStart,
      end: parsed,
    };
    setDraft(next);
    setStartInputText(formatDisplayDate(nextStart));
    setEndInputText(formatDisplayDate(parsed));
    const d = parseIsoDate(parsed);
    if (d) {
      const target = isMobile
        ? { year: d.getFullYear(), month: d.getMonth() }
        : addMonths(d.getFullYear(), d.getMonth(), -1);
      setViewMonth(target);
    }
  };

  const handleInputKeyDown = (
    e: ReactKeyboardEvent<HTMLInputElement>,
    commit: () => void,
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    }
  };

  const canApply =
    draft.preset === 'all_time' || (Boolean(draft.start) && Boolean(draft.end));

  const dayCount =
    draft.preset !== 'all_time' && draft.start && draft.end
      ? diffDaysInclusive(draft.start, draft.end)
      : null;

  const statusText = useMemo(() => {
    if (draft.preset === 'all_time') return 'All time selected';
    if (dayCount !== null) {
      return `${dayCount} ${dayCount === 1 ? 'day' : 'days'} selected`;
    }
    if (draft.start && !draft.end) return 'Select end date';
    return null;
  }, [draft.preset, draft.start, draft.end, dayCount]);

  const handleApply = () => {
    if (!canApply) return;
    onChange(draft);
    closePicker(true);
  };

  const rightMonth = useMemo(
    () => addMonths(viewMonth.year, viewMonth.month, 1),
    [viewMonth.year, viewMonth.month],
  );

  const triggerLabel = formatDateRangeTriggerLabel(value, placeholder);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => (open ? closePicker(false) : openPicker())}
        className={`kova-dp-trigger kova-seller-toolbar-btn h-9 rounded-full px-3.5 inline-flex items-center gap-2 text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
          open ? 'is-active' : ''
        } ${className}`}
      >
        <Calendar
          size={15}
          strokeWidth={1}
          absoluteStrokeWidth
          className="shrink-0 opacity-80"
          aria-hidden="true"
        />
        <span>{triggerLabel}</span>
      </button>

      {shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {isMobile && (
              <div
                aria-hidden="true"
                onClick={() => closePicker(false)}
                className={`kova-dp-backdrop fixed inset-0 z-[129] transition-opacity duration-200 touch-none ${
                  isOpen ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
            <div
              ref={popoverRef}
              id={dialogId}
              role="dialog"
              aria-modal={isMobile ? true : undefined}
              aria-label="Select date range"
              data-origin={align === 'right' ? 'top-right' : 'top-left'}
              className={`kova-dp-popover t-dropdown ${isOpen ? 'is-open' : ''} ${
                isClosing ? 'is-closing' : ''
              } ${isMobile ? 'is-mobile' : ''}`}
            >
              <div className="kova-dp-body flex flex-col sm:flex-row">
                <div
                  className="kova-dp-sidebar"
                  role="group"
                  aria-label="Date range presets"
                >
                  {SIDEBAR_PRESETS.map((preset) => {
                    const isActive = draft.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`kova-dp-preset ${isActive ? 'is-active' : ''}`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="kova-dp-calendars flex flex-row gap-2.5 flex-1 min-w-0">
                  <MonthPanel
                    year={viewMonth.year}
                    month={viewMonth.month}
                    todayIso={todayIso}
                    rangeStart={draft.start}
                    rangeEnd={draft.end}
                    hoverIso={hoverIso}
                    showPrev
                    showNext={isMobile}
                    onPrev={() =>
                      setViewMonth((prev) => addMonths(prev.year, prev.month, -1))
                    }
                    onNext={() =>
                      setViewMonth((prev) => addMonths(prev.year, prev.month, 1))
                    }
                    onSelectDay={handleSelectDay}
                    onHoverDay={setHoverIso}
                  />
                  {!isMobile && (
                    <MonthPanel
                      year={rightMonth.year}
                      month={rightMonth.month}
                      todayIso={todayIso}
                      rangeStart={draft.start}
                      rangeEnd={draft.end}
                      hoverIso={hoverIso}
                      showPrev={false}
                      showNext
                      onPrev={() =>
                        setViewMonth((prev) =>
                          addMonths(prev.year, prev.month, -1),
                        )
                      }
                      onNext={() =>
                        setViewMonth((prev) =>
                          addMonths(prev.year, prev.month, 1),
                        )
                      }
                      onSelectDay={handleSelectDay}
                      onHoverDay={setHoverIso}
                    />
                  )}
                </div>
              </div>

              <div className="kova-dp-footer">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {draft.preset !== 'all_time' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={startInputText}
                        onChange={(e) => {
                          setStartInputText(e.target.value);
                          if (inputError) setInputError(null);
                        }}
                        onBlur={commitStartInput}
                        onKeyDown={(e) =>
                          handleInputKeyDown(e, commitStartInput)
                        }
                        placeholder="DD/MM/YYYY"
                        aria-label="Start date"
                        className="kova-dp-input"
                      />
                      <span
                        className="kova-dp-dash text-[12px] select-none"
                        aria-hidden="true"
                      >
                        –
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={endInputText}
                        onChange={(e) => {
                          setEndInputText(e.target.value);
                          if (inputError) setInputError(null);
                        }}
                        onBlur={commitEndInput}
                        onKeyDown={(e) =>
                          handleInputKeyDown(e, commitEndInput)
                        }
                        placeholder="DD/MM/YYYY"
                        aria-label="End date"
                        className="kova-dp-input"
                      />
                    </div>
                  )}

                  {inputError ? (
                    <span
                      role="alert"
                      className="text-[12px] font-medium"
                      style={{ color: 'var(--dash-red-text)' }}
                    >
                      {inputError}
                    </span>
                  ) : (
                    statusText && (
                      <span className="kova-dp-count-pill">{statusText}</span>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => closePicker(true)}
                    className="kova-dp-cancel-btn"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!canApply}
                    onClick={handleApply}
                    className="kova-dp-apply-btn"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
