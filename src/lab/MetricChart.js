import React from 'react';
import { fmt, pct } from '../algorithms/core';

const W = 320;
const H = 96;

export default function MetricChart({ metric, steps, index }) {
  const values = steps.flatMap((s) => s.metric || []);
  if (!values.length) return null;
  const top = metric.percent ? 1 : Math.max(...values) || 1;
  const x = (i) => 6 + (i / Math.max(1, steps.length - 1)) * (W - 12);
  const y = (v) => H - 6 - (v / top) * (H - 12);
  const now = steps[index].metric;
  const show = (v) => (metric.percent ? pct(v) : fmt(v, 3));

  return (
    <figure className="metric">
      <figcaption>
        {metric.series.map((s, j) => (
          <span key={s.label} className="metric-row">
            <span className="metric-name">
              {metric.series.length > 1 && <i style={{ background: s.color }} />}
              {s.label}
            </span>
            <b>{now ? show(now[j]) : 'henüz yok'}</b>
          </span>
        ))}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" preserveAspectRatio="none">
        <path className="metric-base" d={`M0 ${H - 5}H${W}`} />
        {metric.series.map((s, j) => {
          const pts = steps.map((st, i) => st.metric && [x(i), y(st.metric[j])]);
          const line = (list) => list.filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
          return (
            <g key={s.label} stroke={s.color}>
              <path className="metric-all" d={line(pts)} />
              <path className="metric-done" d={line(pts.slice(0, index + 1))} />
            </g>
          );
        })}
        <path className="metric-now" d={`M${x(index)} 0V${H}`} />
      </svg>
    </figure>
  );
}
