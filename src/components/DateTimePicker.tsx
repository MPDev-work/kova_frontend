import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { usePresenceTransition } from './TransitionPrimitives';

export interface DateTimePickerProps {
  value: string; // YYYY-MM-DDTHH:mm (local)
  onChange: (next: string) => void;
  min?: string; // YYYY-MM-DDTHH:mm (local)
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  align?: 'left' | 'right';
  quickTimePreset?: { label: string; hour24: number; minute: number };
  className?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function toLocalDateTimeValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function parseLocalDateTime(value: string | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const d = new Date(year, month, day, hour, minute, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

function to12Hour(hour24: number): { hour12: number; meridiem: 'AM' | 'PM' } {
  const meridiem: 'AM' | 'PM' = hour24 >= 12 ? 'PM' : 'AM';
  const mod = hour24 % 12;
  return { hour12: mod === 0 ? 12 : mod, meridiem };
}

function to24Hour(hour12: number, meridiem: 'AM' | 'PM'): number {
  const clamped = Math.max(1, Math.min(12, hour12));
  if (meridiem === 'AM') return clamped === 12 ? 0 : clamped;
  return clamped === 12 ? 12 : clamped + 12;
}

function formatTriggerDisplay(value: string, placeholder: string): string {
  const d = parseLocalDateTime(value);
  if (!d) return placeholder;
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const { hour12, meridiem } = to12Hour(d.getHours());
  return `${datePart}, ${pad2(hour12)}:${pad2(d.getMinutes())} ${meridiem}`;
}

function addMonths(year: number, month: number, delta: number) {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

interface CalendarCell {
  iso: string;
  day: number;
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
    row[col] = { iso: toIsoDate(year, month, d), day: d };
  }
  weeks.push(row);
  return weeks;
}

export function DateTimePicker({
  value,
  onChange,
  min,
  ariaLabel = 'Select date and time',
  placeholder = 'Select date & time',
  disabled = false,
  align = 'left',
  quickTimePreset,
  className = '',
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 520 : false,
  );

  const initialParsed = useMemo(
    () => parseLocalDateTime(value) ?? new Date(),
    [value],
  );
  const [draftDateIso, setDraftDateIso] = useState<string>(() =>
    toIsoDate(
      initialParsed.getFullYear(),
      initialParsed.getMonth(),
      initialParsed.getDate(),
    ),
  );
  const [hourText, setHourText] = useState(() =>
    pad2(to12Hour(initialParsed.getHours()).hour12),
  );
  const [minuteText, setMinuteText] = useState(() =>
    pad2(initialParsed.getMinutes()),
  );
  const [meridiem, setMeridiem] = useState<'AM' | 'PM'>(
    () => to12Hour(initialParsed.getHours()).meridiem,
  );
  const [viewMonth, setViewMonth] = useState(() => ({
    year: initialParsed.getFullYear(),
    month: initialParsed.getMonth(),
  }));

  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 180);

  const todayIso = useMemo(() => {
    const now = new Date();
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const minDateIso = useMemo(() => {
    const parsedMin = parseLocalDateTime(min);
    if (!parsedMin) return null;
    return toIsoDate(
      parsedMin.getFullYear(),
      parsedMin.getMonth(),
      parsedMin.getDate(),
    );
  }, [min]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 519px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const openPicker = useCallback(() => {
    if (disabled) return;
    const parsed = parseLocalDateTime(value) ?? new Date();
    const { hour12, meridiem: mer } = to12Hour(parsed.getHours());
    setDraftDateIso(
      toIsoDate(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
    );
    setHourText(pad2(hour12));
    setMinuteText(pad2(parsed.getMinutes()));
    setMeridiem(mer);
    setViewMonth({ year: parsed.getFullYear(), month: parsed.getMonth() });
    setOpen(true);
  }, [disabled, value]);

  const closePicker = useCallback((restoreFocus = false) => {
    setOpen(false);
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
  }, [open, shouldRender, isMobile, align]);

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
        e.stopPropagation();
        e.preventDefault();
        closePicker(true);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, closePicker]);

  const weeks = useMemo(
    () => buildMonthWeeks(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const monthTitle = useMemo(
    () =>
      new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewMonth.year, viewMonth.month],
  );

  const normalizeHour = (raw: string): number => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return 12;
    return Math.max(1, Math.min(12, n));
  };

  const normalizeMinute = (raw: string): number => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(59, n));
  };

  const handleApply = () => {
    const h12 = normalizeHour(hourText);
    const minVal = normalizeMinute(minuteText);
    const h24 = to24Hour(h12, meridiem);
    const [y, m, d] = draftDateIso.split('-').map(Number);
    const nextDate = new Date(y, m - 1, d, h24, minVal, 0, 0);
    const parsedMin = parseLocalDateTime(min);
    const finalDate =
      parsedMin && nextDate.getTime() < parsedMin.getTime()
        ? parsedMin
        : nextDate;
    onChange(toLocalDateTimeValue(finalDate));
    closePicker(true);
  };

  const handleQuickTime = (hour24: number, minute: number) => {
    const { hour12, meridiem: mer } = to12Hour(hour24);
    setHourText(pad2(hour12));
    setMinuteText(pad2(minute));
    setMeridiem(mer);
  };

  const triggerLabel = formatTriggerDisplay(value, placeholder);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => (open ? closePicker(false) : openPicker())}
        className={`kova-dtp-trigger ${open ? 'is-open' : ''} ${className}`}
      >
        <span className="truncate tabular-nums">{triggerLabel}</span>
        <Calendar
          size={15}
          strokeWidth={1.5}
          className="shrink-0 opacity-70"
          aria-hidden="true"
        />
      </button>

      {shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {isMobile && (
              <div
                aria-hidden="true"
                onClick={() => closePicker(false)}
                className={`kova-dp-backdrop fixed inset-0 z-[139] transition-opacity duration-200 touch-none ${
                  isOpen ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
            <div
              ref={popoverRef}
              id={dialogId}
              role="dialog"
              aria-modal={isMobile ? true : undefined}
              aria-label={ariaLabel}
              data-kova-top-modal="true"
              data-origin={align === 'right' ? 'top-right' : 'top-left'}
              className={`kova-dp-popover kova-dtp-popover t-dropdown ${
                isOpen ? 'is-open' : ''
              } ${isClosing ? 'is-closing' : ''} ${isMobile ? 'is-mobile' : ''}`}
            >
              <div className="kova-dp-calendar-card flex flex-col">
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setViewMonth((prev) => addMonths(prev.year, prev.month, -1))
                    }
                    aria-label="Previous month"
                    className="kova-dp-nav-btn inline-flex items-center justify-center w-7 h-7 rounded-[8px] cursor-pointer transition-colors"
                  >
                    <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <span className="kova-dp-month-title text-[14px] font-semibold tracking-[-0.01em] select-none">
                    {monthTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setViewMonth((prev) => addMonths(prev.year, prev.month, 1))
                    }
                    aria-label="Next month"
                    className="kova-dp-nav-btn inline-flex items-center justify-center w-7 h-7 rounded-[8px] cursor-pointer transition-colors"
                  >
                    <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-7 mb-1" role="row">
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

                <div className="flex flex-col gap-1" role="grid" aria-label={monthTitle}>
                  {weeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-cols-7" role="row">
                      {week.map((cell, cIdx) => {
                        if (!cell) {
                          return <div key={`e-${cIdx}`} className="h-[34px]" />;
                        }
                        const isSelected = cell.iso === draftDateIso;
                        const isToday = cell.iso === todayIso;
                        const isDisabled =
                          minDateIso !== null && cell.iso < minDateIso;

                        return (
                          <div
                            key={cell.iso}
                            className="relative h-[34px] flex items-center justify-center"
                            role="gridcell"
                          >
                            <button
                              type="button"
                              disabled={isDisabled}
                              aria-pressed={isSelected}
                              onClick={() => setDraftDateIso(cell.iso)}
                              className={[
                                'kova-dp-day-btn relative w-full h-full flex items-center justify-center text-[13px] font-medium tabular-nums rounded-[8px] cursor-pointer transition-colors',
                                isSelected ? 'is-selected' : '',
                                isToday && !isSelected ? 'is-today' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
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

              <div className="kova-dtp-time-row">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock
                    size={14}
                    strokeWidth={1.6}
                    className="kova-dtp-time-icon shrink-0"
                    aria-hidden="true"
                  />
                  <span className="kova-dtp-time-label text-[12.5px] font-medium">
                    Time
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    value={hourText}
                    onChange={(e) =>
                      setHourText(e.target.value.replace(/\D/g, '').slice(0, 2))
                    }
                    onBlur={() => setHourText(pad2(normalizeHour(hourText)))}
                    aria-label="Hour"
                    className="kova-dtp-time-input"
                  />
                  <span className="kova-dp-dash text-[13px] font-semibold select-none">
                    :
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    value={minuteText}
                    onChange={(e) =>
                      setMinuteText(
                        e.target.value.replace(/\D/g, '').slice(0, 2),
                      )
                    }
                    onBlur={() =>
                      setMinuteText(pad2(normalizeMinute(minuteText)))
                    }
                    aria-label="Minute"
                    className="kova-dtp-time-input"
                  />
                  <div
                    className="kova-dtp-meridiem"
                    role="group"
                    aria-label="AM or PM"
                  >
                    <button
                      type="button"
                      aria-pressed={meridiem === 'AM'}
                      onClick={() => setMeridiem('AM')}
                      className={meridiem === 'AM' ? 'is-active' : ''}
                    >
                      AM
                    </button>
                    <button
                      type="button"
                      aria-pressed={meridiem === 'PM'}
                      onClick={() => setMeridiem('PM')}
                      className={meridiem === 'PM' ? 'is-active' : ''}
                    >
                      PM
                    </button>
                  </div>
                </div>
              </div>

              <div className="kova-dtp-footer">
                {quickTimePreset ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickTime(
                        quickTimePreset.hour24,
                        quickTimePreset.minute,
                      )
                    }
                    className="kova-dtp-quick-btn"
                  >
                    {quickTimePreset.label}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const nowIso = toIsoDate(
                        now.getFullYear(),
                        now.getMonth(),
                        now.getDate(),
                      );
                      setDraftDateIso(
                        minDateIso && nowIso < minDateIso ? minDateIso : nowIso,
                      );
                      setViewMonth({
                        year: now.getFullYear(),
                        month: now.getMonth(),
                      });
                      handleQuickTime(now.getHours(), now.getMinutes());
                    }}
                    className="kova-dtp-quick-btn"
                  >
                    Now
                  </button>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => closePicker(true)}
                    className="kova-dp-cancel-btn"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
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
