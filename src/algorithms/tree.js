import { CLUSTER, INK, createRng, clamp, makeCloud, param, pct } from './core';

const AXIS = ['x₁', 'x₂', 'x₃'];

const counts = (pts, classes) => {
  const c = new Array(classes).fill(0);
  pts.forEach((p) => c[p.label]++);
  return c;
};
export const gini = (pts, classes) =>
  pts.length ? 1 - counts(pts, classes).reduce((s, c) => s + (c / pts.length) ** 2, 0) : 0;
const majority = (pts, classes) => {
  const c = counts(pts, classes);
  return c.indexOf(Math.max(...c));
};

function bestSplit(pts, classes, minLeaf) {
  let best = null;
  for (let axis = 0; axis < 3; axis++) {
    const sorted = [...pts].sort((a, b) => a.p[axis] - b.p[axis]);
    for (let i = minLeaf; i <= sorted.length - minLeaf; i++) {
      if (sorted[i - 1].p[axis] === sorted[i].p[axis]) continue;
      const l = sorted.slice(0, i);
      const r = sorted.slice(i);
      const score = (l.length * gini(l, classes) + r.length * gini(r, classes)) / pts.length;
      if (!best || score < best.score - 1e-12) {
        best = { axis, at: (sorted[i - 1].p[axis] + sorted[i].p[axis]) / 2, score };
      }
    }
  }
  return best;
}

function run({ data, depth, minLeaf, n, seed }) {
  const rng = createRng(seed);
  const cloud = data === 'corners'
    ? // The corners are uneven on purpose: with four equal ones no first split would help at all.
      Array.from({ length: n }, () => {
        const side = (cut) => (rng.next() < (cut + 1) / 2 ? rng.range(-0.95, cut - 0.05) : rng.range(cut + 0.05, 0.95));
        const p = [side(0.3), rng.range(-0.95, 0.95), side(-0.25)];
        return { p, label: p[0] > 0.3 === p[2] > -0.25 ? 0 : 1 };
      })
    : makeCloud('blobs', n, seed, 5).map((d) => ({
        p: d.p.map((v) => clamp(v + rng.normal() * 0.05, -1, 1)),
        label: d.label % 3,
      }));
  const classes = data === 'corners' ? 2 : 3;

  let leaves = [{ pts: cloud, min: [-1, -1, -1], max: [1, 1, 1], depth: 0 }];
  const steps = [];
  const accuracy = () =>
    leaves.reduce((s, l) => s + l.pts.filter((p) => p.label === majority(l.pts, classes)).length, 0) / n;
  const push = (title, text, split, showBoxes = true) => {
    const snap = leaves.map((l) => ({ min: l.min, max: l.max, color: CLUSTER[majority(l.pts, classes)], key: `${l.min}|${l.max}` }));
    steps.push({
      title,
      text,
      metric: [accuracy()],
      leaves: leaves.length,
      frame: () => ({
        points: cloud.map((c) => ({ p: c.p, color: CLUSTER[c.label] })),
        boxes: showBoxes ? snap.map((b) => ({ ...b, opacity: 0.17 })) : [],
        planes: split ? [split] : [],
      }),
    });
  };

  push('Karışık sınıflar', `${n} noktanın sınıfı belli. Ağaç, sınıfları ayıran sorular arayacak: “x₁ şu değerden küçük mü?”`, null, false);

  const queue = [leaves[0]];
  while (queue.length) {
    const node = queue.shift();
    if (node.depth >= depth || gini(node.pts, classes) === 0) continue;
    const s = bestSplit(node.pts, classes, minLeaf);
    if (!s) continue;
    const l = { pts: node.pts.filter((p) => p.p[s.axis] < s.at), min: node.min, max: [...node.max], depth: node.depth + 1 };
    const r = { pts: node.pts.filter((p) => p.p[s.axis] >= s.at), min: [...node.min], max: node.max, depth: node.depth + 1 };
    l.max[s.axis] = s.at;
    r.min[s.axis] = s.at;
    const at = leaves.indexOf(node);
    leaves = [...leaves.slice(0, at), l, r, ...leaves.slice(at + 1)];
    queue.push(l, r);
    const normal = [0, 0, 0];
    normal[s.axis] = 1;
    push(
      `${AXIS[s.axis]} < ${s.at.toFixed(2).replace('.', ',')} mi?`,
      `${node.depth + 1}. derinlikteki bu soru ${node.pts.length} noktayı ${l.pts.length} ve ${r.pts.length} olarak ikiye ayırdı. Kutunun rengi, içindeki çoğunluğun rengidir.`,
      { n: normal, d: s.at, color: INK, opacity: 0.3, min: node.min, max: node.max, key: `${s.axis}:${s.at}` }
    );
  }
  push('Ağaç tamamlandı', `${leaves.length} bölge oluştu ve eğitim verisinin ${pct(accuracy())} kadarı doğru renkte. Yeni bir nokta, düştüğü kutunun rengini alır.`);
  return { steps };
}

const tree = {
  id: 'karar-agaci',
  name: 'Karar ağacı',
  group: 'classify',
  ground: '#B6DCD0',
  tagline: 'Uzayı sorularla kutulara böler',
  about: 'Her adımda sınıfları en iyi ayıran tek soruyu seçer ve uzayı o noktadan keser. Kutular saflaşınca ya da derinlik dolunca durur.',
  formula: 'Gini = 1 − Σₖ pₖ²',
  formulaNote: 'pₖ, kutudaki k sınıfının oranıdır. Tek renk kutuda Gini sıfırdır. Ağaç, iki parçanın ağırlıklı Gini değerini en çok düşüren kesimi seçer.',
  good: 'Kararı soru soru okunur, farklı ölçekteki özelliklerle çalışır.',
  bad: 'Derinleştikçe veriyi ezberler. Eğik sınırları basamak basamak taklit eder.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'Doğru renkteki noktalar', color: INK }], percent: true },
  legend: [{ color: CLUSTER[0], label: '1. sınıf' }, { color: CLUSTER[1], label: '2. sınıf' }, { color: CLUSTER[2], label: '3. sınıf' }],
  params: [
    param.slider('depth', 'En fazla derinlik', 1, 6, 1, 3),
    param.slider('minLeaf', 'Kutudaki en az nokta', 1, 20, 1, 3),
    param.slider('n', 'Nokta sayısı', 60, 240, 20, 140),
    param.choice('data', 'Veri şekli', [{ value: 'blobs', label: 'Gruplar' }, { value: 'corners', label: 'Çapraz köşeler' }], 'blobs'),
  ],
  experiments: [
    { label: 'Tek soruyla yetin', note: 'Derinlik 1 olunca yalnızca iki bölge çıkar.', params: { depth: 1 } },
    { label: 'Çapraz köşeleri çöz', note: 'İlk kesim pek işe yaramaz, asıl ayrım sonra gelir.', params: { data: 'corners', depth: 5 } },
  ],
  run,
};
export default tree;
