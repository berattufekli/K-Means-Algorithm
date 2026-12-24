import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { advance, clipPlane, plan } from './tween';

const S = 3; // unit cube to world
const LIFT = 3.45; // height of the cube's centre above the plate
const EDGE = 3.45;
const FOV = 28;
const FIT = 5.6;
const HOME = new THREE.Vector3(0.62, 0.4, 1).normalize();
const TARGET = new THREE.Vector3(0, 2.75, 0);
const BALL = 0.125;
const UP = new THREE.Vector3(0, 1, 0);
const INK = '#17263C';

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const LISTS = ['points', 'markers', 'rods', 'spheres', 'planes', 'boxes'];

export class Stage {
  constructor(canvas, { controls = true, autoRotate = false, axes = null, pixelRatio, onRender } = {}) {
    this.canvas = canvas;
    this.onRender = onRender;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(pixelRatio || Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.lists = Object.fromEntries(LISTS.map((k) => [k, []]));
    this.disposables = [];
    this.tween = null;
    this.raf = 0;

    this.buildSet();
    this.buildPools();
    if (axes) this.setAxes(axes);

    if (controls) {
      this.controls = new OrbitControls(this.camera, canvas);
      Object.assign(this.controls, {
        enableDamping: true, dampingFactor: 0.08, enablePan: false,
        minDistance: 7, maxDistance: 60, maxPolarAngle: 1.52, minPolarAngle: 0.15,
        autoRotate, autoRotateSpeed: 0.7,
      });
      this.controls.target.copy(TARGET);
      this.controls.addEventListener('change', this.invalidate);
      this.controls.addEventListener('start', () => { this.touched = true; });
    }
    this.resetCamera();
  }

  keep(x) {
    this.disposables.push(x);
    return x;
  }

  buildSet() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTarget = this.keep(pmrem.fromScene(room, 0.04));
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.3;
    room.dispose();
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b9c3cf', 0.7));
    const sun = new THREE.DirectionalLight('#fffaf0', 1.75);
    sun.position.set(-3, 14, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 32 });
    this.scene.add(sun);
    this.sun = sun;

    this.plateMat = this.keep(new THREE.MeshStandardMaterial({ roughness: 0.85 }));
    const plate = new THREE.Mesh(this.keep(new RoundedBoxGeometry(7.5, 0.34, 7.5, 5, 0.13)), this.plateMat);
    plate.position.y = -0.17;
    plate.receiveShadow = true;
    plate.castShadow = true;
    this.scene.add(plate);

    const floor = new THREE.Mesh(
      this.keep(new THREE.PlaneGeometry(60, 60)),
      this.keep(new THREE.ShadowMaterial({ opacity: 0.17, color: INK }))
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.345;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = [];
    for (let i = -2; i <= 2; i++) {
      const v = (i * EDGE) / 3;
      grid.push(v, 0.006, -EDGE, v, 0.006, EDGE, -EDGE, 0.006, v, EDGE, 0.006, v);
    }
    const gridGeo = this.keep(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    this.scene.add(new THREE.LineSegments(gridGeo, this.keep(new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.1 }))));

    const axisGeo = this.keep(new THREE.CylinderGeometry(0.022, 0.022, 1, 10));
    const axisMat = this.keep(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 }));
    const tall = LIFT + S;
    [
      [[0, 0.02, -EDGE], [0, 0, Math.PI / 2], EDGE * 2],
      [[-EDGE, 0.02, 0], [Math.PI / 2, 0, 0], EDGE * 2],
      [[-EDGE, tall / 2, -EDGE], [0, 0, 0], tall],
    ].forEach(([p, r, len]) => {
      const m = new THREE.Mesh(axisGeo, axisMat);
      m.position.set(...p);
      m.rotation.set(...r);
      m.scale.y = len;
      this.scene.add(m);
    });
  }

  buildPools() {
    const instanced = (geo, count, mat) => {
      const m = new THREE.InstancedMesh(this.keep(geo), this.keep(mat), count);
      m.count = 0;
      m.frustumCulled = false;
      m.setColorAt(0, new THREE.Color());
      this.scene.add(m);
      return m;
    };
    this.balls = instanced(new THREE.SphereGeometry(BALL, 28, 20), 320, new THREE.MeshStandardMaterial({ roughness: 0.42 }));
    this.balls.castShadow = true;
    this.balls.receiveShadow = true;
    this.gems = instanced(new THREE.OctahedronGeometry(0.4), 12, new THREE.MeshStandardMaterial({ roughness: 0.65, flatShading: true }));
    this.gems.castShadow = true;
    this.sticks = instanced(new THREE.CylinderGeometry(1, 1, 1, 8, 1), 700, new THREE.MeshStandardMaterial({ roughness: 0.7 }));

    this.ballGeo = this.keep(new THREE.SphereGeometry(1, 40, 28));
    this.boxGeo = this.keep(new THREE.BoxGeometry(1, 1, 1));
    this.boxEdges = this.keep(new THREE.EdgesGeometry(this.boxGeo));
    this.pools = { spheres: [], planes: [], boxes: [] };
  }

  glass() {
    return this.keep(new THREE.MeshStandardMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6,
    }));
  }

  slot(kind, i) {
    const pool = this.pools[kind];
    if (!pool[i]) {
      const mat = this.glass();
      if (kind === 'spheres') mat.side = THREE.FrontSide;
      const geo = kind === 'spheres' ? this.ballGeo : kind === 'boxes' ? this.boxGeo : this.keep(new THREE.BufferGeometry());
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2 + i;
      if (kind !== 'spheres') {
        const lineMat = this.keep(new THREE.LineBasicMaterial({ transparent: true }));
        mesh.outline = kind === 'boxes'
          ? new THREE.LineSegments(this.boxEdges, lineMat)
          : new THREE.LineLoop(this.keep(new THREE.BufferGeometry()), lineMat);
        mesh.outline.frustumCulled = false;
        mesh.add(mesh.outline);
      }
      if (kind === 'planes') {
        // A plane cut by a box has six corners at most.
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18), 3));
        geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
        mesh.outline.geometry.setAttribute('position', geo.getAttribute('position'));
        mesh.frustumCulled = false;
      }
      this.scene.add(mesh);
      pool[i] = mesh;
    }
    return pool[i];
  }

  setTheme(ground) {
    this.plateMat.color.set(ground).lerp(new THREE.Color('#ffffff'), 0.66);
    this.invalidate();
  }

  // Axis names are drawn on small canvases so they can sit in the 3D scene.
  setAxes(names) {
    (this.labels || []).forEach((s) => {
      this.scene.remove(s);
      s.material.map.dispose();
      s.material.dispose();
    });
    const at = [[EDGE + 0.5, 0.2, -EDGE], [-EDGE, LIFT + S + 0.42, -EDGE], [-EDGE, 0.2, EDGE + 0.5]];
    this.labels = names.map((text, i) => {
      const c = document.createElement('canvas');
      const font = "600 52px 'Atkinson Hyperlegible Next Variable', sans-serif";
      const g = c.getContext('2d');
      g.font = font;
      c.width = Math.ceil(g.measureText(text).width) + 16;
      c.height = 76;
      g.font = font;
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, c.width / 2, 38);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      s.scale.set((c.width / 76) * 0.56, 0.56, 1);
      s.position.set(...at[i]);
      this.scene.add(s);
      return s;
    });
    this.invalidate();
  }

  show(frame, duration = 650) {
    LISTS.forEach((k) => {
      this.lists[k] = plan(k, this.lists[k], frame[k]);
    });
    this.planSurface(frame.surface);
    if (duration <= 0) {
      this.tween = null;
      this.apply(1);
    } else {
      this.tween = { start: performance.now(), duration };
    }
    this.invalidate();
  }

  planSurface(next) {
    if (!next) {
      if (this.surface) this.surface.mesh.visible = false;
      this.surfaceData = null;
      return;
    }
    if (!this.surface || this.surface.size !== next.size) {
      if (this.surface) this.scene.remove(this.surface.mesh);
      const geo = this.keep(new THREE.PlaneGeometry(2 * S, 2 * S, next.size - 1, next.size - 1));
      geo.rotateX(-Math.PI / 2);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(next.size ** 2 * 3), 3));
      const mat = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }));
      this.contour = { value: 0.2 };
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uStep = this.contour;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vH;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vH;\nuniform float uStep;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            float h = vH / uStep;
            float line = 1.0 - smoothstep(0.0, 1.4, abs(fract(h - 0.5) - 0.5) / max(fwidth(h), 1e-4));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.009, 0.02, 0.045), line * 0.34);`);
      };
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.surface = { mesh, size: next.size };
      this.surfaceData = null;
    }
    this.surface.mesh.visible = true;
    this.contour.value = next.contours * S;
    const prev = this.surfaceData;
    const to = next.heights;
    const from = prev ? prev.now : new Float32Array(to.length).fill((next.from + next.to) / 2);
    this.surfaceData = {
      from, to, now: from, meta: next,
      ramp: [next.low, next.mid, next.high].map((c) => new THREE.Color(c)),
    };
  }

  applySurface(t) {
    const d = this.surfaceData;
    if (!d || (d.settled && t >= 1)) return;
    d.now = t >= 1 ? d.to : d.to.map((v, i) => d.from[i] + (v - d.from[i]) * t);
    const geo = this.surface.mesh.geometry;
    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    const { from, to } = d.meta;
    const c = new THREE.Color();
    for (let i = 0; i < d.now.length; i++) {
      pos.array[i * 3 + 1] = d.now[i] * S + LIFT;
      const u = Math.min(1, Math.max(0, (d.now[i] - from) / (to - from)));
      if (u < 0.5) c.lerpColors(d.ramp[0], d.ramp[1], u * 2);
      else c.lerpColors(d.ramp[1], d.ramp[2], u * 2 - 1);
      c.toArray(col.array, i * 3);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
    d.settled = t >= 1;
  }

  apply(t) {
    LISTS.forEach((k) => advance(this.lists[k], t));
    if (t >= 1) LISTS.forEach((k) => { this.lists[k] = this.lists[k].filter((e) => !e.gone); });
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const b = new THREE.Vector3();
    const w = (v, i, out) => out.set(v[i] * S, v[i + 1] * S + LIFT, v[i + 2] * S);

    const dots = (mesh, list) => {
      mesh.count = Math.min(list.length, mesh.instanceMatrix.count);
      for (let i = 0; i < mesh.count; i++) {
        const { v } = list[i];
        m.compose(w(v, 0, p), q.identity(), s.setScalar(Math.max(v[6], 1e-4)));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.setRGB(v[3], v[4], v[5]));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    };
    dots(this.balls, this.lists.points);
    dots(this.gems, this.lists.markers);

    const rods = this.lists.rods;
    this.sticks.count = Math.min(rods.length, this.sticks.instanceMatrix.count);
    for (let i = 0; i < this.sticks.count; i++) {
      const { v } = rods[i];
      w(v, 0, p);
      w(v, 3, b).sub(p);
      const len = b.length();
      const r = len < 1e-5 ? 0 : v[9] * S;
      p.addScaledVector(b, 0.5);
      if (len > 1e-5) q.setFromUnitVectors(UP, b.divideScalar(len));
      m.compose(p, q, s.set(Math.max(r, 1e-6), Math.max(len, 1e-6), Math.max(r, 1e-6)));
      this.sticks.setMatrixAt(i, m);
      this.sticks.setColorAt(i, c.setRGB(v[6], v[7], v[8]));
    }
    this.sticks.instanceMatrix.needsUpdate = true;
    this.sticks.instanceColor.needsUpdate = true;

    const each = (kind, draw) => {
      const list = this.lists[kind];
      list.forEach((e, i) => draw(this.slot(kind, i), e.v));
      this.pools[kind].slice(list.length).forEach((mesh) => { mesh.visible = false; });
    };
    each('spheres', (mesh, v) => {
      mesh.visible = v[7] > 0.002 && v[3] > 0.002;
      w(v, 0, mesh.position);
      mesh.scale.setScalar(v[3] * S);
      mesh.material.color.setRGB(v[4], v[5], v[6]);
      mesh.material.opacity = v[7];
    });
    each('boxes', (mesh, v) => {
      mesh.visible = true;
      const gap = 0.03;
      mesh.scale.set(...[0, 1, 2].map((i) => Math.max(0.01, (v[i + 3] - v[i]) * S - gap)));
      mesh.position.set(((v[0] + v[3]) / 2) * S, ((v[1] + v[4]) / 2) * S + LIFT, ((v[2] + v[5]) / 2) * S);
      mesh.material.color.setRGB(v[6], v[7], v[8]);
      mesh.material.opacity = v[9];
      mesh.outline.material.color.copy(mesh.material.color);
      mesh.outline.material.opacity = 0.75;
    });
    each('planes', (mesh, v) => {
      const poly = v[13] > 0.002 ? clipPlane(v.slice(0, 3), v[3], v.slice(4, 7), v.slice(7, 10)) : [];
      mesh.visible = poly.length > 2;
      if (!mesh.visible) return;
      const pos = mesh.geometry.getAttribute('position');
      const nor = mesh.geometry.getAttribute('normal');
      const n = p.set(v[0], v[1], v[2]).normalize();
      if (n.y < 0) n.negate();
      poly.slice(0, 6).forEach((pt, i) => {
        pos.setXYZ(i, pt[0] * S, pt[1] * S + LIFT, pt[2] * S);
        nor.setXYZ(i, n.x, n.y, n.z);
      });
      pos.needsUpdate = true;
      nor.needsUpdate = true;
      const count = Math.min(6, poly.length);
      mesh.geometry.setDrawRange(0, (count - 2) * 3);
      mesh.outline.geometry.setDrawRange(0, count);
      mesh.material.color.setRGB(v[10], v[11], v[12]);
      mesh.material.opacity = v[13];
      mesh.outline.material.color.copy(mesh.material.color);
      mesh.outline.material.opacity = Math.min(1, v[13] * 2.2);
    });
    this.applySurface(t);
  }

  resize(width, height, insets) {
    if (!width || !height) return;
    if (insets) this.insets = { left: 0, right: 0, top: 0, bottom: 0, ...insets };
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const { left, right, top, bottom } = this.insets;
    this.camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height);
    if (!this.touched) this.resetCamera();
    this.invalidate();
  }

  setView(view) {
    this.view = view ? new THREE.Vector3(...view).normalize() : null;
    if (!this.touched) this.resetCamera();
  }

  resetCamera() {
    this.touched = false;
    const { left, right, top, bottom } = this.insets;
    const w = Math.max(80, (this.width || 1) - left - right);
    const h = Math.max(80, (this.height || 1) - top - bottom);
    const half = (Math.tan((FOV * Math.PI) / 360) * Math.min(w * 1.06, h)) / (this.height || 1);
    const dist = Math.min(58, (FIT * (this.view ? 1.18 : 1)) / Math.sin(Math.atan(half)));
    // Keep the current angle while auto-rotating; a resize should not make it jump.
    const dir = this.controls?.autoRotate && this.placed
      ? this.camera.position.clone().sub(TARGET).normalize()
      : this.view || HOME;
    this.camera.position.copy(TARGET).addScaledVector(dir, dist);
    this.camera.lookAt(TARGET);
    this.placed = true;
    this.controls?.update();
    this.invalidate();
  }

  invalidate = () => {
    if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.loop);
  };

  loop = (now) => {
    this.raf = 0;
    if (this.dead) return;
    if (this.tween) {
      const t = Math.min(1, Math.max(0, (now - this.tween.start) / this.tween.duration));
      if (t >= 1) this.tween = null;
      this.apply(t >= 1 ? 1 : ease(t));
      this.invalidate();
    }
    this.controls?.update();
    this.draw();
    if (this.controls?.autoRotate) this.invalidate();
  };

  draw() {
    this.renderer.render(this.scene, this.camera);
    this.onRender?.(this.canvas);
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.controls?.dispose();
    (this.labels || []).forEach((s) => {
      s.material.map.dispose();
      s.material.dispose();
    });
    this.disposables.forEach((d) => d.dispose());
    [this.balls, this.gems, this.sticks].forEach((m) => m.dispose());
    this.sun.dispose();
    this.renderer.dispose();
  }
}
