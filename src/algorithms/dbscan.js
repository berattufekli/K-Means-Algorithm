import { CLOUDS, CLUSTER, INK, MUTED, PLASTER, dist2, makeCloud, param } from './core';

const NOISE = -1;

function run({ data, n, eps, minPts, seed }) {
  const points = makeCloud(data, n, seed, 4).map((d) => d.p);
  const neighbors = points.map((p) =>
    points.reduce((acc, q, j) => (dist2(p, q) <= eps * eps ? [...acc, j] : acc), [])
  );
  const core = neighbors.map((nb) => nb.length >= minPts);
  const labels = new Array(n).fill(null);
  const steps = [];
  const push = (title, text, frontier = []) => {
    const snap = [...labels];
    const assigned = snap.filter((l) => l !== null && l !== NOISE).length;
    steps.push({
      title,
      text,
      metric: [assigned / n],
      labels: snap,
      frame: () => ({
        points: points.map((p, i) => ({
          p,
          color: snap[i] === null ? PLASTER : snap[i] === NOISE ? MUTED : CLUSTER[snap[i] % CLUSTER.length],
          size: snap[i] === NOISE ? 0.6 : snap[i] !== null && !core[i] ? 0.75 : 1,
        })),
        spheres: frontier.slice(0, 40).map((i) => ({
          p: points[i], r: eps, color: CLUSTER[snap[i] % CLUSTER.length], opacity: 0.1,
        })),
      }),
    });
  };

  push('Boyanmamış veri', `${n} nokta var. DBSCAN'e küme sayısını söylemiyoruz, yalnızca “yakın” ve “kalabalık” ne demek onu söylüyoruz.`);

  let cluster = 0;
  for (let i = 0; i < n; i++) {
    if (labels[i] !== null || !core[i]) continue;
    labels[i] = cluster;
    let frontier = [i];
    push(`${cluster + 1}. küme başladı`, `Bu noktanın çevresinde ${neighbors[i].length} nokta var. En az ${minPts} gerektiği için burası bir çekirdek.`, frontier);
    while (frontier.length) {
      const reached = [];
      for (const f of frontier) {
        for (const j of neighbors[f]) {
          if (labels[j] === null) {
            labels[j] = cluster;
            reached.push(j);
          }
        }
      }
      if (!reached.length) break;
      frontier = reached.filter((j) => core[j]);
      push(`${cluster + 1}. küme yayılıyor`, `Çekirdeklerin menzilindeki ${reached.length} nokta daha kümeye katıldı. Küçük toplar kümenin sınırında kalanlar.`, frontier);
    }
    cluster++;
  }
  for (let i = 0; i < n; i++) if (labels[i] === null) labels[i] = NOISE;
  const noise = labels.filter((l) => l === NOISE).length;
  push(
    cluster ? `${cluster} küme bulundu` : 'Küme bulunamadı',
    cluster
      ? `${noise ? `${noise} nokta hiçbir kümeye yakın değil, gürültü sayıldı.` : 'Dışarıda kalan nokta yok.'} Küme sayısını algoritma kendisi buldu.`
      : 'Hiçbir noktanın çevresi yeterince kalabalık değil. Yarıçapı büyüt ya da en az komşu sayısını azalt.'
  );
  return { steps, clusters: cluster, noise };
}

const dbscan = {
  id: 'dbscan',
  name: 'DBSCAN',
  group: 'cluster',
  ground: '#F1DC9C',
  tagline: 'Kalabalık bölgeleri iz sürerek büyütür',
  about: 'Kalabalık bir noktadan başlar ve menzilindeki komşulara yayılır. Yayılma durunca küme biter, uzakta kalanlar gürültü olur.',
  formula: '| { q : ‖p − q‖ ≤ ε } | ≥ minPts',
  formulaNote: 'ε yarıçapı içinde en az minPts nokta varsa p bir çekirdek noktadır. Sayıya noktanın kendisi de girer.',
  good: 'Küme sayısını kendi bulur, her şekli izleyebilir ve aykırı noktaları ayırır.',
  bad: 'Kümelerin yoğunluğu farklıysa tek bir yarıçap hepsine uymaz.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'Kümeye giren noktalar', color: INK }], percent: true },
  legend: [{ color: PLASTER, label: 'Ziyaret edilmedi' }, { color: MUTED, label: 'Gürültü' }],
  params: [
    param.slider('eps', 'Yarıçap (ε)', 0.1, 0.7, 0.02, 0.28, 2),
    param.slider('minPts', 'En az komşu (minPts)', 2, 12, 1, 5),
    param.slider('n', 'Nokta sayısı', 80, 240, 20, 180),
    param.choice('data', 'Veri şekli', CLOUDS, 'rings'),
  ],
  experiments: [
    { label: 'Çekirdeği kabuktan ayır', note: 'K-Means bunu yapamaz.', params: { data: 'core', eps: 0.32, minPts: 4, n: 240 } },
    { label: 'Yarıçapı fazla büyüt', note: 'İki halka tek kümeye dönüşür.', params: { data: 'rings', eps: 0.62 } },
  ],
  run,
};
export default dbscan;
