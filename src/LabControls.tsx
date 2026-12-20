import type { ReactNode } from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  digits?: number;
  onChange: (v: number) => void;
  id?: string;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  digits = 2,
  onChange,
  id,
}: SliderControlProps) {
  const inputId = id || `slider-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={inputId} className="text-slate-300 truncate">
          {label}
        </label>
        <span className="font-mono text-cyan-300 tabular-nums shrink-0">
          {value.toFixed(digits)}
          {unit ? <span className="text-slate-400 ml-0.5">{unit}</span> : null}
        </span>
      </div>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mech-slider"
      />
    </div>
  );
}

interface TelemetryRowProps {
  label: string;
  value: string;
  unit?: string;
  tone?: 'default' | 'cyan' | 'amber' | 'emerald' | 'rose';
}

const toneClasses: Record<NonNullable<TelemetryRowProps['tone']>, string> = {
  default: 'text-slate-100',
  cyan: 'text-cyan-300',
  amber: 'text-amber-300',
  emerald: 'text-emerald-300',
  rose: 'text-rose-300',
};

export function TelemetryRow({
  label,
  value,
  unit,
  tone = 'default',
}: TelemetryRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-1 border-b border-slate-800/70 last:border-b-0">
      <span className="text-xs text-slate-400 truncate">{label}</span>
      <span className={`font-mono text-xs font-medium tabular-nums shrink-0 ${toneClasses[tone]}`}>
        {value}
        {unit ? <span className="text-[11px] text-slate-500 ml-1">{unit}</span> : null}
      </span>
    </div>
  );
}

export function PanelSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2 pb-3 border-b border-slate-800/80 last:border-b-0 last:pb-0">
      <h3 className="text-[11px] font-mono font-medium text-slate-400 tracking-wide">
        {title}
      </h3>
      {children}
    </div>
  );
}

export function ToggleChip({
  label,
  active,
  onClick,
  color = 'cyan',
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  color?: 'cyan' | 'amber' | 'emerald' | 'rose';
}) {
  const activeStyle =
    color === 'amber'
      ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
      : color === 'emerald'
      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
      : color === 'rose'
      ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
      : 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors whitespace-nowrap cursor-pointer ${
        active
          ? activeStyle
          : 'bg-slate-900/70 border-slate-700/70 text-slate-400 hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}

export function ModeTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 p-1 rounded bg-[#050811] border border-slate-800/90">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`flex-1 min-w-[70px] px-2 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            value === opt.id
              ? 'bg-cyan-600/90 text-white'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
