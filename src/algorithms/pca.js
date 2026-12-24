import { CLUSTER, INK, PLASTER, add, createRng, clamp, dot, mean, param, pct, scale, sub } from './core';

const normalize = (v) => scale(v, 1 / (Math.sqrt(dot(v, v)) || 1));
const mul = (M, v) => M.map((r) => dot(r, v));
const lerpHex = (a, b, t) => {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
};

export function covariance(points) {
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => points.reduce((s, p) => s + p[i] * p[j], 0) / points.length));
}

// Power iteration; returns every intermediate direction so the search can be shown.
export function powerIteration(M, start, orthogonalTo = [], max = 60) {
  const project = (v) => orthogonalTo.reduce((acc, u) => sub(acc, scale(u, dot(acc, u))), v);
  let v = normalize(project(start));
  const history = [v];
  for (let i = 0; i < max; i++) {
    const raw = project(mul(M, v));
    if (dot(raw, raw) < 1e-18) break;
    const next = normalize(raw);
    const moved = 1 - Math.abs(dot(next, v));
    v = next;
    history.push(v);
    if (moved < 1e-10) break;
  }
  return { v, value: dot(v, mul(M, v)), history };
}

function run({ flat, narrow, keep, n, seed }) {
  const rng = createRng(seed);
  const e1 = normalize([rng.range(0.5, 1), rng.range(0.35, 0.8), rng.range(-0.8, -0.3)]);
  const e2 = normalize(sub([0.2, 0.7, 0.9], scale(e1, dot([0.2, 0.7, 0.9], e1))));
  const e3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const offset = [0.16, -0.14, 0.12];
  const points = Array.from({ length: n }, () => {
    const c = [rng.normal() * 0.42, rng.normal() * 0.42 * narrow, rng.normal() * 0.42 * flat];
    return add(offset, add(add(scale(e1, c[0]), scale(e2, c[1])), scale(e3, c[2]))).map((v) => clamp(v, -1, 1));
  });
  const mu = mean(points);
  const centered = points.map((p) => sub(p, mu));
  const M = covariance(centered);
  const total = M[0][0] + M[1][1] + M[2][2];
  // Start far from the answer so the turn is visible.
  const pc1 = powerIteration(M, add(scale(e3, 1), scale(e1, 0.06)));
  const pc2 = powerIteration(M, [0.3, 0.9, 0.2], [pc1.v]);
  const pc3 = powerIteration(M, [0.9, 0.1, 0.4], [pc1.v, pc2.v]);
  const axes = [pc1, pc2, pc3];
  const colors = CLUSTER.slice(0, 2).concat(INK);
  const length = (i) => Math.max(0.1, 2.3 * Math.sqrt(Math.max(0, axes[i].value)));
  const axisRod = (v, len, color) => ({ a: scale(v, -len), b: scale(v, len), color, r: 0.016 });

  const steps = [];
  const push = (title, text, metric, pts, extra, color) =>
    steps.push({
      title, text, metric: metric == null ? null : [metric],
      frame: () => ({ points: pts.map((p, i) => ({ p, color: color ? color(i) : PLASTER })), ...extra }),
    });

  push('Üç boyutlu veri', 'Her noktanın üç özelliği var. Bilginin çoğunu koruyarak daha az sayıyla anlatabilir miyiz?', null, points, {});
  push('Ortalama sıfıra taşındı', 'Bulutun ortası merkeze kaydırıldı. Böylece yönlere bakarken konum işe karışmaz.', null, centered, {});

  // Only the visibly different directions; the tail of the iteration barely moves.
  const shown = pc1.history.filter((v, i, all) => i === 0 || i === all.length - 1 || Math.abs(dot(v, all[i - 1])) < 0.9995).slice(0, 8);
  shown.forEach((v, i) => {
    const share = dot(v, mul(M, v)) / total;
    push(
      i === 0 ? 'Rastgele bir yön' : 'Yön dönüyor',
      `Bu doğrultu, toplam yayılmanın ${pct(share)} kadarını taşıyor. ${i === 0 ? 'Kovaryans matrisiyle çarptıkça yön, en uzun eksene döner.' : 'Her çarpımda bulutun uzandığı tarafa yaklaşıyor.'}`,
      share, centered, { rods: [axisRod(v, 0.9, colors[0])] }
    );
  });

  const s1 = pc1.value / total;
  const s2 = s1 + pc2.value / total;
  push('1. ana bileşen', `Verinin en çok yayıldığı doğrultu bulundu. Tek başına bilginin ${pct(s1)} kadarını taşıyor.`, s1, centered, { rods: [axisRod(pc1.v, length(0), colors[0])] });
  push('2. ana bileşen', `İlkine dik yönler arasında en uzun olanı. İkisi birlikte ${pct(s2)} ediyor.`, s2, centered, { rods: [axisRod(pc1.v, length(0), colors[0]), axisRod(pc2.v, length(1), colors[1])] });
  const allRods = axes.map((a, i) => axisRod(a.v, length(i), colors[i]));
  push('3. ana bileşen', `Geriye kalan son yön, bilginin yalnızca ${pct(1 - s2)} kadarını taşıyor.`, 1, centered, { rods: allRods });

  const projected = centered.map((p) =>
    axes.slice(0, keep).reduce((acc, a) => add(acc, scale(a.v, dot(p, a.v))), [0, 0, 0])
  );
  const t = centered.map((p) => dot(p, pc1.v));
  const tMin = Math.min(...t);
  const tMax = Math.max(...t);
  const ramp = (i) => {
    const u = (t[i] - tMin) / (tMax - tMin || 1);
    return u < 0.5 ? lerpHex(CLUSTER[0], CLUSTER[2], u * 2) : lerpHex(CLUSTER[2], CLUSTER[1], u * 2 - 1);
  };
  const kept = keep === 1 ? s1 : s2;
  const plane = keep === 2 ? [{ n: pc3.v, d: 0, color: PLASTER, opacity: 0.45 }] : [];
  push(
    keep === 2 ? 'Düzleme indirme' : 'Doğruya indirme',
    `Her nokta, seçilen ${keep === 2 ? 'düzleme' : 'doğruya'} dik olarak iniyor. İnce çubuklar kaybedilen bilgiyi gösterir.`,
    kept, centered,
    { planes: plane, rods: [...allRods.slice(0, keep), ...centered.map((p, i) => ({ a: p, b: projected[i], color: INK, r: 0.006 }))] },
    ramp
  );
  push(
    `Üç sayı yerine ${keep === 2 ? 'iki' : 'bir'}`,
    `Bilginin ${pct(kept)} kadarı kaldı. Renkler, noktaların 1. ana bileşendeki sırasını gösterir.`,
    kept, projected, { planes: plane, rods: allRods.slice(0, keep) }, ramp
  );
  return { steps, axes: axes.map((a) => a.v), values: axes.map((a) => a.value), projected };
}

const pca = {
  id: 'pca',
  name: 'PCA',
  group: 'reduce',
  ground: '#EBC4CC',
  tagline: 'Üç boyutu en az kayıpla ikiye indirir',
  about: 'Temel bileşenler analizi, verinin en çok yayıldığı yönleri bulur. Az yayılan yönleri atınca veri küçülür ama yapısı kalır.',
  formula: 'C v = λ v',
  formulaNote: 'C kovaryans matrisi, v aranan yön, λ o yöndeki yayılmadır. En büyük λ değerine sahip yönler tutulur.',
  good: 'Çok özellikli veriyi çizilebilir hâle getirir, gürültüyü azaltır.',
  bad: 'Yalnızca düz yönler bulur. Yeni eksenlerin anlamını yorumlamak zor olabilir.',
  axes: ['x₁', 'x₂', 'x₃'],
  metric: { series: [{ label: 'Korunan bilgi', color: INK }], percent: true },
  legend: [{ color: CLUSTER[0], label: '1. bileşen', shape: 'line' }, { color: CLUSTER[1], label: '2. bileşen', shape: 'line' }, { color: INK, label: '3. bileşen', shape: 'line' }],
  params: [
    param.slider('narrow', 'Bulutun genişliği', 0.1, 1, 0.05, 0.5, 2),
    param.slider('flat', 'Bulutun kalınlığı', 0.02, 1, 0.02, 0.16, 2),
    param.slider('n', 'Nokta sayısı', 40, 240, 20, 140),
    param.choice('keep', 'Kalan boyut', [{ value: 2, label: '2 boyut' }, { value: 1, label: '1 boyut' }], 2),
  ],
  experiments: [
    { label: 'Yuvarlak bulut ver', note: 'Her yön eşit önemliyse PCA bir şey kazandırmaz.', params: { narrow: 1, flat: 1, keep: 2 } },
    { label: 'Tek boyuta indir', note: 'Uzun ve ince bulutta kayıp azdır.', params: { narrow: 0.15, flat: 0.06, keep: 1 } },
  ],
  run,
};
export default pca;
