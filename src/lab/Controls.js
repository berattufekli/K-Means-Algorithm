import React, { useId } from 'react';
import { fmt } from '../algorithms/core';

export function Slider({ param, value, onChange }) {
  const id = useId();
  const fill = ((value - param.min) / (param.max - param.min)) * 100;
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{param.label}</label>
        <output htmlFor={id}>{fmt(value, param.digits)}</output>
      </div>
      <input
        id={id} type="range" min={param.min} max={param.max} step={param.step} value={value}
        style={{ '--fill': `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Choice({ label, options, value, onChange, hideLabel }) {
  const name = useId();
  return (
    <fieldset className="field choice">
      <legend className={hideLabel ? 'sr-only' : undefined}>{label}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
