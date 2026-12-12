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
import { FigmaIcon } from './FigmaIcon';
import {
  usePresenceTransition,
  type DropdownOrigin,
} from './TransitionPrimitives';

export interface SelectDropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectDropdownProps {
  value: string;
  onChange: (nextValue: string) => void;
  options: SelectDropdownOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  minMenuWidth?: number;
  maxMenuWidth?: number;
}

interface MenuPlacement {
  top: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  openUp: boolean;
  origin: DropdownOrigin;
}

export function SelectDropdown({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  ariaLabel,
  disabled = false,
  required = false,
  className = '',
  menuClassName = '',
  align = 'left',
  minMenuWidth,
  maxMenuWidth = 200,
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [placement, setPlacement] = useState<MenuPlacement>({
    top: 0,
    left: 0,
    minWidth: 160,
    maxWidth: 200,
    maxHeight: 240,
    openUp: false,
    origin: align === 'right' ? 'top-right' : 'top-left',
  });

  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 180);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const computePlacement = useCallback((): MenuPlacement | null => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return null;

    const rect = el.getBoundingClientRect();
    const gap = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minWidth = Math.min(vw - 16, Math.max(rect.width, minMenuWidth ?? 0));
    const maxWidth = Math.min(vw - 16, Math.max(minWidth, maxMenuWidth));
    const spaceBelow = vh - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      120,
      Math.min(248, openUp ? spaceAbove : spaceBelow),
    );
    const estHeight = Math.min(maxHeight, options.length * 36 + 12);

    const top = openUp
      ? Math.max(8, rect.top - gap - estHeight)
      : Math.min(vh - estHeight - 8, rect.bottom + gap);
    const rawLeft = align === 'right' ? rect.right - minWidth : rect.left;
    const left = Math.max(8, Math.min(vw - minWidth - 8, rawLeft));
    const origin: DropdownOrigin = openUp
      ? align === 'right'
        ? 'bottom-right'
        : 'bottom-left'
      : align === 'right'
        ? 'top-right'
        : 'top-left';

    return {
      top,
      left,
      minWidth,
      maxWidth,
      maxHeight,
      openUp,
      origin,
    };
  }, [align, maxMenuWidth, minMenuWidth, options.length]);

  useLayoutEffect(() => {
    if (!open || !shouldRender) return;
    const menuEl = menuRef.current;
    const triggerEl = triggerRef.current;
    if (!menuEl || !triggerEl || typeof window === 'undefined') return;

    const rect = triggerEl.getBoundingClientRect();
    const gap = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuW = menuEl.offsetWidth;
    const menuH = menuEl.offsetHeight;

    const rawLeft = align === 'right' ? rect.right - menuW : rect.left;
    const clampedLeft = Math.max(8, Math.min(vw - menuW - 8, rawLeft));
    const clampedTop = placement.openUp
      ? Math.max(8, rect.top - gap - menuH)
      : Math.max(8, Math.min(vh - menuH - 8, rect.bottom + gap));

    menuEl.style.left = `${clampedLeft}px`;
    menuEl.style.top = `${clampedTop}px`;
  }, [open, shouldRender, align, placement.openUp, options]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    const nextPlacement = computePlacement();
    if (nextPlacement) {
      setPlacement(nextPlacement);
    }
    const initialIdx = options.findIndex(
      (opt) => opt.value === value && !opt.disabled,
    );
    const firstEnabledIdx = options.findIndex((opt) => !opt.disabled);
    setHighlightedIdx(initialIdx >= 0 ? initialIdx : firstEnabledIdx);
    setOpen(true);
  }, [computePlacement, disabled, options, value]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const commitOption = useCallback(
    (opt: SelectDropdownOption) => {
      if (opt.disabled) return;
      onChange(opt.value);
      setOpen(false);
      triggerRef.current?.focus();
    },
    [onChange],
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === 'scroll' &&
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const moveHighlight = useCallback(
    (delta: 1 | -1) => {
      if (options.length === 0) return;
      let idx = highlightedIdx;
      for (let step = 0; step < options.length; step += 1) {
        idx = (idx + delta + options.length) % options.length;
        if (!options[idx].disabled) {
          setHighlightedIdx(idx);
          return;
        }
      }
    },
    [highlightedIdx, options],
  );

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Enter' ||
        e.key === ' '
      ) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeMenu(e.key === 'Escape');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightedIdx(first);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i].disabled) {
          setHighlightedIdx(i);
          break;
        }
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (highlightedIdx >= 0 && options[highlightedIdx]) {
        commitOption(options[highlightedIdx]);
      } else {
        closeMenu(true);
      }
    }
  };

  const displayLabel = selectedOption?.label ?? placeholder;
  const isPlaceholder = !selectedOption;

  return (
    <div className="relative inline-flex min-w-0 max-w-full">
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          disabled={disabled}
          value={value}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}

      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={shouldRender ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        data-open={open ? 'true' : 'false'}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`kova-select-trigger inline-flex w-full items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed ${className}`}
      >
        <span
          className={`truncate ${
            isPlaceholder ? 'text-[#8a8a8a] font-normal' : ''
          }`}
        >
          {displayLabel}
        </span>
        <FigmaIcon
          name="chevron-down"
          className="kova-select-chevron w-3.5 h-3.5 text-[#767676] shrink-0"
        />
      </button>

      {shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            data-origin={placement.origin}
            style={{
              top: `${placement.top}px`,
              left: `${placement.left}px`,
              minWidth: `${placement.minWidth}px`,
              maxWidth: `${placement.maxWidth}px`,
              width: 'max-content',
              maxHeight: `${placement.maxHeight}px`,
            }}
            className={`t-dropdown ${isOpen ? 'is-open' : ''} ${
              isClosing ? 'is-closing' : ''
            } kova-select-menu kova-thin-scrollbar fixed z-[110] p-1.5 overflow-y-auto overscroll-contain flex flex-col gap-0.5 ${menuClassName}`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  data-selected={isSelected ? 'true' : 'false'}
                  data-highlighted={isHighlighted ? 'true' : 'false'}
                  onMouseEnter={() => {
                    if (!opt.disabled) setHighlightedIdx(idx);
                  }}
                  onClick={() => commitOption(opt)}
                  className="kova-select-option w-full px-2.5 py-2 rounded-[8px] text-left text-[12.5px] leading-snug flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span className="whitespace-normal break-words">
                    {opt.label}
                  </span>
                  {isSelected && (
                    <FigmaIcon
                      name="check"
                      className="w-3.5 h-3.5 text-[#ff6e20] shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
