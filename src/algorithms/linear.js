import { CLUSTER, INK, createRng, clamp, fmt, param, snapshotSchedule } from './core';

function run({ lr, noise, n, seed }) {
  const rng = createRng(seed);
  const sign = () => (rng.next() < 0.5 ? -1 : 1);
  const truth = [sign() * rng.range(0.25, 0.5), sign() * rng.range(0.2, 0.4), rng.range(-0.15, 0.15)];
  const pts = Array.from({ length: n }, () => {
    const x = rng.range(-0.95, 0.95);
    const z = rng.range(-0.95, 0.95);
    return [x, clamp(truth[0] * x + truth[1] * z + truth[2] + rng.normal() * noise, -1, 1), z];
  });
  let w = [0, 0, -0.75];
  const predict = (p) => w[0] * p[0] + w[1] * p[2] + w[2];
  const total = 120;
  const schedule = snapshotSchedule(total, 32);
  const steps = [];

  steps.push({
    title: 'Dağınık ölçümler',
    text: 'Yükseklik (y), iki girdiye bağlı görünüyor. Bu ilişkiyi tek bir düzlemle özetleyeceğiz.',
    metric: null,
    frame: () => ({ points: pts.map((p) => ({ p, color: CLUSTER[1] })) }),
  });

  for (let t = 0; t <= total; t++) {
    const err = pts.map((p) => predict(p) - p[1]);
    const mse = err.reduce((s, e) => s + e * e, 0) / n;
    const diverged = mse > 20;
    if (schedule.has(t) || diverged) {
      const [a, b, c] = w;
      const last = t === total;
      steps.push({
        title: diverged ? 'Kontrolden çıktı' : t === 0 ? 'İlk tahmin' : last ? 'Düzlem oturdu' : `${t}. adım`,
        text: diverged
          ? 'Öğrenme hızı fazla büyük. Her adım hedefi daha çok aştığı için hata büyüyor. Hızı düşür.'
          : t === 0
            ? 'Düzlem rastgele bir yerden başlıyor. Çubuklar, tahmin ile gerçek değer arasındaki farktır.'
            : last
              ? `y = ${fmt(a)}·x₁ ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))}·x₂ ${c < 0 ? '−' : '+'} ${fmt(Math.abs(c))}. Kalan hata büyük ölçüde verideki gürültüden geliyor.`
              : `Ortalama kare hata ${fmt(mse, 3)}. Düzlem, çubukları kısaltacak yöne biraz daha eğildi.`,
        metric: [Math.min(mse, 20)],
        weights: [a, b, c],
        diverged,
        frame: () => ({
          points: pts.map((p) => ({ p, color: CLUSTER[1] })),
          planes: [{ n: [-a, 1, -b], d: c, color: CLUSTER[0], opacity: 0.5 }],
          rods: pts.map((p) => ({ a: p, b: [p[0], clamp(a * p[0] + b * p[2] + c, -1.1, 1.1), p[2]], color: INK, r: 0.006 })),
        }),
      });
    }
    if (diverged) break;
    const g = [0, 0, 0];
    err.forEach((e, i) => {
      g[0] += (2 * e * pts[i][0]) / n;
      g[1] += (2 * e * pts[i][2]) / n;
      g[2] += (2 * e) / n;
    });
    w = w.map((v, i) => v - lr * g[i]);
  }
  return { steps, points: pts };
}

const linear = {
  id: 'dogrusal-regresyon',
  name: 'Doğrusal regresyon',
  group: 'optimize',
  ground: '#E6DE9E',
  tagline: 'Noktaların arasından bir düzlem geçirir',
  about: 'Bir sayıyı tahmin etmek için veriye en yakın düzlemi arar. Düzlemi her adımda hatayı azaltacak yöne eğer.',
  formula: 'MSE = (1/n) Σᵢ (ŷᵢ − yᵢ)²',
  formulaNote: 'Çubukların uzunluklarının karesi ortalanır. Kare almak, büyük hataları daha ağır cezalandırır.',
  good: 'Hızlıdır ve her katsayının ne anlama geldiği okunabilir.',
  bad: 'Yalnızca düz ilişkileri yakalar, uç değerlerden çok etkilenir.',
  axes: ['x₁', 'y', 'x₂'],
  metric: { series: [{ label: 'Ortalama kare hata', color: INK }] },
  legend: [{ color: CLUSTER[1], label: 'Ölçüm' }, { color: CLUSTER[0], label: 'Tahmin düzlemi', shape: 'plane' }, { color: INK, label: 'Hata', shape: 'line' }],
  params: [
    param.slider('lr', 'Öğrenme hızı', 0.02, 1.1, 0.02, 0.12, 2),
    param.slider('noise', 'Gürültü', 0, 0.3, 0.01, 0.1, 2),
    param.slider('n', 'Nokta sayısı', 10, 120, 10, 60),
  ],
  experiments: [
    { label: 'Hızı fazla aç', note: 'Düzlem hedefi aşar ve savrulur.', params: { lr: 1.1 } },
    { label: 'Gürültüyü sil', note: 'Çubuklar neredeyse tamamen kaybolur.', params: { noise: 0, lr: 0.3 } },
  ],
  run,
};
export default linear;
