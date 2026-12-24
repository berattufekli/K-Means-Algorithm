// Every primitive is a flat number vector, so one lerp animates all of them.
const cache = new Map();
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
// '#rrggbb' to linear RGB, the space the renderer mixes light in.
const rgb = (hex) => {
  if (!cache.has(hex)) cache.set(hex, [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)));
  return cache.get(hex);
};
const lo = [-1, -1, -1];
const hi = [1, 1, 1];

export const KINDS = {
  points: {
    encode: (o) => [...o.p, ...rgb(o.color), o.size ?? 1],
    hide: (v) => [...v.slice(0, 6), 0],
  },
  markers: {
    encode: (o) => [...o.p, ...rgb(o.color), o.size ?? 1],
    hide: (v) => [...v.slice(0, 6), 0],
  },
  rods: {
    encode: (o) => [...o.a, ...o.b, ...rgb(o.color), o.r],
    hide: (v) => [...v.slice(0, 3), ...v.slice(0, 3), ...v.slice(6, 9), 0],
  },
  spheres: {
    encode: (o) => [...o.p, o.r, ...rgb(o.color), o.opacity],
    hide: (v) => [...v.slice(0, 3), 0, ...v.slice(4, 7), 0],
  },
  planes: {
    encode: (o) => [...o.n, o.d, ...(o.min || lo), ...(o.max || hi), ...rgb(o.color), o.opacity],
    hide: (v) => [...v.slice(0, 13), 0],
  },
  boxes: {
    encode: (o) => [...o.min, ...o.max, ...rgb(o.color), o.opacity],
    hide: (v) => v,
  },
};

// Pairs the vectors on screen with the next ones. Items match by key when they
// have one, otherwise by index.
export function plan(kind, current, items = []) {
  const { encode, hide } = KINDS[kind];
  const keyed = new Map(current.filter((c) => c.key).map((c) => [c.key, c.v]));
  const out = items.map((o, i) => {
    const to = encode(o);
    const from = o.key ? keyed.get(o.key) : current[i] && !current[i].key && current[i].v;
    return { key: o.key, from: from || hide(to), to, v: from || hide(to), gone: false };
  });
  if (kind !== 'boxes') {
    current.slice(items.length).forEach((c) => {
      if (!c.gone) out.push({ key: c.key, from: c.v, to: hide(c.v), v: c.v, gone: true });
    });
  }
  return out;
}

export const advance = (list, t) =>
  list.forEach((e) => {
    e.v = t >= 1 ? e.to : e.from.map((a, i) => a + (e.to[i] - a) * t);
  });

// Polygon where the plane n·x = d cuts the box [min, max], in drawing order.
export function clipPlane(n, d, min, max) {
  const len = Math.hypot(...n);
  if (len < 1e-9) return [];
  const corner = (i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
  const side = (p) => (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - d) / len;
  const pts = [];
  for (let a = 0; a < 8; a++) {
    for (const bit of [1, 2, 4]) {
      if (a & bit) continue;
      const p = corner(a);
      const q = corner(a | bit);
      const sp = side(p);
      const sq = side(q);
      if ((sp < 0) === (sq < 0)) continue;
      const t = sp / (sp - sq);
      pts.push(p.map((v, i) => v + (q[i] - v) * t));
    }
  }
  if (pts.length < 3) return [];
  const c = [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
  const u = Math.abs(n[0]) < 0.9 * len ? [1, 0, 0] : [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const e1 = cross(n, u);
  const e2 = cross(n, e1);
  const k1 = 1 / Math.hypot(...e1);
  const k2 = 1 / Math.hypot(...e2);
  const angle = (p) => {
    const r = p.map((v, i) => v - c[i]);
    return Math.atan2((r[0] * e2[0] + r[1] * e2[1] + r[2] * e2[2]) * k2, (r[0] * e1[0] + r[1] * e1[1] + r[2] * e1[2]) * k1);
  };
  return pts.sort((a, b) => angle(a) - angle(b));
}
