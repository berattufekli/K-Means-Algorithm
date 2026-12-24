import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Long runs get shorter steps, so every algorithm takes a similar time to watch.
export const stepTime = (count) => Math.min(1900, Math.max(210, 17000 / count));

export function usePlayer(steps, speed) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = steps.length - 1;
  const index = Math.min(at, last);
  const atEnd = useRef(false);
  const known = useRef(steps);

  // New settings: stay at the result if that is what is on screen, else keep the step.
  if (known.current !== steps) {
    known.current = steps;
    if (atEnd.current && at !== last) setAt(last);
  }
  useEffect(() => {
    atEnd.current = index === last;
  }, [index, last]);

  useEffect(() => {
    if (!playing) return undefined;
    if (index >= last) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setAt(index + 1), stepTime(steps.length) / speed);
    return () => clearTimeout(id);
  }, [playing, index, last, speed, steps.length]);

  const go = useCallback((i) => {
    setPlaying(false);
    setAt(Math.max(0, Math.min(last, i)));
  }, [last]);
  const toggle = useCallback(() => {
    if (!playing && index >= last) setAt(0);
    setPlaying(!playing);
  }, [playing, index, last]);
  const replay = useCallback(() => {
    atEnd.current = false;
    setAt(0);
    setPlaying(true);
  }, []);

  return useMemo(() => ({ index, last, playing, go, toggle, replay }), [index, last, playing, go, toggle, replay]);
}
