import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Stage } from './Stage';

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// Full-size canvas that owns a Stage. `insets` returns the pixels covered by UI.
const StageCanvas = forwardRef(function StageCanvas(
  { frame, axes, ground, view, insets, autoRotate = false, zoom = true, label, duration = 650 }, ref
) {
  const box = useRef(null);
  const canvas = useRef(null);
  const stage = useRef(null);
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({ resetCamera: () => stage.current?.resetCamera() }), []);

  useEffect(() => {
    let s;
    try {
      s = new Stage(canvas.current, { autoRotate });
    } catch (e) {
      setFailed(true);
      return undefined;
    }
    s.controls.enableZoom = zoom;
    stage.current = s;
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = box.current;
      s.resize(w, h, insetsRef.current?.(w, h));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      s.dispose();
      stage.current = null;
    };
  }, [autoRotate, zoom]);

  useEffect(() => {
    stage.current?.setTheme(ground);
    stage.current?.setView(view);
    let live = true;
    // Axis names are painted on canvas, so the web font has to be ready first.
    const paint = () => live && stage.current?.setAxes(axes);
    (document.fonts?.load("600 52px 'Atkinson Hyperlegible Next Variable'") ?? Promise.resolve()).then(paint, paint);
    return () => { live = false; };
  }, [axes, ground, view]);

  useEffect(() => {
    if (frame) stage.current?.show(frame, reducedMotion() ? 0 : duration);
  }, [frame, duration]);

  return (
    <div className="stage-canvas" ref={box}>
      {failed ? (
        <p className="stage-failed">3B sahne açılamadı. Tarayıcında WebGL kapalı olabilir. Donanım hızlandırmayı açıp sayfayı yenile.</p>
      ) : (
        <canvas ref={canvas} role="img" aria-label={label} />
      )}
    </div>
  );
});
export default StageCanvas;
