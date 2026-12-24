import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { ALGORITHMS, byId, defaults } from '../algorithms';
import {
  ALGORITHM_ICONS, ArrowRightIcon, DieIcon, HouseIcon, PauseIcon, PlayIcon, RestartIcon,
  StepBackIcon, StepForwardIcon, ViewfinderIcon,
} from '../icons';
import StageCanvas, { reducedMotion } from '../scene/StageCanvas';
import { Choice, Slider } from './Controls';
import MetricChart from './MetricChart';
import { stepTime, usePlayer } from './usePlayer';
import './lab.css';

const SPEEDS = [{ value: 0.5, label: 'Yavaş' }, { value: 1, label: 'Normal' }, { value: 2.5, label: 'Hızlı' }];
// Room kept free for the step text above the model.
const insets = (w, h) => (w < 700 ? { top: h * 0.26, bottom: 32 } : { top: 96, bottom: 28 });

export default function Lab() {
  const { id } = useParams();
  const algo = byId(id);
  if (!algo) return <Navigate to="/" replace />;
  return <Workbench key={algo.id} algo={algo} />;
}

function Rail({ current }) {
  const nav = useRef(null);
  useEffect(() => {
    const el = nav.current?.querySelector('[aria-current="page"]');
    // On small screens the rail scrolls sideways; bring the open algorithm into view.
    if (el && nav.current.scrollWidth > nav.current.clientWidth) {
      nav.current.scrollLeft = el.offsetLeft - nav.current.clientWidth / 2 + el.clientWidth / 2;
    }
  }, [current]);
  return (
    <nav className="rail" aria-label="Algoritmalar" ref={nav}>
      <Link to="/" className="rail-item rail-home">
        <HouseIcon aria-hidden="true" />
        <span>Ana sayfa</span>
      </Link>
      {ALGORITHMS.map((a) => {
        const Icon = ALGORITHM_ICONS[a.id];
        return (
          <NavLink key={a.id} to={`/lab/${a.id}`} className="rail-item" style={{ '--ground': a.ground }}>
            <Icon aria-hidden="true" />
            <span>{a.name}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function Workbench({ algo }) {
  const [params, setParams] = useState(() => defaults(algo));
  const [seed, setSeed] = useState(1);
  const [speed, setSpeed] = useState(1);
  const stage = useRef(null);
  const deferred = useDeferredValue(params);
  const { steps } = useMemo(() => algo.run({ ...deferred, seed }), [algo, deferred, seed]);
  const player = usePlayer(steps, speed);
  const { index, last, playing, go, toggle, replay } = player;
  const step = steps[index];
  const frame = useMemo(() => step.frame(), [step]);

  useEffect(() => {
    document.title = `${algo.name}, 3 boyutlu anlatım`;
    if (reducedMotion()) return undefined;
    const t = setTimeout(replay, 900);
    return () => clearTimeout(t);
  }, [algo, replay]);

  const set = useCallback((patch) => setParams((p) => ({ ...p, ...patch })), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, button, a, select, textarea')) return;
      if (e.key === ' ') toggle();
      else if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, go, index]);

  const Icon = ALGORITHM_ICONS[algo.id];
  return (
    <div className="lab" style={{ '--ground': algo.ground }}>
      <Rail current={algo.id} />

      <main className="bench">
        <div className="bench-stage">
          <StageCanvas
            ref={stage} frame={frame} axes={algo.axes} ground={algo.ground} view={algo.view} insets={insets}
            duration={Math.min(700, (stepTime(steps.length) / speed) * 0.85)}
            label={`${algo.name} modeli. ${step.title}. ${step.text}`}
          />
          <div className="step" aria-live={playing ? 'off' : 'polite'}>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </div>
          <button type="button" className="icon-button camera" onClick={() => stage.current?.resetCamera()} aria-label="Kamerayı sıfırla" title="Kamerayı sıfırla">
            <ViewfinderIcon aria-hidden="true" />
          </button>
          <ul className="legend" aria-label="Renkler">
            {algo.legend.map((l) => (
              <li key={l.label}>
                <i className={l.shape || 'ball'} style={{ background: l.color }} />
                {l.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="transport" role="group" aria-label="Oynatma">
          <button type="button" className="play" onClick={toggle} aria-label={playing ? 'Duraklat' : 'Oynat'}>
            {playing ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
          </button>
          <button type="button" className="icon-button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Önceki adım" title="Önceki adım">
            <StepBackIcon aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" onClick={() => go(index + 1)} disabled={index === last} aria-label="Sonraki adım" title="Sonraki adım">
            <StepForwardIcon aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" onClick={replay} aria-label="Baştan oynat" title="Baştan oynat">
            <RestartIcon aria-hidden="true" />
          </button>
          <div className="scrub">
            <input
              type="range" min="0" max={last} value={index} aria-label="Adım"
              aria-valuetext={`${index + 1} / ${last + 1}, ${step.title}`}
              style={{ '--fill': `${(index / last) * 100}%` }}
              onChange={(e) => go(Number(e.target.value))}
            />
            <span className="scrub-count">{index + 1} / {last + 1}</span>
          </div>
          <Choice label="Hız" hideLabel options={SPEEDS} value={speed} onChange={setSpeed} />
        </div>
      </main>

      <aside className="panel" aria-label={`${algo.name} ayarları ve açıklaması`}>
        <header>
          <Icon className="panel-icon" aria-hidden="true" />
          <h1>{algo.name}</h1>
          <p>{algo.about}</p>
        </header>

        <section>
          <div className="panel-head">
            <h2>Ayarlar</h2>
            <button type="button" className="text-button" onClick={() => setSeed((s) => s + 1)}>
              <DieIcon aria-hidden="true" />
              Yeni veri üret
            </button>
          </div>
          {algo.params.map((p) =>
            p.type === 'slider' ? (
              <Slider key={p.key} param={p} value={params[p.key]} onChange={(v) => set({ [p.key]: v })} />
            ) : (
              <Choice key={p.key} label={p.label} options={p.options} value={params[p.key]} onChange={(v) => set({ [p.key]: v })} />
            )
          )}
        </section>

        <section>
          <MetricChart metric={algo.metric} steps={steps} index={index} />
        </section>

        <section>
          <h2>Kendin dene</h2>
          <ul className="experiments">
            {algo.experiments.map((e) => (
              <li key={e.label}>
                <button type="button" onClick={() => { set({ ...defaults(algo), ...e.params }); if (e.seed) setSeed(e.seed); replay(); }}>
                  <b>{e.label}</b>
                  <span>{e.note}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="theory">
          <h2>Hesabın özü</h2>
          <p className="formula">{algo.formula}</p>
          <p>{algo.formulaNote}</p>
          <dl>
            <dt>İyi olduğu yer</dt>
            <dd>{algo.good}</dd>
            <dt>Zorlandığı yer</dt>
            <dd>{algo.bad}</dd>
          </dl>
          {algo.classic && (
            <Link className="text-button" to={algo.classic.to}>
              {algo.classic.label}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          )}
        </section>
      </aside>
    </div>
  );
}
