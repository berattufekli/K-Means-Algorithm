import { ReactComponent as Centroid } from './centroid.svg';
import { ReactComponent as Radius } from './radius.svg';
import { ReactComponent as Neighbors } from './neighbors.svg';
import { ReactComponent as Branch } from './branch.svg';
import { ReactComponent as Divider } from './divider.svg';
import { ReactComponent as Network } from './network.svg';
import { ReactComponent as Trend } from './trend.svg';
import { ReactComponent as Bowl } from './bowl.svg';
import { ReactComponent as Axes } from './axes.svg';

export { ReactComponent as PlayIcon } from './play.svg';
export { ReactComponent as PauseIcon } from './pause.svg';
export { ReactComponent as StepForwardIcon } from './step-forward.svg';
export { ReactComponent as StepBackIcon } from './step-back.svg';
export { ReactComponent as RestartIcon } from './restart.svg';
export { ReactComponent as DieIcon } from './die.svg';
export { ReactComponent as ViewfinderIcon } from './viewfinder.svg';
export { ReactComponent as ArrowRightIcon } from './arrow-right.svg';
export { ReactComponent as HouseIcon } from './house.svg';
export { Centroid as LogoIcon };

export const ALGORITHM_ICONS = {
  'k-means': Centroid,
  dbscan: Radius,
  'k-nn': Neighbors,
  'karar-agaci': Branch,
  svm: Divider,
  'sinir-agi': Network,
  'dogrusal-regresyon': Trend,
  'gradyan-inisi': Bowl,
  pca: Axes,
};
