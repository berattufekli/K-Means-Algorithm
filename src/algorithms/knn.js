import { CLUSTER, INK, PLASTER, createRng, clamp, dist, fmt, param } from './core';

const NAMES = ['Kırmızı', 'Mavi', 'Sarı'];

function run({ k, qx, qy, qz, spread, n, seed }) {
  const rng = createRng(seed);
  const centers = [[-0.5, -0.25, 0.35], [0.5, -0.3, 0.3], [0.05, 0.45, -0.4]];
  const points = Array.from({ length: n }, (_, i) => ({
    label: i % 3,
    p: centers[i % 3].map((c) => clamp(c + rng.normal() * spread, -1, 1)),
  }));
  const q = [qx, qy, qz];
  const order = points
    .map((pt, i) => ({ i, d: dist(pt.p, q), label: pt.label }))
    .sort((a, b) => a.d - b.d);
  const steps = [];
  const push = (title, text, metric, found, queryColor, measuring) => {
    const chosen = new Set(order.slice(0, found).map((o) => o.i));
    const radius = found ? order[found - 1].d : 0;
    steps.push({
      title,
      text,
      metric: metric == null ? null : [metric],
      frame: () => ({
        points: points.map((pt, i) => ({ p: pt.p, color: CLUSTER[pt.label], size: found && !chosen.has(i) ? 0.62 : 1 })),
        markers: [{ p: q, color: queryColor }],
        // Rods stay in distance order so each one keeps its identity between steps.
        rods: order.map((o, r) => ({
          a: q,
          b: points[o.i].p,
          color: r < found ? CLUSTER[o.label] : INK,
          r: r < found ? 0.012 : measuring ? 0.0025 : 0,
        })),
        spheres: [{ p: q, r: radius, color: PLASTER, opacity: found ? 0.22 : 0 }],
      }),
    });
  };

  push('Yeni bir nokta geldi', 'Renkli noktaların sınıfı belli. Beyaz elmasın hangi sınıftan olduğunu komşularına bakarak bulacağız.', null, 0, PLASTER);
  push('Uzaklıklar ölçüldü', `Yeni nokta ile ${n} noktanın her biri arasındaki uzaklık hesaplandı. Önceden bir eğitim yok, bütün iş bu anda yapılıyor.`, null, 0, PLASTER, true);
  for (let i = 1; i <= k; i++) {
    push(`${i}. komşu`, `${NAMES[order[i - 1].label]} sınıftan bir nokta, uzaklığı ${fmt(order[i - 1].d)}. Küre, şu ana kadar bakılan alanı gösterir.`, order[i - 1].d, i, PLASTER);
  }
  const votes = [0, 0, 0];
  order.slice(0, k).forEach((o) => votes[o.label]++);
  const top = Math.max(...votes);
  // Ties go to the tied class with the closest neighbour.
  const winner = order.slice(0, k).find((o) => votes[o.label] === top).label;
  const tie = votes.filter((v) => v === top).length > 1;
  push(
    `Karar: ${NAMES[winner].toLocaleLowerCase('tr')}`,
    `Oylar: ${votes.map((v, i) => `${NAMES[i].toLocaleLowerCase('tr')} ${v}`).join(', ')}. ${tie ? 'Oylar eşit çıktığı için en yakın komşunun sınıfı kazandı.' : 'En çok oyu alan sınıf kazandı.'}`,
    order[k - 1].d, k, CLUSTER[winner]
  );
  return { steps, votes, winner };
}

const knn = {
  id: 'k-nn',
  name: 'k-NN',
  group: 'classify',
  ground: '#C5DEB8',
  tagline: 'Yeni noktayı komşularına sorar',
  about: 'Yeni bir noktayı sınıflandırmak için ona en yakın k noktayı bulur ve oylama yapar. Model eğitmez, veriyi saklar.',
  formula: 'd(p, q) = √ Σⱼ (pⱼ − qⱼ)²',
  formulaNote: 'Yakınlık burada Öklid uzaklığıyla ölçülür. En küçük k uzaklık oy kullanır.',
  good: 'Anlaması ve kurması kolaydır, eğri sınırları da yakalar.',
  bad: 'Her tahminde bütün veriye bakar, büyük veride yavaşlar.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'En uzak komşunun uzaklığı', color: INK }] },
  legend: [{ color: PLASTER, label: 'Yeni nokta', shape: 'diamond' }, ...NAMES.map((label, i) => ({ color: CLUSTER[i], label }))],
  params: [
    param.slider('k', 'Komşu sayısı (k)', 1, 15, 1, 5),
    param.slider('qx', 'Yeni nokta, x₁', -0.9, 0.9, 0.05, 0.1, 2),
    param.slider('qy', 'Yeni nokta, x₂', -0.9, 0.9, 0.05, 0, 2),
    param.slider('qz', 'Yeni nokta, x₃', -0.9, 0.9, 0.05, 0.1, 2),
    param.slider('spread', 'Sınıfların yayılması', 0.1, 0.4, 0.02, 0.22, 2),
    param.slider('n', 'Nokta sayısı', 30, 180, 15, 90),
  ],
  experiments: [
    { label: 'Tek komşuya güven', note: 'k = 1 iken tek bir aykırı nokta kararı değiştirir.', params: { k: 1, spread: 0.36 } },
    { label: 'Kalabalığa sor', note: 'k büyüdükçe karar daha az oynar.', params: { k: 15, spread: 0.36 } },
  ],
  classic: { to: '/knn', label: 'Kendi verinle 2B hesapla' },
  run,
};
export default knn;
