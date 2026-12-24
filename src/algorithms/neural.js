import { CLUSTER, INK, createRng, clamp, param, pct, fmt, snapshotSchedule } from './core';

const GRID = 40;

function makeData(kind, n, rng) {
  return Array.from({ length: n }, (_, i) => {
    const label = i % 2;
    const j = (s) => rng.normal() * s;
    if (kind === 'circle') {
      const r = label ? rng.range(0, 0.38) : rng.range(0.62, 0.92);
      const a = rng.range(0, 2 * Math.PI);
      return { x: r * Math.cos(a), z: r * Math.sin(a), label };
    }
    if (kind === 'spiral') {
      const t = Math.floor(i / 2) / (n / 2);
      const a = t * 1.35 * 2 * Math.PI + label * Math.PI;
      const r = 0.12 + 0.78 * t;
      return { x: r * Math.cos(a) + j(0.02), z: r * Math.sin(a) + j(0.02), label };
    }
    const sx = rng.next() < 0.5 ? -1 : 1;
    const sz = label ? sx : -sx;
    return { x: clamp(sx * 0.5 + j(0.15), -0.95, 0.95), z: clamp(sz * 0.5 + j(0.15), -0.95, 0.95), label };
  });
}

// Fully connected tanh network with a sigmoid output, trained with full-batch Adam.
export function createNet(sizes, rng) {
  const layers = sizes.slice(1).map((out, l) => {
    const inp = sizes[l];
    const s = Math.sqrt(2 / (inp + out));
    const w = Float64Array.from({ length: (inp + 1) * out }, (_, i) =>
      i % (inp + 1) === inp ? 0 : rng.normal() * s
    );
    return { inp, out, w, g: new Float64Array(w.length), m: new Float64Array(w.length), v: new Float64Array(w.length), a: new Float64Array(out), d: new Float64Array(out) };
  });
  const forward = (input) => {
    let x = input;
    layers.forEach((L, l) => {
      for (let o = 0; o < L.out; o++) {
        const at = o * (L.inp + 1);
        let s = L.w[at + L.inp];
        for (let i = 0; i < L.inp; i++) s += L.w[at + i] * x[i];
        L.a[o] = l === layers.length - 1 ? 1 / (1 + Math.exp(-s)) : Math.tanh(s);
      }
      x = L.a;
    });
    return x[0];
  };
  let t = 0;
  const epoch = (data, lr) => {
    layers.forEach((L) => L.g.fill(0));
    data.forEach((pt) => {
      const input = [pt.x, pt.z];
      const p = forward(input);
      layers[layers.length - 1].d[0] = p - pt.label;
      for (let l = layers.length - 1; l >= 0; l--) {
        const L = layers[l];
        const prev = l ? layers[l - 1].a : input;
        if (l) layers[l - 1].d.fill(0);
        for (let o = 0; o < L.out; o++) {
          const at = o * (L.inp + 1);
          for (let i = 0; i < L.inp; i++) {
            L.g[at + i] += L.d[o] * prev[i];
            if (l) layers[l - 1].d[i] += L.d[o] * L.w[at + i] * (1 - prev[i] * prev[i]);
          }
          L.g[at + L.inp] += L.d[o];
        }
      }
    });
    t++;
    layers.forEach((L) => {
      for (let i = 0; i < L.w.length; i++) {
        const g = L.g[i] / data.length;
        L.m[i] = 0.9 * L.m[i] + 0.1 * g;
        L.v[i] = 0.999 * L.v[i] + 0.001 * g * g;
        L.w[i] -= (lr * (L.m[i] / (1 - 0.9 ** t))) / (Math.sqrt(L.v[i] / (1 - 0.999 ** t)) + 1e-8);
      }
    });
  };
  const loss = (data) =>
    data.reduce((s, pt) => {
      const p = clamp(forward([pt.x, pt.z]), 1e-9, 1 - 1e-9);
      return s - (pt.label ? Math.log(p) : Math.log(1 - p));
    }, 0) / data.length;
  return { forward, epoch, loss, layers };
}

function run({ data, hidden, layers, lr, seed }) {
  const n = 120;
  const pts = makeData(data, n, createRng(seed));
  const net = createNet([2, ...new Array(layers).fill(hidden), 1], createRng(seed + 31));
  const epochs = 500;
  const schedule = snapshotSchedule(epochs, 36);
  const steps = [];
  const H = 0.72;
  const dots = pts.map((d) => ({ p: [d.x, d.label ? H : -H, d.z], color: CLUSTER[d.label] }));

  steps.push({
    title: 'Düzlemdeki iki sınıf',
    text: 'Kırmızı noktalar altta (0), mavi noktalar üstte (1). Ağ, bu iki kata da uyan bir yüzey öğrenecek.',
    metric: null,
    frame: () => ({ points: dots }),
  });
  for (let e = 0; e <= epochs; e++) {
    if (schedule.has(e)) {
      const heights = new Float32Array(GRID * GRID);
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const p = net.forward([(c / (GRID - 1)) * 2 - 1, (r / (GRID - 1)) * 2 - 1]);
          heights[r * GRID + c] = (p * 2 - 1) * H;
        }
      }
      const loss = net.loss(pts);
      const acc = pts.filter((d) => net.forward([d.x, d.z]) > 0.5 === !!d.label).length / n;
      const last = e === epochs;
      steps.push({
        title: e === 0 ? 'Rastgele ağırlıklar' : last ? 'Eğitim bitti' : `${e}. tur`,
        text: e === 0
          ? 'Ağ henüz hiçbir şey bilmiyor. Yüzeyin yüksekliği, o noktanın mavi olma olasılığıdır.'
          : `Noktaların ${pct(acc)} kadarı doğru tarafta, hata ${fmt(loss, 3)}. ${last ? 'Orta yükseklikten geçen eğri, ağın karar sınırıdır.' : 'Ağırlıklar hatayı azaltacak yönde düzeltildikçe yüzey bükülüyor.'}`,
        metric: [loss],
        accuracy: acc,
        frame: () => ({
          points: dots,
          surface: { size: GRID, heights, low: CLUSTER[0], mid: '#F6F3EE', high: CLUSTER[1], from: -H, to: H, contours: 0.24 },
        }),
      });
    }
    if (e < epochs) net.epoch(pts, lr);
  }
  return { steps };
}

const neural = {
  id: 'sinir-agi',
  name: 'Sinir ağı',
  group: 'classify',
  ground: '#C3CFEA',
  tagline: 'Yüzeyi veriye uyana kadar büker',
  about: 'Küçük bir ağ iki girdiyi alır, gizli katmanlardan geçirir ve bir olasılık verir. Hatayı geriye yayarak ağırlıklarını düzeltir.',
  formula: 'ŷ = σ( W₂ · tanh( W₁x + b₁ ) + b₂ )',
  formulaNote: 'Tek gizli katmanlı hâli. tanh bükülmeyi sağlar, σ sonucu 0 ile 1 arasına getirir. Öğrenme Adam yöntemiyle yapılır.',
  good: 'Yeterli nöronla çok karmaşık sınırları öğrenebilir.',
  bad: 'Ayarı çoktur, kararını açıklamak zordur ve az veride ezberleyebilir.',
  axes: ['x₁', 'olasılık', 'x₂'],
  metric: { series: [{ label: 'Hata (çapraz entropi)', color: INK }] },
  legend: [{ color: CLUSTER[0], label: '0 sınıfı' }, { color: CLUSTER[1], label: '1 sınıfı' }],
  params: [
    param.choice('data', 'Veri şekli', [{ value: 'xor', label: 'Çapraz' }, { value: 'circle', label: 'Çember' }, { value: 'spiral', label: 'Sarmal' }], 'circle'),
    param.slider('hidden', 'Katmandaki nöron', 1, 12, 1, 6),
    param.slider('layers', 'Gizli katman', 1, 3, 1, 2),
    param.slider('lr', 'Öğrenme hızı', 0.005, 0.2, 0.005, 0.03, 3),
  ],
  experiments: [
    { label: 'Tek nöronla dene', note: 'Bir nöron yalnızca tek bir eğim çizebilir.', params: { data: 'circle', hidden: 1, layers: 1 } },
    { label: 'Sarmalı çöz', note: 'Daha derin bir ağ gerekir.', params: { data: 'spiral', hidden: 12, layers: 3, lr: 0.03 } },
  ],
  run,
};
export default neural;
