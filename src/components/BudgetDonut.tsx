import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/* ══ Budget donut ═══════════════════════════════════════════
   A month's budget as a ring of soft slices, one a category. Tap one
   and it comes forward, the others step back, and the figure in the
   middle rolls to what that category costs. Tap it again, or the
   hole, and it settles back.

   ── TWO VIEWS, ONE RING ───────────────────────────────────
   Flat is the ring seen from straight above; 3D is the same ring lying
   on the table with walls under it. `t` is how far it has tipped over,
   and everything in between is drawn, so a change of view is the ring
   itself going over: it leans back, widens and turns once round, and
   its slices rise out of the table one after another. Going back they
   sink first and the ring stands up.

   ── DRAWN, NOT 3D ──────────────────────────────────────────
   Plain SVG. A point at angle a, radius r and height z sits at
   (r cos, r sin × tilt − z). A wall is the stretch of a slice's
   outline that faces you, pulled down to the table. Walls first, far
   to near, then the tops, and the lifted slice last of all.

   ── SPRINGS ────────────────────────────────────────────────
   Each slice has a lift, a hover, a drop and a rise, all integrated
   here on one rAF that only runs while something is moving. Lift is
   slightly under-damped, so a slice comes out a touch past its mark
   and settles, the way a thing picked up does.

   ── SOUND ──────────────────────────────────────────────────
   A soft low pat as a slice lifts, pitched by its place on the ring;
   a lower, quieter dab as it settles back; a faint lift as the
   pointer crosses a slice; a soft sweep as the ring goes over. */

export type BudgetDonutView = '3D' | 'Flat';

export interface BudgetDonutItem {
  id?: string;
  name: string;
  amount: number;
  hue: string;
  valueText?: string;
  percent?: number;
}

export interface BudgetDonutProps {
  datasetKey?: string;
  title?: string;
  subtitle?: string;
  items?: BudgetDonutItem[];
  totalText?: string;
  totalCaption?: string;
  emptyLabel?: string;
  tone?: 'Colour' | 'Mono';
  depth?: number;
  hole?: number;
  fluid?: boolean;
  view?: BudgetDonutView;
  onViewChange?: (next: BudgetDonutView) => void;
  headerExtra?: ReactNode;
  className?: string;
}

const CATS: BudgetDonutItem[] = [
  { name: 'Housing', amount: 144, hue: '#3d7bff' },
  { name: 'Food', amount: 61, hue: '#c86ff0' },
  { name: 'Transport', amount: 29, hue: '#ffb224' },
  { name: 'Fun', amount: 32, hue: '#34c759' },
  { name: 'Savings', amount: 93, hue: '#38bdf8' },
];
const MONO = [100, 72, 54, 38, 24]; /* ink steps for Mono */

const W = 360;
const PLOT = 320; /* the card's inner width */
const VIEWS = ['3D', 'Flat'] as const;
const H = 204; /* the drawing's height, the same in both styles */
const CX = PLOT / 2;
const CY = H / 2; /* and where the figure sits in both */
/* each pair is [Flat, 3D] */
const BIG = [92, 130] as const; /* outer radius */
const TILT = [1, 0.6] as const; /* 1 is straight down */
const ROUND = [8, 10] as const; /* a slice's corners */
const GAP = 5; /* air between two slices */
const SWELL = 7; /* Flat: how far a picked slice grows outward */
const LIFT_OUT = 16; /* 3D: how far it moves out along its middle */
const LIFT_UP = 12; /* and how far up at the back; a slice at the front only comes
   forward, or the two would cancel and it would hardly move */
const DROP = 46; /* 3D: px the slices fall from on first view */
const mix = (p: readonly [number, number], t: number) =>
  p[0] + (p[1] - p[0]) * t;

const fmt = (n: number) => `$${n.toLocaleString('en-US')}`;

const rad = (a: number) => ((a - 90) * Math.PI) / 180;
type Pt = [number, number];

/* a slice from above, clockwise. Each corner is a small circle touching
   both the arc and the cut */
function outline(
  a0: number,
  a1: number,
  ri: number,
  ro: number,
  c: number,
): Pt[] {
  const riEff = Math.max(4, ri);
  const roEff = Math.max(riEff + 4, ro);
  const sweepRad = Math.max(0.04, ((a1 - a0) * Math.PI) / 180);
  const half = sweepRad / 2;
  const sinLimit = Math.sin(Math.min(Math.PI / 2 - 0.01, half * 0.94));
  const gapEff = Math.min(GAP, Math.max(0, riEff * sinLimit * 1.4));
  const maxCornerForArc =
    sinLimit < 0.99
      ? (riEff * sinLimit - gapEff / 2) / (1 - sinLimit)
      : (roEff - riEff) / 2;
  const cEff = Math.max(
    0.5,
    Math.min(c, (roEff - riEff) / 2 - 0.5, maxCornerForArc),
  );
  const off = gapEff / 2 + cEff;
  const out: Pt[] = [];
  const bend = (
    x: number,
    y: number,
    rr: number,
    from: number,
    to: number,
    n: number,
  ) => {
    for (let k = 0; k <= n; k++) {
      const t = from + ((to - from) * k) / n;
      out.push([x + rr * Math.cos(t), y + rr * Math.sin(t)]);
    }
  };
  const A = rad(a0),
    B = rad(a1),
    Q = Math.PI / 2;
  const go = Math.asin(Math.min(0.999, off / Math.max(1, roEff - cEff)));
  const gi = Math.asin(Math.min(0.999, off / Math.max(1, riEff + cEff)));
  const at = (t: number, rr: number): Pt => [
    rr * Math.cos(t),
    rr * Math.sin(t),
  ];
  const arcSteps = Math.max(2, Math.ceil((a1 - a0) / 3));
  bend(...at(A + go, roEff - cEff), cEff, A - Q, A + go, 6);
  bend(0, 0, roEff, A + go, B - go, arcSteps);
  bend(...at(B - go, roEff - cEff), cEff, B - go, B + Q, 6);
  bend(...at(B - gi, riEff + cEff), cEff, B + Q, B - gi + Math.PI, 6);
  bend(0, 0, riEff, B - gi, A + gi, arcSteps);
  bend(...at(A + gi, riEff + cEff), cEff, A + gi - Math.PI, A - Q, 6);
  /* where two bends meet the point is there twice, which would cut a wall in two */
  return out.filter((p, k) => {
    const q = out[(k + 1) % out.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4;
  });
}

function circleOutline(r: number, segments = 120): Pt[] {
  const rr = Math.max(4, r);
  const pts: Pt[] = [];
  for (let k = 0; k < segments; k++) {
    const a = (k / segments) * Math.PI * 2 - Math.PI / 2;
    pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  return pts;
}

/* the stretches of an outline that face you: the ones running right to left */
function facing(pts: Pt[]): Pt[][] {
  const n = pts.length,
    runs: Pt[][] = [];
  const near = pts.map((p, k) => pts[(k + 1) % n][0] < p[0] - 1e-6);
  const start = near.findIndex((v, k) => v && !near[(k + n - 1) % n]);
  for (let k = 0; k < n && start >= 0; k++) {
    const j = (start + k) % n;
    if (!near[j]) continue;
    if (!near[(j + n - 1) % n]) runs.push([pts[j]]);
    runs[runs.length - 1].push(pts[(j + 1) % n]);
  }
  return runs;
}
const line = (pts: Pt[]) =>
  pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ');

/* a spring per value, integrated by hand so one loop moves them all */
type Spring = { x: number; v: number; to: number };
const settle = (s: Spring) =>
  Math.abs(s.x - s.to) < 0.001 && Math.abs(s.v) < 0.001;

type AnimSnap = {
  t: number;
  lift: number[];
  hov: number[];
  drop: number[];
  rise: number[];
  top: number | null;
};

function makeSprings(count: number, initial: number): Spring[] {
  return Array.from({ length: count }, () => ({
    x: initial,
    v: 0,
    to: initial,
  }));
}

function resizeSprings(prev: Spring[], count: number, fill: number): Spring[] {
  if (prev.length === count) return prev;
  return Array.from(
    { length: count },
    (_, i) => prev[i] ?? { x: fill, v: 0, to: fill },
  );
}

function computeSpans(
  items: BudgetDonutItem[],
): Map<number, readonly [number, number]> {
  const map = new Map<number, readonly [number, number]>();
  const positive = items
    .map((item, itemIdx) => ({ amount: Math.max(0, item.amount), itemIdx }))
    .filter((entry) => entry.amount > 0);
  const positiveTotal = positive.reduce((sum, entry) => sum + entry.amount, 0);
  if (positive.length === 0 || positiveTotal <= 0) return map;

  const rawSweeps = positive.map((entry) => (entry.amount / positiveTotal) * 360);
  const minDeg = positive.length > 1 ? Math.min(22, 360 / positive.length) : 360;
  const smallTotal = rawSweeps.reduce(
    (sum, d) => (d < minDeg ? sum + minDeg : sum),
    0,
  );
  const largeRawTotal = rawSweeps.reduce(
    (sum, d) => (d >= minDeg ? sum + d : sum),
    0,
  );
  const remainingDeg = Math.max(0, 360 - smallTotal);

  let cursor = 0;
  positive.forEach((entry, idx) => {
    const raw = rawSweeps[idx];
    const sweep =
      raw < minDeg
        ? minDeg
        : largeRawTotal > 0
          ? (raw / largeRawTotal) * remainingDeg
          : 360 / positive.length;
    map.set(entry.itemIdx, [cursor, cursor + sweep] as const);
    cursor += sweep;
  });
  return map;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function Figure({ v, up }: { v: string; up: boolean }) {
  return (
    <span className="bdg-roll" aria-hidden="true">
      {v.split('').map((c, i) => (
        <span key={`${v.length - i}`} className="bdg-wheel">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={c}
              className="bdg-digit"
              initial={{
                y: up ? '0.3em' : '-0.3em',
                opacity: 0,
                filter: 'blur(3px)',
              }}
              animate={{ y: '0em', opacity: 1, filter: 'blur(0px)' }}
              exit={{
                opacity: 0,
                filter: 'blur(3px)',
                transition: { duration: 0.14 },
              }}
              transition={{
                duration: 0.45,
                ease: [0.34, 1.45, 0.64, 1],
                delay: i * 0.03,
              }}
            >
              {c === ' ' ? '\u00A0' : c}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

export function BudgetDonut({
  datasetKey = 'default',
  title = 'Budget',
  subtitle,
  items,
  totalText,
  totalCaption,
  emptyLabel,
  tone = 'Colour',
  depth = 24,
  hole = 68,
  fluid = false,
  view: controlledView,
  onViewChange,
  headerExtra,
  className = '',
}: BudgetDonutProps) {
  const activeItems = items ?? CATS;
  const itemCount = activeItems.length;
  const total = useMemo(
    () => activeItems.reduce((s, c) => s + Math.max(0, c.amount), 0),
    [activeItems],
  );
  /* the slices' angles, clockwise from the top */
  const spans = useMemo(() => computeSpans(activeItems), [activeItems]);
  const positiveCount = spans.size;

  const root = useRef<HTMLDivElement>(null);
  const [selState, setSelState] = useState<{
    key: string;
    idx: number | null;
    prevIdx: number | null;
  }>({ key: datasetKey, idx: null, prevIdx: null });
  const [hotState, setHotState] = useState<{
    key: string;
    idx: number | null;
  }>({ key: datasetKey, idx: null });

  const uid = useId();
  const [internalView, setInternalView] = useState<BudgetDonutView>('3D');
  const view = controlledView ?? internalView;
  const solid = view === '3D';
  const setView = (next: BudgetDonutView) => {
    if (onViewChange) onViewChange(next);
    else setInternalView(next);
  };

  /* the slice drawn last: the lifted one, and still the one coming down
     until another is lifted, so it never sinks under its neighbours
     on the way back into the ring */
  const top = useRef<number | null>(null);
  const lift = useRef<Spring[]>(makeSprings(itemCount, 0));
  const hov = useRef<Spring[]>(makeSprings(itemCount, 0));
  const drop = useRef<Spring[]>(makeSprings(itemCount, 1));
  const tip = useRef<Spring>({ x: solid ? 1 : 0, v: 0, to: solid ? 1 : 0 });
  const rise = useRef<Spring[]>(makeSprings(itemCount, solid ? 1 : 0));
  const raf = useRef(0);
  const inView = useRef(false);
  const entered = useRef(false);
  const solidRef = useRef(solid);
  const prevDatasetKey = useRef(datasetKey);

  const [snap, setSnap] = useState<AnimSnap>(() => ({
    t: solid ? 1 : 0,
    lift: Array(itemCount).fill(0),
    hov: Array(itemCount).fill(0),
    drop: Array(itemCount).fill(1),
    rise: Array(itemCount).fill(solid ? 1 : 0),
    top: null,
  }));

  const kick = useCallback(() => {
    if (raf.current) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
      last = now;
      let moving = false;
      const run = (s: Spring, k: number, c: number) => {
        /* two half steps keep a stiff spring stable at 30fps */
        for (let n = 0; n < 2; n++) {
          const a = -k * (s.x - s.to) - c * s.v;
          s.v += a * (dt / 2);
          s.x += s.v * (dt / 2);
        }
        if (settle(s)) {
          s.x = s.to;
          s.v = 0;
        } else {
          moving = true;
        }
      };
      lift.current.forEach((s) => run(s, 320, 22)); /* zeta 0.61: up a touch past, settles */
      hov.current.forEach((s) => run(s, 500, 40));
      drop.current.forEach((s) => run(s, 260, 20));
      run(tip.current, 40, 12.6); /* critically damped: a ring tipping past flat would look broken */
      rise.current.forEach((s) => run(s, 190, 17));
      setSnap({
        t: tip.current.x,
        lift: lift.current.map((s) => s.x),
        hov: hov.current.map((s) => s.x),
        drop: drop.current.map((s) => s.x),
        rise: rise.current.map((s) => s.x),
        top: top.current,
      });
      raf.current = moving ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  /* StrictMode-safe rAF cleanup: cancel and reset raf.current so mount #2 restarts cleanly */
  useEffect(() => {
    return () => {
      if (raf.current) {
        cancelAnimationFrame(raf.current);
        raf.current = 0;
      }
    };
  }, []);

  /* first view: the slices fall into the ring one after another */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const timers: number[] = [];

    const startEntrance = () => {
      inView.current = true;
      if (entered.current) return;
      const len = drop.current.length;
      if (prefersReducedMotion() || len === 0) {
        drop.current.forEach((s) => {
          s.x = s.to = 0;
          s.v = 0;
        });
        entered.current = true;
        kick();
        return;
      }
      const lastIdx = len - 1;
      for (let i = 0; i < len; i++) {
        timers.push(
          window.setTimeout(() => {
            if (drop.current[i]) {
              drop.current[i].to = 0;
              kick();
            }
            if (i === lastIdx) {
              entered.current = true;
            }
          }, 120 + i * 90),
        );
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      startEntrance();
      return () => {
        timers.forEach(clearTimeout);
        if (!entered.current) {
          inView.current = false;
        }
      };
    }

    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      startEntrance();
    });
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
      if (!entered.current) {
        inView.current = false;
      }
    };
  }, [kick]);

  /* dataset / item-count sync without unmounting or depending on `solid` */
  useEffect(() => {
    const datasetChanged = prevDatasetKey.current !== datasetKey;
    prevDatasetKey.current = datasetKey;
    const fillRise = solidRef.current ? 1 : 0;
    const fillDrop = inView.current && !datasetChanged ? 0 : 1;
    lift.current = resizeSprings(lift.current, itemCount, 0);
    hov.current = resizeSprings(hov.current, itemCount, 0);
    drop.current = resizeSprings(drop.current, itemCount, fillDrop);
    rise.current = resizeSprings(rise.current, itemCount, fillRise);

    if (top.current !== null && top.current >= itemCount) {
      top.current = null;
    }

    if (datasetChanged) {
      top.current = null;
      lift.current.forEach((s) => {
        s.to = 0;
      });
      hov.current.forEach((s) => {
        s.to = 0;
      });
      if (inView.current) {
        const reduced = prefersReducedMotion();
        drop.current.forEach((s) => {
          s.x = reduced ? 0 : 0.38;
          s.v = 0;
          s.to = 0;
        });
      }
    } else if (inView.current) {
      drop.current.forEach((s) => {
        s.to = 0;
      });
    }

    kick();
  }, [datasetKey, itemCount, kick]);

  /* a change of view: over it goes, and the slices rise once it is on
     its way down; standing up, they sink first */
  useEffect(() => {
    solidRef.current = solid;
    const to = solid ? 1 : 0;
    if (tip.current.to === to && rise.current.every((s) => s.to === to)) {
      return;
    }
    if (prefersReducedMotion()) {
      [tip.current, ...rise.current].forEach((s) => {
        s.x = s.to = to;
        s.v = 0;
      });
      kick();
      return;
    }
    const timers = rise.current.map((_, i) =>
      window.setTimeout(() => {
        if (rise.current[i]) {
          rise.current[i].to = to;
          kick();
        }
      }, solid ? 340 + i * 80 : i * 30),
    );
    timers.push(
      window.setTimeout(() => {
        tip.current.to = to;
        kick();
      }, solid ? 0 : 120),
    );
    return () => timers.forEach(clearTimeout);
  }, [solid, kick]);

  const activeSel =
    selState.key === datasetKey &&
    selState.idx !== null &&
    selState.idx < itemCount
      ? selState.idx
      : null;
  const prevSel = selState.key === datasetKey ? selState.prevIdx : null;
  const activeHot = hotState.key === datasetKey ? hotState.idx : null;

  const pick = (i: number | null) => {
    const next = i === activeSel ? null : i;
    lift.current.forEach((s, k) => {
      s.to = k === next ? 1 : 0;
    });
    if (next !== null) {
      top.current = next;
    }
    setSelState({ key: datasetKey, idx: next, prevIdx: activeSel });
    kick();
  };

  const point = (i: number | null) => {
    if (i === activeHot) return;
    hov.current.forEach((s, k) => {
      s.to = k === i ? 1 : 0;
    });
    setHotState({ key: datasetKey, idx: i });
    kick();
  };

  const t = snap.t;
  const tilt = mix(TILT, t),
    big = mix(BIG, t),
    table = CY + (depth / 2) * t;

  const itemPct = (item: BudgetDonutItem) =>
    item.percent !== undefined
      ? item.percent
      : total > 0
        ? Math.round((Math.max(0, item.amount) / total) * 100)
        : 0;

  /* one slice as it is this frame: its top, and the walls under it */
  const slice = (i: number) => {
    const span = spans.get(i);
    if (!span) return null;
    const [s0, s1] = span,
      turn = 360 * t,
      m = rad((s0 + s1) / 2 + turn);
    const L = snap.lift[i] ?? 0;
    const up = (snap.hov[i] ?? 0) * (1 - Math.min(1, Math.max(0, L)));
    const d = snap.drop[i] ?? 0;
    const rFactor = snap.rise[i] ?? (solid ? 1 : 0);
    const tall = Math.max(0, depth * rFactor);

    if (positiveCount === 1) {
      const ox = CX;
      const oy = table - (L * LIFT_UP + up * 3 + d * DROP) * t;
      const at = (z: number) => ([x, y]: Pt): Pt => [ox + x, oy + y * tilt - z];
      const ro = big + (L * SWELL + up * 2 - d * 14) * (1 - t);
      const ri = Math.max(4, (big * hole) / 100 - d * 14 * (1 - t));
      const outerPts = circleOutline(ro);
      const innerPts = circleOutline(ri);
      const innerWalls = tall < 0.3 ? [] : facing(innerPts.slice().reverse());
      const outerWalls = tall < 0.3 ? [] : facing(outerPts);
      return {
        top: `M ${line(outerPts.map(at(tall)))} Z M ${line(innerPts.slice().reverse().map(at(tall)))} Z`,
        evenOdd: true,
        walls: [...innerWalls, ...outerWalls].map((run) => ({
          d: `M ${line(run.map(at(tall + 0.5)))} L ${line([...run].reverse().map(at(0)))} Z`,
          y: run.reduce((sum, p) => sum + p[1], 0) / run.length,
        })),
      };
    }

    const ox = CX + Math.cos(m) * L * LIFT_OUT * t;
    const oy =
      table +
      Math.sin(m) * L * LIFT_OUT * t * tilt -
      (L * LIFT_UP * (1 - Math.max(0, Math.sin(m))) + up * 3 + d * DROP) * t;
    const at = (z: number) => ([x, y]: Pt): Pt => [ox + x, oy + y * tilt - z];
    const ro = big + (L * SWELL + up * 2 - d * 14) * (1 - t);
    const pts = outline(
      s0 + turn,
      s1 + turn,
      (big * hole) / 100 - d * 14 * (1 - t),
      ro,
      mix(ROUND, t),
    );
    return {
      top: `M ${line(pts.map(at(tall)))} Z`,
      evenOdd: false,
      walls:
        tall < 0.3
          ? []
          : facing(pts).map((run) => ({
              d: `M ${line(run.map(at(tall + 0.5)))} L ${line([...run].reverse().map(at(0)))} Z`,
              y: run.reduce((sum, p) => sum + p[1], 0) / run.length,
            })),
    };
  };

  const emptyRing = (() => {
    if (positiveCount > 0) return null;
    const tall = Math.max(0, depth * t);
    const ro = big;
    const ri = Math.max(4, (big * hole) / 100);
    const outerPts = circleOutline(ro);
    const innerPts = circleOutline(ri);
    const at = (z: number) => ([x, y]: Pt): Pt => [
      CX + x,
      table + y * tilt - z,
    ];
    const wallRuns =
      tall < 0.3
        ? []
        : [...facing(innerPts.slice().reverse()), ...facing(outerPts)];
    return {
      top: `M ${line(outerPts.map(at(tall)))} Z M ${line(innerPts.slice().reverse().map(at(tall)))} Z`,
      walls: wallRuns.map((run) => ({
        d: `M ${line(run.map(at(tall + 0.5)))} L ${line([...run].reverse().map(at(0)))} Z`,
        y: run.reduce((sum, p) => sum + p[1], 0) / run.length,
      })),
    };
  })();

  const colour = (i: number) =>
    tone === 'Mono'
      ? `color-mix(in srgb, var(--on) ${MONO[i % MONO.length]}%, var(--sl))`
      : activeItems[i].hue;

  const drawableIndices = activeItems
    .map((_, i) => i)
    .filter((i) => spans.has(i));
  const all = activeItems.map((_, i) => slice(i));
  /* nearly home, it goes back to its own place in the order */
  const last =
    snap.top !== null &&
    spans.has(snap.top) &&
    (snap.lift[snap.top] ?? 0) > 0.08
      ? snap.top
      : null;
  const rest = drawableIndices.filter((i) => i !== last);
  const walls = rest
    .flatMap((i) => (all[i]?.walls ?? []).map((w, k) => ({ ...w, i, k })))
    .sort((a, b) => a.y - b.y);

  const sliceStyle = (i: number) => ({
    ['--c' as string]: colour(i),
    opacity: Math.min(1, Math.max(0, 1 - (snap.drop[i] ?? 0)) ** 2),
  });
  const sliceDim = (i: number) =>
    (activeSel !== null && activeSel !== i) || undefined;

  const selectedItem = activeSel !== null ? activeItems[activeSel] : null;
  const shownText = selectedItem
    ? (selectedItem.valueText ?? fmt(selectedItem.amount))
    : (totalText ?? fmt(total));
  const shownCaption = selectedItem
    ? subtitle || totalCaption || selectedItem.valueText
      ? `${selectedItem.name} · ${itemPct(selectedItem)}%`
      : null
    : positiveCount === 0
      ? (emptyLabel ?? totalCaption ?? null)
      : (totalCaption ?? null);
  const figSizeClass =
    shownText.length > 8
      ? 'bdg-fig--sm'
      : shownText.length > 6
        ? 'bdg-fig--md'
        : shownText.length > 4
          ? 'bdg-fig--lg'
          : '';
  const up = activeSel === null ? prevSel !== null : true;

  const viewToggle = (
    <div className="bdg-seg" role="radiogroup" aria-label="View">
      {VIEWS.map((x) => (
        <button
          key={x}
          type="button"
          role="radio"
          aria-checked={view === x}
          className="bdg-seg-opt"
          onClick={() => setView(x)}
        >
          {view === x && (
            <motion.span
              layoutId={`${uid}-thumb`}
              className="bdg-seg-thumb"
              transition={{ type: 'spring', stiffness: 380, damping: 39 }}
            />
          )}
          <span className="bdg-seg-text">{x}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      className={`bdg ${fluid ? 'bdg--fluid' : ''} ${className}`.trim()}
      ref={root}
      style={fluid ? undefined : { width: W }}
      data-tone={tone === 'Mono' ? 'mono' : 'colour'}
    >
      {headerExtra ? (
        <div>
          <div className="bdg-head bdg-head--stacked">
            <div className="bdg-head-copy">
              <h3 className="bdg-title">{title}</h3>
              {subtitle && <p className="bdg-sub">{subtitle}</p>}
            </div>
          </div>
          <div className="bdg-controls">
            {headerExtra}
            {viewToggle}
          </div>
        </div>
      ) : (
        <div className="bdg-head">
          <div className="bdg-head-copy">
            <h3 className="bdg-title">{title}</h3>
            {subtitle && <p className="bdg-sub">{subtitle}</p>}
          </div>
          {viewToggle}
        </div>
      )}

      <div
        className="bdg-plot"
        onPointerLeave={() => point(null)}
        onClick={() => activeSel !== null && pick(null)}
      >
        <div className="bdg-stage">
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${PLOT} ${H}`}
            aria-hidden
          >
            {emptyRing ? (
              <g>
                {emptyRing.walls
                  .sort((a, b) => a.y - b.y)
                  .map((w, k) => (
                    <path key={`ew${k}`} className="bdg-empty-wall" d={w.d} />
                  ))}
                <path
                  className="bdg-empty-top"
                  d={emptyRing.top}
                  fillRule="evenodd"
                />
              </g>
            ) : (
              <>
                {walls.map(({ i, k, d }) => (
                  <path
                    key={`w${i}${k}`}
                    className="bdg-wall"
                    d={d}
                    style={sliceStyle(i)}
                    data-dim={sliceDim(i)}
                    onPointerEnter={() => point(i)}
                    onClick={(e) => {
                      e.stopPropagation();
                      pick(i);
                    }}
                  />
                ))}
                {rest.map((i) => {
                  const s = all[i];
                  if (!s) return null;
                  return (
                    <path
                      key={`t${i}`}
                      className="bdg-top"
                      d={s.top}
                      fillRule={s.evenOdd ? 'evenodd' : undefined}
                      style={sliceStyle(i)}
                      data-dim={sliceDim(i)}
                      onPointerEnter={() => point(i)}
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(i);
                      }}
                    />
                  );
                })}
                {last !== null && all[last] && (
                  <g>
                    {all[last].walls.map((w, k) => (
                      <path
                        key={k}
                        className="bdg-wall"
                        d={w.d}
                        style={sliceStyle(last)}
                        data-dim={sliceDim(last)}
                        onPointerEnter={() => point(last)}
                        onClick={(e) => {
                          e.stopPropagation();
                          pick(last);
                        }}
                      />
                    ))}
                    <path
                      className="bdg-top"
                      d={all[last].top}
                      fillRule={all[last].evenOdd ? 'evenodd' : undefined}
                      style={sliceStyle(last)}
                      data-dim={sliceDim(last)}
                      onPointerEnter={() => point(last)}
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(last);
                      }}
                    />
                  </g>
                )}
              </>
            )}
          </svg>

          <div className="bdg-mid">
            <span
              className={`bdg-fig ${figSizeClass}`.trim()}
              role="img"
              aria-label={
                selectedItem
                  ? `${selectedItem.name} ${shownText}`
                  : `Total ${shownText}`
              }
            >
              <Figure v={shownText} up={up} />
            </span>
            {shownCaption && (
              <span className="bdg-caption">{shownCaption}</span>
            )}
          </div>
        </div>
      </div>

      <div className="bdg-keys" role="radiogroup" aria-label="Category">
        {activeItems.length === 0 ? (
          <p
            className="text-[12.5px] py-1.5 text-center w-full"
            style={{ color: 'var(--mute)' }}
          >
            {emptyLabel ?? 'No data available for this period.'}
          </p>
        ) : (
          activeItems.map((c, i) => (
            <button
              key={c.id ?? `${c.name}-${i}`}
              type="button"
              role="radio"
              aria-checked={activeSel === i}
              className="bdg-key"
              data-dim={(activeSel !== null && activeSel !== i) || undefined}
              style={{ ['--c' as string]: colour(i) }}
              onClick={() => pick(i)}
              onPointerEnter={() => point(i)}
              onPointerLeave={() => point(null)}
            >
              <span className="bdg-dot" />
              <span className="bdg-key-name">{c.name}</span>
              <span className="bdg-key-pct">{itemPct(c)}%</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export default BudgetDonut;
