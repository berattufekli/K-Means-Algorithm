// Shared helpers. All algorithms work in the unit cube [-1, 1]^3, with y pointing up.

export const INK = '#17263C';
export const PLASTER = '#FCFCFA';
export const MUTED = '#8A97A6';
export const CLUSTER = ['#E0452B', '#1B6CA8', '#F2A413', '#1C8A68', '#A33A6C', '#2B3F63'];

export function createRng(seed) {
  let s = (seed * 2654435761) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (a, b) => a + (b - a) * next();
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return { next, range, normal, int: (n) => Math.floor(next() * n) };
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dist2 = (a, b) => {
  const d = sub(a, b);
  return dot(d, d);
};
export const dist = (a, b) => Math.sqrt(dist2(a, b));
export const mean = (pts) =>
  scale(pts.reduce((acc, p) => add(acc, p), [0, 0, 0]), 1 / Math.max(1, pts.length));

// Darker version of a colour, for markers that sit among balls of the same hue.
export const shade = (hex, k = 0.68) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

const pad = (p) => p.map((v) => clamp(v, -1, 1));

function blobs(rng, n, centers, spread) {
  return Array.from({ length: n }, (_, i) => {
    const label = i % centers.length;
    return { p: pad(centers[label].map((c) => c + rng.normal() * spread)), label };
  });
}

// Centres that keep a minimum distance, so "ayrık" really is separable.
function spacedCenters(rng, count) {
  let best = [];
  let gap = 1.05;
  while (best.length < count) {
    best = [];
    for (let tries = 0; tries < 400 && best.length < count; tries++) {
      const c = [rng.range(-0.72, 0.72), rng.range(-0.72, 0.72), rng.range(-0.72, 0.72)];
      if (best.every((o) => dist(o, c) > gap)) best.push(c);
    }
    gap *= 0.92;
  }
  return best;
}

export const CLOUDS = [
  { value: 'blobs', label: 'Ayrık' },
  { value: 'rings', label: 'Halkalar' },
  { value: 'core', label: 'Çekirdek' },
  { value: 'uniform', label: 'Dağınık' },
];

export function makeCloud(kind, n, seed, groups = 4) {
  const rng = createRng(seed);
  if (kind === 'rings') {
    // Two interlocked rings: impossible to separate by distance to a centre.
    return Array.from({ length: n }, (_, i) => {
      const a = (Math.floor(i / 2) / Math.ceil(n / 2)) * 2 * Math.PI;
      const j = () => rng.normal() * 0.035;
      const r = 0.6;
      return i % 2
        ? { p: pad([-0.3 + r * Math.cos(a) + j(), j(), r * Math.sin(a) + j()]), label: 0 }
        : { p: pad([0.3 + r * Math.cos(a) + j(), r * Math.sin(a) + j(), j()]), label: 1 };
    });
  }
  if (kind === 'core') {
    // A dense core wrapped in a shell. Fibonacci points keep the shell even.
    const inner = Math.floor(n * 0.25);
    const outer = n - inner;
    return Array.from({ length: n }, (_, i) => {
      if (i < inner) return { p: [0, 1, 2].map(() => rng.normal() * 0.095), label: 0 };
      const k = i - inner;
      const y = 1 - (2 * (k + 0.5)) / outer;
      const r = Math.sqrt(1 - y * y);
      const a = k * Math.PI * (3 - Math.sqrt(5));
      const R = 0.88 + rng.normal() * 0.02;
      return { p: pad([R * r * Math.cos(a), R * y, R * r * Math.sin(a)]), label: 1 };
    });
  }
  if (kind === 'uniform') {
    return Array.from({ length: n }, () => ({
      p: [rng.range(-0.95, 0.95), rng.range(-0.95, 0.95), rng.range(-0.95, 0.95)],
      label: 0,
    }));
  }
  return blobs(rng, n, spacedCenters(rng, groups), 0.13);
}

// Snapshot indices that are dense at the start and sparse at the end.
export function snapshotSchedule(total, count) {
  const out = new Set([0, total]);
  for (let i = 1; i < count; i++) out.add(Math.round(total * (i / count) ** 2));
  return out;
}

const nf = {};
export const fmt = (v, digits = 2) => {
  if (!Number.isFinite(v)) return '∞';
  nf[digits] =
    nf[digits] ||
    new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return nf[digits].format(v);
};
export const pct = (v) => `%${Math.round(v * 100)}`;

export const param = {
  slider: (key, label, min, max, step, value, digits = 0) => ({
    type: 'slider', key, label, min, max, step, value, digits,
  }),
  choice: (key, label, options, value) => ({ type: 'choice', key, label, options, value }),
};
