import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { FigmaIcon } from './FigmaIcon';
import { usePresenceTransition } from './TransitionPrimitives';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const EXIT_DURATION_MS = 180;

function measureHeaderBottom(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 0;
  }
  const header = document.querySelector<HTMLElement>(
    'header[data-kova-header="true"]',
  );
  if (!header) return 0;
  return Math.max(0, Math.round(header.getBoundingClientRect().bottom));
}

interface RightSlideModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  hideHeader?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
  panelRadiusClass?: string;
  disableSwipe?: boolean;
  bodyClassName?: string;
  ariaLabel?: string;
}

function hasHorizontalScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement | null,
): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 2 &&
      node.scrollLeft > 0
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function RightSlideModal({
  open,
  onClose,
  title,
  subtitle,
  headerLeft,
  headerRight,
  hideHeader = false,
  children,
  footer,
  widthClass = 'w-[calc(100vw-16px)] max-w-[440px]',
  panelRadiusClass = 'rounded-l-[24px] border-l border-[#ececec]',
  disableSwipe = false,
  bodyClassName = 'p-3',
  ariaLabel,
}: RightSlideModalProps) {
  const { shouldRender, isOpen } = usePresenceTransition(
    open,
    EXIT_DURATION_MS,
  );
  const [topOffset, setTopOffset] = useState<number>(() =>
    measureHeaderBottom(),
  );
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [dragPanelWidth, setDragPanelWidth] = useState(440);
  const [isDragging, setIsDragging] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    time: number;
    axis: 'horizontal' | 'vertical' | null;
    blocked: boolean;
  } | null>(null);

  useBodyScrollLock(shouldRender);

  useEffect(() => {
    if (!shouldRender) return;
    const syncOffset = () => {
      setTopOffset(measureHeaderBottom());
    };
    const raf = window.requestAnimationFrame(syncOffset);
    window.addEventListener('resize', syncOffset);
    window.addEventListener('scroll', syncOffset, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncOffset);
      window.removeEventListener('scroll', syncOffset);
    };
  }, [shouldRender]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setIsDragging(false);
      setDragOffsetX(0);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        document.getElementById('kova-confirm-delete-title') ||
        document.querySelector('[data-khqr-modal="true"]') ||
        document.querySelector('[data-kova-modal="true"]')
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (disableSwipe || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const blocked = hasHorizontalScrollableAncestor(
      e.target,
      panelRef.current,
    );
    if (panelRef.current?.offsetWidth) {
      setDragPanelWidth(panelRef.current.offsetWidth);
    }
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: performance.now(),
      axis: null,
      blocked,
    };
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (!start || start.blocked || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (start.axis === null) {
      if (Math.hypot(dx, dy) < 10) return;
      if (dx > 0 && dx > Math.abs(dy) * 1.25) {
        start.axis = 'horizontal';
        setIsDragging(true);
      } else {
        start.axis = 'vertical';
        return;
      }
    }

    if (start.axis === 'horizontal') {
      setDragOffsetX(Math.max(0, dx));
    }
  };

  const finishSwipe = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.axis !== 'horizontal') return;

    const elapsed = Math.max(1, performance.now() - start.time);
    const velocity = dragOffsetX / elapsed;
    const panelWidth = panelRef.current?.offsetWidth || 400;
    const shouldClose =
      dragOffsetX > Math.min(110, panelWidth * 0.28) ||
      (dragOffsetX > 36 && velocity > 0.45);

    setIsDragging(false);
    if (shouldClose) {
      setDragOffsetX(0);
      onClose();
    } else {
      setDragOffsetX(0);
    }
  };

  if (!shouldRender || typeof document === 'undefined') return null;

  const dragBackdropOpacity = isDragging
    ? Math.max(0, 1 - dragOffsetX / dragPanelWidth)
    : undefined;

  return createPortal(
    <div
      style={{ top: `${topOffset}px` }}
      className={`fixed inset-x-0 bottom-0 z-[45] flex justify-end overflow-hidden ${
        !open ? 'pointer-events-none' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title || 'Panel'}
    >
      <div
        role="presentation"
        onClick={onClose}
        style={
          dragBackdropOpacity !== undefined
            ? { opacity: dragBackdropOpacity }
            : undefined
        }
        className={`absolute inset-0 bg-black/45 backdrop-blur-[3px] touch-none ${
          isDragging
            ? 'transition-none'
            : `t-panel-backdrop ${isOpen ? 'is-open' : ''}`
        }`}
      />

      <div
        ref={panelRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={finishSwipe}
        onTouchCancel={finishSwipe}
        style={
          isDragging
            ? { transform: `translate3d(${dragOffsetX}px, 0, 0)` }
            : undefined
        }
        className={`relative z-10 h-full ${widthClass} bg-[#f5f5f5] ${panelRadiusClass} shadow-[-16px_0_48px_rgba(0,0,0,0.18)] flex flex-col overflow-hidden will-change-transform ${
          isDragging
            ? 'transition-none'
            : `t-panel-drawer ${isOpen ? 'is-open' : ''}`
        }`}
      >
        {!hideHeader && (
          <div className="bg-white px-4 py-3.5 border-b border-[#ececec] flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {headerLeft}
              <div className="min-w-0">
                {title && (
                  <h2 className="text-[18px] font-bold text-black leading-snug truncate">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-[12px] text-[#767676] mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerRight}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close panel"
                className="w-8 h-8 rounded-full bg-[#f4f4f4] hover:bg-[#ffefe6] hover:text-[#ff6e20] text-[#555555] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <FigmaIcon name="x" className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 bg-white border-t border-[#ececec] pb-[env(safe-area-inset-bottom)]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
