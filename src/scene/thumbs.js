import { Stage } from './Stage';
import { defaults } from '../algorithms';

// One hidden WebGL stage renders every catalogue tile, then copies the picture
// into the tile's own 2D canvas. Nine live WebGL contexts would be too many.
export class ThumbStudio {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.stage = new Stage(this.canvas, { controls: false, onRender: (src) => this.copy(src) });
    this.tile = null;
    this.runs = new Map();
  }

  copy(src) {
    const t = this.tile;
    if (!t) return;
    const g = t.canvas.getContext('2d');
    g.clearRect(0, 0, t.canvas.width, t.canvas.height);
    g.drawImage(src, 0, 0, t.canvas.width, t.canvas.height);
  }

  steps(algo) {
    if (!this.runs.has(algo.id)) this.runs.set(algo.id, algo.run({ ...defaults(algo), seed: 1 }).steps);
    return this.runs.get(algo.id);
  }

  use(algo, canvas) {
    clearInterval(this.timer);
    const { clientWidth: w, clientHeight: h } = canvas;
    const ratio = this.stage.renderer.getPixelRatio();
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    this.tile = { algo, canvas };
    this.stage.setTheme(algo.ground);
    this.stage.setView(algo.view);
    this.stage.resize(w, h, { bottom: h * 0.26, top: h * 0.02 });
  }

  still(algo, canvas) {
    this.use(algo, canvas);
    const steps = this.steps(algo);
    const at = algo.id === 'k-means' ? 2 : steps.length - 1;
    this.stage.show(steps[at].frame(), 0);
    // Draw now: the next tile may take the stage before the next frame.
    this.stage.draw();
  }

  play(algo, canvas) {
    this.use(algo, canvas);
    const steps = this.steps(algo);
    const every = Math.min(900, Math.max(90, 5200 / steps.length));
    let i = 0;
    const tick = () => {
      this.stage.show(steps[i].frame(), Math.min(600, every));
      i++;
      if (i >= steps.length) clearInterval(this.timer);
    };
    tick();
    this.timer = setInterval(tick, every);
  }

  dispose() {
    clearInterval(this.timer);
    this.tile = null;
    this.stage.dispose();
  }
}
