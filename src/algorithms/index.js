import kmeans from './kmeans';
import dbscan from './dbscan';
import knn from './knn';
import tree from './tree';
import svm from './svm';
import neural from './neural';
import linear from './linear';
import descent from './descent';
import pca from './pca';

export const ALGORITHMS = [kmeans, dbscan, knn, tree, svm, neural, linear, descent, pca];

export const GROUPS = [
  { id: 'cluster', name: 'Kümeleme', text: 'Etiketsiz veride grupları bulur.' },
  { id: 'classify', name: 'Sınıflandırma', text: 'Örneklerden öğrenip yeni noktaya sınıf verir.' },
  { id: 'optimize', name: 'Regresyon ve optimizasyon', text: 'Hatayı adım adım küçültür.' },
  { id: 'reduce', name: 'Boyut indirgeme', text: 'Veriyi daha az sayıyla anlatır.' },
];

export const defaults = (algo) => Object.fromEntries(algo.params.map((p) => [p.key, p.value]));
export const byId = (id) => ALGORITHMS.find((a) => a.id === id);
