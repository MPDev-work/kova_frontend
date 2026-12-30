import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';

type PresencePhase = 'closed' | 'opening' | 'open' | 'closing';

// eslint-disable-next-line react-refresh/only-export-components
export function usePresenceTransition(open: boolean, closeMs: number) {
  const [phase, setPhase] = useState<PresencePhase>('closed');
  const wasOpenRef = useRef(false);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;

    if (open) {
      wasOpenRef.current = true;
      raf1 = requestAnimationFrame(() => {
        setPhase((prev) => (prev === 'open' ? 'open' : 'opening'));
        raf2 = requestAnimationFrame(() => {
          setPhase('open');
        });
      });
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      timer = window.setTimeout(() => {
        setPhase('closed');
      }, closeMs);
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
    };
  }, [open, closeMs]);

  return {
    shouldRender: open || phase !== 'closed',
    isOpen: open && phase === 'open',
    isClosing: !open && phase !== 'closed',
  };
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLastNonNull<T>(value: T | null): T | null {
  const [cached, setCached] = useState<T | null>(value);

  useEffect(() => {
    if (value === null) return;
    const raf = requestAnimationFrame(() => {
      setCached((prev) => (Object.is(prev, value) ? prev : value));
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return value ?? cached;
}

export type DropdownOrigin =
  | 'top-left'
  | 'top-right'
  | 'top-center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export function TransitionDropdown({
  open,
  origin = 'top-left',
  className = '',
  role = 'menu',
  ariaLabel,
  children,
}: {
  open: boolean;
  origin?: DropdownOrigin;
  className?: string;
  role?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(open, 170);

  if (!shouldRender) return null;

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      data-origin={origin}
      className={`t-dropdown ${isOpen ? 'is-open' : ''} ${
        isClosing ? 'is-closing' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface BurstParticleStyle extends CSSProperties {
  '--px': string;
  '--py': string;
  '--pdur': string;
  '--pdelay': string;
  '--p-end-scale': string;
  '--psize': string;
}

const LIKE_PARTICLES: BurstParticleStyle[] = [
  {
    '--px': '0px',
    '--py': '-19px',
    '--pdur': '540ms',
    '--pdelay': '0ms',
    '--p-end-scale': '0.55',
    '--psize': '1.05',
  },
  {
    '--px': '14px',
    '--py': '-13px',
    '--pdur': '580ms',
    '--pdelay': '25ms',
    '--p-end-scale': '0.5',
    '--psize': '0.9',
  },
  {
    '--px': '19px',
    '--py': '1px',
    '--pdur': '560ms',
    '--pdelay': '15ms',
    '--p-end-scale': '0.6',
    '--psize': '1.1',
  },
  {
    '--px': '13px',
    '--py': '14px',
    '--pdur': '600ms',
    '--pdelay': '35ms',
    '--p-end-scale': '0.45',
    '--psize': '0.85',
  },
  {
    '--px': '-1px',
    '--py': '19px',
    '--pdur': '550ms',
    '--pdelay': '10ms',
    '--p-end-scale': '0.55',
    '--psize': '1.0',
  },
  {
    '--px': '-14px',
    '--py': '13px',
    '--pdur': '590ms',
    '--pdelay': '30ms',
    '--p-end-scale': '0.5',
    '--psize': '0.9',
  },
  {
    '--px': '-19px',
    '--py': '-1px',
    '--pdur': '560ms',
    '--pdelay': '20ms',
    '--p-end-scale': '0.6',
    '--psize': '1.05',
  },
  {
    '--px': '-13px',
    '--py': '-14px',
    '--pdur': '570ms',
    '--pdelay': '5ms',
    '--p-end-scale': '0.5',
    '--psize': '0.95',
  },
];

export function LikeHeartButton({
  liked,
  suppressBurst = false,
  onClick,
  ariaLabel,
  title,
  className = '',
  iconClassName = 'w-4 h-4',
  children,
}: {
  liked: boolean;
  suppressBurst?: boolean;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  title?: string;
  className?: string;
  iconClassName?: string;
  children?: ReactNode;
}) {
  const [bursting, setBursting] = useState(false);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (!liked && !suppressBurst) {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      setBursting(true);
      burstTimerRef.current = window.setTimeout(() => {
        setBursting(false);
        burstTimerRef.current = null;
      }, 620);
    } else {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
        burstTimerRef.current = null;
      }
      setBursting(false);
    }
    onClick(e);
  };

  const isBursting = bursting && liked && !suppressBurst;

  return (
    <button
      type="button"
      data-liked={liked ? 'true' : 'false'}
      aria-pressed={liked}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      onClick={handleClick}
      className={`t-like ${isBursting ? 'is-bursting' : ''} ${className}`}
    >
      <span className="relative inline-flex items-center justify-center">
        <span className="t-like-icon">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className={`t-like-heart ${iconClassName}`}
            aria-hidden="true"
          >
            <path
              d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="t-like-particles" aria-hidden="true">
          {LIKE_PARTICLES.map((style, idx) => (
            <i key={idx} style={style} />
          ))}
        </span>
      </span>
      {children}
    </button>
  );
}

function isDigitChar(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

export function NumberPopIn({
  value,
  className = '',
  ariaLive = 'polite',
}: {
  value: string | number;
  className?: string;
  ariaLive?: 'off' | 'polite' | 'assertive';
}) {
  const str = String(value);
  const [state, setState] = useState<{
    curr: string;
    prev: string | null;
    version: number;
  }>({ curr: str, prev: null, version: 0 });

  if (str !== state.curr) {
    setState({
      curr: str,
      prev: state.curr,
      version: state.version + 1,
    });
  }

  const prevStr = state.prev;
  const currStr = state.curr;
  const isAnimating = prevStr !== null;

  let same = 0;
  if (prevStr !== null) {
    while (
      same < prevStr.length &&
      same < currStr.length &&
      prevStr[same] === currStr[same]
    ) {
      same += 1;
    }
  }

  const digitIndices: number[] = [];
  for (let i = 0; i < currStr.length; i += 1) {
    if (isDigitChar(currStr[i])) {
      digitIndices.push(i);
    }
  }
  const lastDigitIdx =
    digitIndices.length >= 1 ? digitIndices[digitIndices.length - 1] : -1;
  const secondLastDigitIdx =
    digitIndices.length >= 2 ? digitIndices[digitIndices.length - 2] : -1;

  return (
    <span
      className={`t-digit-group ${isAnimating ? 'is-animating' : ''} ${className}`}
      data-value={currStr}
      aria-live={ariaLive}
    >
      <span className="sr-only">{currStr}</span>
      {currStr.split('').map((ch, i) => {
        const displayCh = ch === ' ' ? '\u00A0' : ch;
        if (prevStr === null || i < same || !isDigitChar(ch)) {
          return (
            <span
              key={`same-${i}`}
              className="t-digit"
              data-same=""
              aria-hidden="true"
            >
              {displayCh}
            </span>
          );
        }

        const stagger =
          i === lastDigitIdx ? '2' : i === secondLastDigitIdx ? '1' : undefined;
        const oldCh = prevStr[prevStr.length - (currStr.length - i)];
        const hasOldDigit = oldCh !== undefined && isDigitChar(oldCh);

        return (
          <span
            key={`slot-${state.version}-${i}`}
            className="t-digit-slot"
            data-stagger={stagger}
            aria-hidden="true"
          >
            {hasOldDigit && (
              <span className="t-digit-old" aria-hidden="true">
                {oldCh}
              </span>
            )}
            <span className="t-digit">{displayCh}</span>
          </span>
        );
      })}
    </span>
  );
}

type SkeletonRevealPhase = 'loading' | 'revealing' | 'done';

export function SkeletonReveal({
  loading,
  skeleton,
  children,
  className = '',
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode | (() => ReactNode);
  className?: string;
}) {
  const [phase, setPhase] = useState<SkeletonRevealPhase>(
    loading ? 'loading' : 'done',
  );
  const wasLoadingRef = useRef(loading);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;

    if (loading) {
      wasLoadingRef.current = true;
      raf1 = requestAnimationFrame(() => {
        setPhase('loading');
      });
    } else if (wasLoadingRef.current) {
      wasLoadingRef.current = false;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setPhase('revealing');
          timer = window.setTimeout(() => {
            setPhase('done');
          }, 270);
        });
      });
    }

    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
    };
  }, [loading]);

  const showContent = !loading;
  const showSkeleton = loading || phase !== 'done';
  const isRevealed = !loading && (phase === 'revealing' || phase === 'done');
  const isDone = !loading && phase === 'done';
  const isResetting = loading && phase !== 'loading';
  const skeletonOverlay = !loading && showSkeleton;

  return (
    <div
      className={`t-skel-stack ${isRevealed ? 'is-revealed' : ''} ${
        isDone ? 'is-done' : ''
      } ${isResetting ? 'is-resetting' : ''} ${className}`}
    >
      {showSkeleton && (
        <div
          className={`t-skel-stack-skeleton ${skeletonOverlay ? 'is-overlay' : ''}`}
          aria-hidden={!loading || undefined}
        >
          {skeleton}
        </div>
      )}
      {showContent && (
        <div className="t-skel-stack-content">
          {typeof children === 'function' ? children() : children}
        </div>
      )}
    </div>
  );
}

export interface SlidingTabItem<T extends string = string> {
  value: T;
  label: ReactNode;
}

export function SlidingTabs<T extends string = string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  tabs: SlidingTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const pillRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const moveTo = (idx: number, animate: boolean) => {
      const tab = tabRefs.current[idx];
      const pill = pillRef.current;
      if (!tab || !pill) return;
      const left = tab.offsetLeft;
      const width = tab.offsetWidth;
      if (!animate) {
        const prev = pill.style.transition;
        pill.style.transition = 'none';
        pill.style.transform = `translateX(${left}px)`;
        pill.style.width = `${width}px`;
        void pill.offsetWidth;
        pill.style.transition = prev;
      } else {
        pill.style.transform = `translateX(${left}px)`;
        pill.style.width = `${width}px`;
      }
    };

    const activeIdx = tabs.findIndex((t) => t.value === value);
    if (activeIdx < 0) return;

    const animate = hasMountedRef.current;
    hasMountedRef.current = true;
    const raf = window.requestAnimationFrame(() => moveTo(activeIdx, animate));
    const onResize = () => moveTo(activeIdx, false);
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [tabs, value]);

  return (
    <div className={`t-tabs ${className}`} role="tablist" aria-label={ariaLabel}>
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {tabs.map((tab, i) => (
        <button
          key={tab.value}
          ref={(el) => {
            tabRefs.current[i] = el;
          }}
          type="button"
          className="t-tab"
          role="tab"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
