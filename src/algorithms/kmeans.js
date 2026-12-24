import { CLOUDS, CLUSTER, INK, PLASTER, createRng, dist2, fmt, makeCloud, mean, param, shade } from './core';

const nearest = (p, centers) => {
  let best = 0;
  let bestD = Infinity;
  centers.forEach((c, i) => {
    const d = dist2(p, c);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

export const inertia = (points, centers, labels) =>
  points.reduce((sum, p, i) => sum + dist2(p, centers[labels[i]]), 0);

function initCenters(points, k, method, rng) {
  const chosen = [rng.int(points.length)];
  while (chosen.length < k) {
    if (method === 'random') {
      const i = rng.int(points.length);
      if (!chosen.includes(i)) chosen.push(i);
      continue;
    }
    // k-means++: pick the next centre with probability proportional to squared distance.
    const d = points.map((p) => Math.min(...chosen.map((c) => dist2(p, points[c]))));
    let r = rng.next() * d.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < d.length - 1 && (r -= d[i]) > 0) i++;
    chosen.push(i);
  }
  return chosen.map((i) => [...points[i]]);
}

function run({ data, n, k, init, seed }) {
  const points = makeCloud(data, n, seed, 4).map((d) => d.p);
  const steps = [];
  const paths = [];
  const push = (title, text, metric, centers, labels, showRods) => {
    const trail = paths.map((t) => ({ ...t }));
    steps.push({
      title,
      text,
      metric: metric == null ? null : [metric],
      labels,
      centers,
      frame: () => ({
        points: points.map((p, i) => ({ p, color: labels ? CLUSTER[labels[i]] : PLASTER })),
        markers: centers.map((p, i) => ({ p, color: shade(CLUSTER[i]) })),
        rods: [
          ...points.map((p, i) => {
            const c = labels ? centers[labels[i]] : p;
            return { a: p, b: showRods ? c : p, color: labels ? CLUSTER[labels[i]] : INK, r: showRods ? 0.005 : 0 };
          }),
          ...trail.map((t) => ({ ...t, r: 0.011 })),
        ],
      }),
    });
  };

  push('Boyanmamış veri', `${n} nokta var ve hiçbirinin etiketi yok. K-Means grupları yalnızca noktaların yerine bakarak bulacak.`, null, [], null);

  let centers = initCenters(points, k, init, createRng(seed + 101));
  push(
    `${k} merkez yerleşti`,
    init === 'random'
      ? 'Başlangıç merkezleri veriden rastgele seçildi. Birbirine yakın düşerlerse sonuç kötüleşebilir.'
      : 'K-Means++ her yeni merkezi öncekilerden uzaktaki noktalardan seçmeye çalışır.',
    null, centers, null
  );

  let labels = null;
  for (let iter = 1; iter <= 40; iter++) {
    const next = points.map((p) => nearest(p, centers));
    const changed = labels ? next.filter((l, i) => l !== labels[i]).length : n;
    if (changed === 0) {
      push('Merkezler yerine oturdu', `Hiçbir nokta küme değiştirmedi, algoritma ${iter - 1} turda durdu. Toplam kare uzaklık ${fmt(inertia(points, centers, labels))}.`, inertia(points, centers, labels), centers, labels);
      break;
    }
    labels = next;
    push(`${iter}. tur, atama`, `Her nokta en yakın merkezin rengini aldı.${iter > 1 ? ` ${changed} nokta küme değiştirdi.` : ''}`, inertia(points, centers, labels), centers, labels, true);

    const assigned = labels;
    const moved = centers.map((c, i) => {
      const members = points.filter((_, j) => assigned[j] === i);
      return members.length ? mean(members) : c;
    });
    centers.forEach((c, i) => paths.push({ a: c, b: moved[i], color: CLUSTER[i] }));
    centers = moved;
    push(`${iter}. tur, güncelleme`, 'Her merkez, kendi noktalarının ortalamasına taşındı. Kalın çizgiler merkezlerin izlediği yolu gösterir.', inertia(points, centers, labels), centers, labels);
  }
  return { steps };
}

const kmeans = {
  id: 'k-means',
  name: 'K-Means',
  group: 'cluster',
  ground: '#B9D7E8',
  tagline: 'Noktaları en yakın merkezde toplar',
  about: 'Veriyi K gruba ayırır. İki işi sırayla tekrarlar: noktaları en yakın merkeze ata, merkezi noktalarının ortasına taşı.',
  formula: 'J = Σᵢ ‖ xᵢ − μ₍c(i)₎ ‖²',
  formulaNote: 'Her noktanın kendi merkezine uzaklığının karesi toplanır. Her tur bu toplamı düşürür ya da aynı bırakır.',
  good: 'Hızlıdır, yuvarlak ve benzer büyüklükteki kümelerde iyi çalışır.',
  bad: 'K sayısını senin seçmen gerekir. Halka gibi eğri şekilleri ortadan böler.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'Toplam kare uzaklık (J)', color: INK }] },
  legend: [{ color: PLASTER, label: 'Etiketsiz nokta' }, { color: INK, label: 'Küme merkezi', shape: 'diamond' }],
  params: [
    param.slider('k', 'Küme sayısı (K)', 2, 6, 1, 4),
    param.slider('n', 'Nokta sayısı', 40, 240, 20, 140),
    param.choice('init', 'Başlangıç', [{ value: 'random', label: 'Rastgele' }, { value: 'plus', label: 'K-Means++' }], 'plus'),
    param.choice('data', 'Veri şekli', CLOUDS, 'blobs'),
  ],
  experiments: [
    { label: 'Halkaları ayırmayı dene', note: 'İki halkayı bulamaz, uzayı ortadan böler.', params: { data: 'rings', k: 2, n: 160 } },
    { label: 'Kötü bir başlangıç yap', note: 'Merkezler rastgele düşünce iki grup tek renkte kalabilir.', params: { init: 'random' }, seed: 1 },
    { label: 'K sayısını yanlış seç', note: 'Dört grup varken iki küme istersen ne olur?', params: { data: 'blobs', k: 2 } },
  ],
  classic: { to: '/kmeans', label: 'Kendi verinle 2B hesapla' },
  run,
};
export default kmeans;
