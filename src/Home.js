import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ALGORITHMS, GROUPS, defaults } from './algorithms';
import kmeans from './algorithms/kmeans';
import { ALGORITHM_ICONS, LogoIcon } from './icons';
import StageCanvas, { reducedMotion } from './scene/StageCanvas';
import { ThumbStudio } from './scene/thumbs';
import './home.css';

const heroInsets = (w, h) => (w < 860 ? { top: h * 0.5 } : { left: w * 0.44, top: 40, bottom: 20 });

// K-Means keeps running on the first screen, with new data on every round.
function useHeroRun() {
  const still = useMemo(reducedMotion, []);
  const [seed, setSeed] = useState(1);
  const steps = useMemo(() => kmeans.run({ ...defaults(kmeans), n: 160, seed }).steps, [seed]);
  const [at, setAt] = useState(still ? steps.length - 1 : 0);
  useEffect(() => {
    if (still) return undefined;
    const end = at >= steps.length - 1;
    const id = setTimeout(() => {
      if (end) setSeed((s) => s + 1);
      setAt(end ? 0 : at + 1);
    }, end ? 4200 : 1500);
    return () => clearTimeout(id);
  }, [at, steps, still]);
  return steps[Math.min(at, steps.length - 1)];
}

export default function Home() {
  const step = useHeroRun();
  const frame = useMemo(() => step.frame(), [step]);
  useEffect(() => {
    document.title = 'Makine öğrenmesi algoritmaları, 3 boyutlu';
  }, []);

  return (
    <div className="home">
      <header className="hero" style={{ background: kmeans.ground }}>
        <StageCanvas
          frame={frame} axes={kmeans.axes} ground={kmeans.ground} insets={heroInsets}
          autoRotate={!reducedMotion()} zoom={false} duration={900}
          label="K-Means algoritmasının renksiz noktaları kümelere ayırmasını gösteren 3 boyutlu model"
        />
        <nav className="top" aria-label="Site">
          <Link to="/" className="brand"><LogoIcon aria-hidden="true" />Algoritmalar</Link>
          <div>
            <a href="#algoritmalar">Tüm algoritmalar</a>
            <Link to="/kmeans">Kendi verin</Link>
          </div>
        </nav>
        <div className="hero-text">
          <h1>Makine öğrenmesini 3 boyutlu izle</h1>
          <p>Dokuz algoritma gözünün önünde adım adım çalışır. Ayarları değiştir, modeli çevir, istediğin adımda dur.</p>
          <div className="hero-actions">
            <Link className="button" to="/lab/k-means">K-Means ile başla</Link>
            <a className="button quiet" href="#algoritmalar">Algoritmaları gör</a>
          </div>
        </div>
      </header>
      <Catalogue />
      <footer className="foot">
        <p>Bütün hesaplar tarayıcında yapılır. Veriler her seferinde yeniden üretilen örneklerdir.</p>
        <p>
          Kendi sayılarını ya da CSV dosyanı 2 boyutlu denemek için <Link to="/kmeans">K-Means</Link> ve <Link to="/knn">k-NN</Link> hesaplayıcıları.
        </p>
      </footer>
    </div>
  );
}

function Catalogue() {
  const studio = useRef(null);
  const tiles = useRef(new Map());

  useEffect(() => {
    let s;
    try {
      s = new ThumbStudio();
    } catch (e) {
      return undefined; // Without WebGL the tiles still work as plain links.
    }
    studio.current = s;
    const algoOf = (el) => ALGORITHMS.find((a) => tiles.current.get(a.id) === el);
    const seen = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        seen.add(e.target);
        s.still(algoOf(e.target), e.target);
        io.unobserve(e.target);
      });
    }, { rootMargin: '300px' });
    const els = [...tiles.current.values()];
    els.forEach((el) => io.observe(el));
    let timer;
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(() => seen.forEach((el) => s.still(algoOf(el), el)), 200);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      io.disconnect();
      s.dispose();
      studio.current = null;
    };
  }, []);

  const wake = (a) => {
    if (!reducedMotion()) studio.current?.play(a, tiles.current.get(a.id));
  };
  const rest = (a) => {
    if (!reducedMotion()) studio.current?.still(a, tiles.current.get(a.id));
  };

  return (
    <main id="algoritmalar" className="catalogue">
      {GROUPS.map((g) => (
        <section key={g.id} className={`group group-${g.id}`} aria-labelledby={`g-${g.id}`}>
          <div className="group-head">
            <h2 id={`g-${g.id}`}>{g.name}</h2>
            <p>{g.text}</p>
          </div>
          <div className="tiles">
            {ALGORITHMS.filter((a) => a.group === g.id).map((a) => {
              const Icon = ALGORITHM_ICONS[a.id];
              return (
                <Link
                  key={a.id} to={`/lab/${a.id}`} className="tile" style={{ '--ground': a.ground }}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && wake(a)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && rest(a)}
                >
                  <canvas aria-hidden="true" ref={(el) => { if (el) tiles.current.set(a.id, el); }} />
                  <span className="tile-text">
                    <Icon aria-hidden="true" />
                    <strong>{a.name}</strong>
                    <span>{a.tagline}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
