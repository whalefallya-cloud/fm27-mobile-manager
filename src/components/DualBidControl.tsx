import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clamp } from '../engine/utils';
import { tL, useLang } from '../i18n';

interface DualBidPreset {
  label: string;
  value: number;
}

interface DualBidControlProps {
  label: string;
  value: number;
  onChange: (nextValue: number) => void;
  min: number;
  max: number;
  step: number;
  formatDisplay: (v: number) => string;
  strictMax?: boolean;
  helperText?: string;
  presets?: DualBidPreset[];
  disabled?: boolean;
  unitHint?: string;
}

export const DualBidControl: React.FC<DualBidControlProps> = ({
  label,
  value,
  onChange,
  min,
  max,
  step,
  formatDisplay,
  strictMax = false,
  helperText,
  presets,
  disabled = false,
  unitHint
}) => {
  const lang = useLang();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(Math.round(value)));

  useEffect(() => {
    if (!editing) {
      setDraft(String(Math.round(value)));
    }
  }, [value, editing]);

  const effectiveSliderMax = Math.max(min + step, max, strictMax ? max : value);
  const clampedSliderVal = clamp(value, min, effectiveSliderMax);
  const progressPct =
    effectiveSliderMax > min
      ? clamp(((clampedSliderVal - min) / (effectiveSliderMax - min)) * 100, 0, 100)
      : 0;

  const commitValue = (rawNum: number) => {
    const floored = Math.max(min, Number.isFinite(rawNum) ? Math.round(rawNum) : min);
    const finalVal = strictMax ? Math.min(max, floored) : floored;
    onChange(finalVal);
    return finalVal;
  };

  return (
    <div className="fm-card rounded-2xl border border-slate-700/70 bg-slate-900/75 p-3 space-y-2.5 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12px] font-bold text-slate-200 truncate">{label}</div>
          {helperText && (
            <div className="text-[10px] text-slate-400 truncate mt-0.5">{helperText}</div>
          )}
        </div>
        <div className="shrink-0 text-right">
          <span className="inline-flex items-center rounded-lg px-2 py-0.5 text-[12px] font-black text-emerald-400 bg-emerald-500/12 border border-emerald-500/25">
            {formatDisplay(value)}
          </span>
        </div>
      </div>

      {/* Mode 1: Smooth interactive slider + step nudge */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || value <= min}
          onClick={() => commitValue(value - step)}
          aria-label={tL(lang, `减少${label}`, `Decrease ${label}`)}
          className="w-7 h-7 shrink-0 rounded-lg bg-slate-800/90 border border-slate-700 flex items-center justify-center text-slate-300 active:scale-95 disabled:opacity-40"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="relative flex-1 flex items-center">
          <input
            type="range"
            disabled={disabled}
            min={min}
            max={effectiveSliderMax}
            step={step}
            value={clampedSliderVal}
            onChange={(e) => commitValue(Number(e.target.value))}
            aria-label={tL(lang, `${label}滑动调节`, `${label} slider`)}
            style={{
              background: `linear-gradient(to right, var(--fm-accent, #10b981) ${progressPct}%, rgba(100,116,139,0.28) ${progressPct}%)`
            }}
            className="fm-range-slider w-full h-2 rounded-full appearance-none cursor-pointer accent-emerald-500 disabled:opacity-50"
          />
        </div>

        <button
          type="button"
          disabled={disabled || (strictMax && value >= max)}
          onClick={() => commitValue(value + step)}
          aria-label={tL(lang, `增加${label}`, `Increase ${label}`)}
          className="w-7 h-7 shrink-0 rounded-lg bg-slate-800/90 border border-slate-700 flex items-center justify-center text-slate-300 active:scale-95 disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode 2: Unrestricted direct manual numeric editing + quick chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex-1 min-w-[140px] flex items-center rounded-xl border border-slate-700 bg-slate-950/85 px-2.5 py-1.5 focus-within:border-emerald-500 transition-colors">
          <span className="text-[10px] font-bold text-slate-400 mr-1.5 shrink-0">{tL(lang, '自主填写', 'Custom')}</span>
          <input
            type="text"
            inputMode="numeric"
            disabled={disabled}
            value={draft}
            aria-label={tL(lang, `${label}手动输入`, `${label} manual input`)}
            onFocus={(e) => {
              setEditing(true);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^\d]/g, '');
              setDraft(cleaned);
              if (cleaned !== '') {
                commitValue(Number(cleaned));
              } else {
                onChange(min);
              }
            }}
            onBlur={() => {
              setEditing(false);
              const parsed = draft === '' ? min : Number(draft);
              const finalVal = commitValue(parsed);
              setDraft(String(finalVal));
            }}
            className="w-full bg-transparent text-right text-[12px] font-bold text-white outline-none tabular-nums"
          />
          {unitHint && (
            <span className="text-[10px] text-slate-400 ml-1 shrink-0">{unitHint}</span>
          )}
        </div>

        {presets &&
          presets.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={disabled}
              onClick={() => {
                const v = commitValue(p.value);
                setDraft(String(v));
              }}
              className="px-2 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-[10px] font-bold text-slate-200 active:scale-95 disabled:opacity-45"
            >
              {p.label}
            </button>
          ))}
      </div>
    </div>
  );
};
