import { useEffect, useRef, useState } from 'react';

interface NumberDraftInputProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  round?: boolean;
  onChange: (next: number) => void;
}

export function NumberDraftInput({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  round = false,
  onChange,
}: NumberDraftInputProps) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const normalize = (raw: number) => {
    const clamped = Math.min(max, Math.max(min, raw));
    return round ? Math.round(clamped) : clamped;
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={focused ? draft : String(value)}
        onFocus={() => {
          setFocused(true);
          dirtyRef.current = false;
          setDraft(String(value));
        }}
        onChange={(event) => {
          const text = event.target.value;
          dirtyRef.current = true;
          setDraft(text);
          if (text.trim() === '') return;
          const parsed = Number(text);
          if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
            onChange(round ? Math.round(parsed) : parsed);
          }
        }}
        onBlur={(event) => {
          setFocused(false);
          if (!dirtyRef.current) return;
          dirtyRef.current = false;
          const text = event.currentTarget.value;
          const parsed = Number(text);
          if (text.trim() === '' || !Number.isFinite(parsed)) {
            onChange(value);
          } else {
            onChange(normalize(parsed));
          }
        }}
      />
    </div>
  );
}
