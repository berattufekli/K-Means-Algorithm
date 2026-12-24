import { CLUSTER, clamp, createRng, fmt, param } from './core';

const GRID = 56;
const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));

export const SURFACES = {
  bowl: (x, z) => 0.55 * x * x + 1.5 * z * z,
  valleys: (x, z) =>
    0.9 + 0.35 * (x * x + z * z) - 0.55 * gauss(x, z, -0.45, 0.4, 0.28) - 0.95 * gauss(x, z, 0.5, -0.35, 0.3),
  ripples: (x, z) =>
    0.75 * (x * x + z * z) + 0.16 * (2 - Math.cos(3.2 * Math.PI * x) - Math.cos(3.2 * Math.PI * z)),
};

const METHODS = [
  { key: 'sgd', name: 'Gradyan inişi', color: CLUSTER[0] },
  { key: 'momentum', name: 'Momentum', color: CLUSTER[1] },
  { key: 'adam', name: 'Adam', color: '#17263C' },
];

export function descend(f, method, start, lr, beta, count) {
  const h = 1e-4;
  const grad = ([x, z]) => [(f(x + h, z) - f(x - h, z)) / (2 * h), (f(x, z + h) - f(x, z - h)) / (2 * h)];
  let p = [...start];
  const m = [0, 0];
  const v = [0, 0];
  const path = [[...p]];
  for (let t = 1; t <= count; t++) {
    const g = grad(p);
    p = p.map((value, i) => {
      let next;
      if (method === 'sgd') next = value - lr * g[i];
      else if (method === 'momentum') {
        m[i] = beta * m[i] + g[i];
        next = value - lr * m[i];
      } else {
        m[i] = 0.9 * m[i] + 0.1 * g[i];
        v[i] = 0.99 * v[i] + 0.01 * g[i] * g[i];
        next = value - (lr * (m[i] / (1 - 0.9 ** t))) / (Math.sqrt(v[i] / (1 - 0.99 ** t)) + 1e-8);
      }
      // The ground ends at the edge of the model, so the ball stops there.
      if (next < -1 || next > 1) m[i] = 0;
      return clamp(next, -1, 1);
    });
    path.push(p);
  }
  return path;
}

function run({ surface, lr, beta, seed }) {
  const f = SURFACES[surface];
  const rng = createRng(seed + 3);
  const start = surface === 'valleys'
    ? [rng.range(-0.95, -0.6), rng.range(0.75, 0.95)]
    : [(rng.next() < 0.5 ? -1 : 1) * rng.range(0.8, 0.95), (rng.next() < 0.5 ? -1 : 1) * rng.range(0.7, 0.9)];

  const raw = new Float32Array(GRID * GRID);
  let lo = Infinity;
  let hi = -Infinity;
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const y = f((c / (GRID - 1)) * 2 - 1, (r / (GRID - 1)) * 2 - 1);
      raw[r * GRID + c] = y;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  const toY = (v) => ((v - lo) / (hi - lo)) * 1.6 - 0.85;
  const heights = raw.map(toY);
  const surfaceFrame = { size: GRID, heights, low: '#2F7F86', mid: '#A9CFC4', high: '#F7F3E6', from: -0.85, to: 0.75, contours: 0.13 };

  const count = 70;
  const paths = METHODS.map((m) => descend(f, m.key, start, lr, beta, count));
  // Lift balls above the surface a little and fan them out at the shared start.
  const at = (i, t) => {
    const [x, z] = paths[i][t];
    return [x, toY(f(x, z)) + 0.06, z];
  };
  const steps = [];
  for (let t = 0; t <= count; t++) {
    const losses = paths.map((p) => Math.max(0, f(...p[t]) - lo));
    const best = losses.indexOf(Math.min(...losses));
    const last = t === count;
    steps.push({
      title: t === 0 ? 'Aynı noktadan üç top' : last ? 'Yarış bitti' : `${t}. adım`,
      text: t === 0
        ? 'Yükseklik hatayı gösterir. Üç yöntem de yalnızca ayağının altındaki eğime bakarak en alçak yeri arıyor.'
        : last
          ? `En alçağa ${METHODS[best].name} indi. ${losses[best] > 0.05 ? 'Yine de daha derin bir çukur var, toplar ona ulaşamadı.' : 'En derin noktaya ulaştı.'}`
          : `Şu an en alçakta ${METHODS[best].name} var, tabandan yüksekliği ${fmt(losses[best], 3)}.`,
      metric: losses,
      frame: () => ({
        surface: surfaceFrame,
        points: METHODS.map((m, i) => ({ p: at(i, t), color: m.color, size: 1.5 })),
        // Interleaved by step so existing trail pieces keep their index.
        rods: Array.from({ length: t * 3 }, (_, i) => {
          const s = Math.floor(i / 3);
          return { a: at(i % 3, s), b: at(i % 3, s + 1), color: METHODS[i % 3].color, r: 0.01 };
        }),
      }),
    });
  }
  return { steps };
}

const descent = {
  id: 'gradyan-inisi',
  name: 'Gradyan inişi',
  group: 'optimize',
  ground: '#D3D9DE',
  tagline: 'Hata yüzeyinde yokuş aşağı yuvarlanır',
  about: 'Modellerin çoğu böyle öğrenir: hatayı bir arazi gibi düşün, bulunduğun yerdeki eğimi ölç ve aşağıya bir adım at.',
  formula: 'θ ← θ − η ∇L(θ)',
  formulaNote: 'η öğrenme hızıdır. Momentum önceki adımların hızını taşır, Adam her yön için adımı ayrı ayarlar.',
  good: 'Türevi alınabilen hemen her modele uygulanır.',
  bad: 'Eğim sıfırlanınca durur. En derin çukur yerine yakındaki bir çukurda kalabilir.',
  view: [0.62, 1.2, 1],
  axes: ['w₁', 'hata', 'w₂'],
  metric: { series: METHODS.map((m) => ({ label: m.name, color: m.color })) },
  legend: METHODS.map((m) => ({ color: m.color, label: m.name })),
  params: [
    param.choice('surface', 'Arazi', [{ value: 'bowl', label: 'Kâse' }, { value: 'valleys', label: 'İki çukur' }, { value: 'ripples', label: 'Dalgalı' }], 'valleys'),
    param.slider('lr', 'Öğrenme hızı (η)', 0.01, 0.7, 0.01, 0.06, 2),
    param.slider('beta', 'Momentum (β)', 0, 0.95, 0.05, 0.85, 2),
  ],
  experiments: [
    { label: 'Çukurlara takıl', note: 'Dalgalı arazide sade yöntem ilk çukurda kalır.', params: { surface: 'ripples', lr: 0.03, beta: 0.85 } },
    { label: 'Kâsede zıpla', note: 'Büyük adımlar dar vadide duvardan duvara çarpar.', params: { surface: 'bowl', lr: 0.62, beta: 0 } },
  ],
  run,
};
export default descent;
