import { CLUSTER, INK, add, createRng, clamp, dot, fmt, param, scale, snapshotSchedule } from './core';

const BIAS = 2; // Scaled bias feature, so the plane can move without much regularisation.

// Linear soft-margin SVM (hinge loss) solved with dual coordinate descent.
export function trainSvm(points, y, C, updates, rng, onSnapshot, schedule) {
  const n = points.length;
  const alpha = new Array(n).fill(0);
  let w = [0, 0, 0];
  let wb = 0;
  const q = points.map((p) => dot(p, p) + BIAS * BIAS);
  if (schedule.has(0)) onSnapshot(0, w, 0);
  let order = [];
  for (let t = 1; t <= updates; t++) {
    if (!order.length) {
      order = points.map((_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    const i = order.pop();
    const g = y[i] * (dot(w, points[i]) + wb * BIAS) - 1;
    const next = clamp(alpha[i] - g / q[i], 0, C);
    const delta = (next - alpha[i]) * y[i];
    alpha[i] = next;
    w = add(w, scale(points[i], delta));
    wb += delta * BIAS;
    if (schedule.has(t)) onSnapshot(t, w, wb * BIAS);
  }
  return { w, b: wb * BIAS, alpha };
}

function run({ C, gap, spread, n, seed }) {
  const rng = createRng(seed);
  const dir = scale([0.62, 0.55, -0.56], gap / 2);
  const y = Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1));
  const points = y.map((s) => dir.map((d) => clamp(s * d + rng.normal() * spread, -1, 1)));
  const steps = [];
  const updates = n * 60;

  steps.push({
    title: 'İki sınıf',
    text: 'Araya sonsuz sayıda düzlem çizilebilir. SVM, iki tarafa da en geniş boşluğu bırakanı arar.',
    metric: null,
    frame: () => ({ points: points.map((p, i) => ({ p, color: CLUSTER[y[i] > 0 ? 1 : 0] })) }),
  });

  const snapshot = (t, w, b) => {
    const norm = Math.sqrt(dot(w, w));
    if (!t || norm < 1e-6) return;
    const m = points.map((p, i) => y[i] * (dot(w, p) + b));
    const support = m.map((v) => v <= 1.02);
    const wrong = m.filter((v) => v <= 0).length;
    const nSupport = support.filter(Boolean).length;
    const last = t === updates;
    steps.push({
      title: last ? 'En geniş koridor' : `${t}. güncelleme`,
      text: last
        ? `Koridorun genişliği ${fmt(2 / norm)}. Yerini yalnızca ${nSupport} destek noktası belirliyor, diğerlerini silsen düzlem kıpırdamaz.`
        : `Düzlem her seferinde tek bir noktaya bakıp düzeltiliyor. ${wrong ? `${wrong} nokta hâlâ yanlış tarafta.` : 'Bütün noktalar doğru tarafta.'} Büyük toplar destek noktaları.`,
      metric: [2 / norm],
      wrong,
      frame: () => ({
        points: points.map((p, i) => ({ p, color: CLUSTER[y[i] > 0 ? 1 : 0], size: support[i] ? 1.35 : 0.7 })),
        planes: [
          { n: w, d: -b, color: INK, opacity: 0.5 },
          { n: w, d: 1 - b, color: CLUSTER[1], opacity: 0.22 },
          { n: w, d: -1 - b, color: CLUSTER[0], opacity: 0.22 },
        ],
      }),
    });
  };
  const { w, b } = trainSvm(points, y, C, updates, createRng(seed + 7), snapshot, snapshotSchedule(updates, 26));
  return { steps, w, b };
}

const svm = {
  id: 'svm',
  name: 'SVM',
  group: 'classify',
  ground: '#F2C6B4',
  tagline: 'İki sınıfın arasına en geniş koridoru açar',
  about: 'Destek vektör makinesi iki sınıfı bir düzlemle ayırır. Düzlemi, her iki sınıfa da olabildiğince uzak duracak biçimde yerleştirir.',
  formula: 'min ½‖w‖² + C Σᵢ max(0, 1 − yᵢ(w·xᵢ + b))',
  formulaNote: 'İlk terim koridoru genişletir, ikinci terim koridora giren noktaları cezalandırır. C bu ikisinin dengesidir.',
  good: 'Az veriyle ve çok sayıda özellikle iyi çalışır. Kararı az sayıda nokta belirler.',
  bad: 'Bu doğrusal hâli eğri sınırları çizemez, onun için çekirdek yöntemi gerekir.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'Koridor genişliği', color: INK }] },
  legend: [{ color: CLUSTER[0], label: '1. sınıf' }, { color: CLUSTER[1], label: '2. sınıf' }, { color: INK, label: 'Ayıran düzlem', shape: 'plane' }],
  params: [
    param.slider('C', 'Hata cezası (C)', 0.1, 10, 0.1, 5, 1),
    param.slider('gap', 'Sınıfların uzaklığı', 0.4, 1.6, 0.05, 1.2, 2),
    param.slider('spread', 'Sınıfların yayılması', 0.1, 0.35, 0.01, 0.2, 2),
    param.slider('n', 'Nokta sayısı', 20, 160, 10, 80),
  ],
  experiments: [
    { label: 'Hataya göz yum', note: 'Küçük C, koridoru genişletir ve içine nokta alır.', params: { C: 0.1, gap: 1.2, spread: 0.2 } },
    { label: 'Sınıfları iç içe geçir', note: 'Hiçbir düzlem hepsini ayıramaz.', params: { C: 5, gap: 0.6, spread: 0.28 } },
  ],
  run,
};
export default svm;
