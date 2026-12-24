import { ALGORITHMS, defaults } from '.';
import kmeans from './kmeans';
import dbscan from './dbscan';
import knn from './knn';
import tree from './tree';
import svm from './svm';
import neural from './neural';
import linear from './linear';
import { SURFACES, descend } from './descent';
import pca from './pca';
import { dist, dot, makeCloud } from './core';

const go = (algo, params = {}, seed = 1) => algo.run({ ...defaults(algo), seed, ...params });
const SEEDS = [1, 2, 3, 4, 5, 6];
const last = (r) => r.steps[r.steps.length - 1];

const finite = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (ArrayBuffer.isView(value) || Array.isArray(value)) return Array.from(value).every(finite);
  if (value && typeof value === 'object') return Object.values(value).every(finite);
  return true;
};

// Every setting at both ends, plus every experiment, must give drawable frames.
const variants = (algo) => [
  {},
  ...algo.experiments.map((e) => e.params),
  ...algo.params.flatMap((p) =>
    (p.type === 'slider' ? [p.min, p.max] : p.options.map((o) => o.value)).map((v) => ({ [p.key]: v }))
  ),
];

test.each(ALGORITHMS.map((a) => [a.id, a]))('%s gives finite frames for every setting', (_, algo) => {
  variants(algo).forEach((params) => {
    const { steps } = go(algo, params);
    expect(steps.length).toBeGreaterThan(2);
    steps.forEach((s) => {
      expect(s.title && s.text).toBeTruthy();
      expect(`${s.title} ${s.text}`).not.toMatch(/undefined|NaN/);
      if (s.metric) expect(s.metric).toHaveLength(algo.metric.series.length);
    });
    [0, Math.floor(steps.length / 2), steps.length - 1].forEach((i) => expect(finite(steps[i].frame())).toBe(true));
  });
});

test('same seed gives the same run', () => {
  expect(go(kmeans, {}, 9).steps.map((s) => s.metric)).toEqual(go(kmeans, {}, 9).steps.map((s) => s.metric));
});

test('k-means never raises J and ends with each point at its nearest centre', () => {
  SEEDS.forEach((seed) =>
    ['random', 'plus'].forEach((init) => {
      const r = go(kmeans, { init, k: 5 }, seed);
      const J = r.steps.filter((s) => s.metric).map((s) => s.metric[0]);
      J.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual(J[i] + 1e-9));
      const { centers, labels } = last(r);
      makeCloud('blobs', 140, seed, 4).forEach(({ p }, i) => {
        const d = centers.map((c) => dist(p, c));
        expect(d[labels[i]]).toBeCloseTo(Math.min(...d), 9);
      });
    })
  );
});

test('DBSCAN separates the rings and the core; k-means cannot split the rings', () => {
  SEEDS.forEach((seed) => {
    expect(go(dbscan, {}, seed).clusters).toBe(2);
    const core = go(dbscan, dbscan.experiments[0].params, seed);
    expect(core.clusters).toBe(2);
    expect(go(dbscan, dbscan.experiments[1].params, seed).clusters).toBe(1);
    const truth = makeCloud('rings', 160, seed).map((d) => d.label);
    const { labels } = last(go(kmeans, kmeans.experiments[0].params, seed));
    const same = labels.filter((l, i) => l === truth[i]).length / 160;
    expect(Math.max(same, 1 - same)).toBeLessThan(0.95);
  });
});

test('k-NN votes add up and follow the query', () => {
  const r = go(knn, { k: 7 });
  expect(r.votes.reduce((a, b) => a + b, 0)).toBe(7);
  expect(go(knn, { qx: -0.5, qy: -0.25, qz: 0.35, spread: 0.1 }).winner).toBe(0);
  expect(go(knn, { qx: 0.5, qy: -0.3, qz: 0.3, spread: 0.1 }).winner).toBe(1);
});

test('tree accuracy never drops and corners are solved with depth', () => {
  SEEDS.forEach((seed) => {
    const acc = go(tree, { depth: 6, minLeaf: 1 }, seed).steps.map((s) => s.metric[0]);
    acc.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(acc[i] - 1e-9));
    expect(last(go(tree, { depth: 1 }, seed)).leaves).toBe(2);
    expect(last(go(tree, tree.experiments[1].params, seed)).metric[0]).toBeGreaterThan(0.85);
  });
});

test('SVM separates separable data; a smaller C widens the margin', () => {
  SEEDS.forEach((seed) => {
    const clean = go(svm, { spread: 0.1, gap: 1.6 }, seed);
    expect(last(clean).wrong).toBe(0);
    expect(last(go(svm, { C: 0.1 }, seed)).metric[0]).toBeGreaterThan(last(go(svm, { C: 10 }, seed)).metric[0]);
  });
});

test('network learns the circle; one neuron cannot', () => {
  SEEDS.forEach((seed) => {
    expect(last(go(neural, {}, seed)).accuracy).toBeGreaterThan(0.95);
    expect(last(go(neural, neural.experiments[0].params, seed)).accuracy).toBeLessThan(0.9);
    expect(last(go(neural, neural.experiments[1].params, seed)).accuracy).toBeGreaterThan(0.95);
  });
});

test('regression reaches the least-squares gradient of zero, and diverges when too fast', () => {
  SEEDS.forEach((seed) => {
    const r = go(linear, { lr: 0.6 }, seed);
    const [a, b, c] = last(r).weights;
    const e = r.points.map((p) => a * p[0] + b * p[2] + c - p[1]);
    [(p) => p[0], (p) => p[2], () => 1].forEach((f) =>
      expect(Math.abs(e.reduce((s, v, i) => s + v * f(r.points[i]), 0) / e.length)).toBeLessThan(1e-3)
    );
    expect(last(go(linear, linear.experiments[0].params, seed)).diverged).toBe(true);
  });
});

test('all optimisers reach the bottom of the bowl', () => {
  ['sgd', 'momentum', 'adam'].forEach((m) => {
    const p = descend(SURFACES.bowl, m, [0.9, 0.8], 0.05, 0.8, 400);
    expect(SURFACES.bowl(...p[400])).toBeLessThan(1e-2);
  });
});

test('PCA axes are orthonormal, ordered, and the projection is flat', () => {
  SEEDS.forEach((seed) => {
    const { axes, values, projected } = go(pca, {}, seed);
    axes.forEach((u, i) => axes.forEach((v, j) => expect(dot(u, v)).toBeCloseTo(i === j ? 1 : 0, 6)));
    expect(values[0]).toBeGreaterThanOrEqual(values[1]);
    expect(values[1]).toBeGreaterThanOrEqual(values[2]);
    projected.forEach((p) => expect(dot(p, axes[2])).toBeCloseTo(0, 6));
  });
});
