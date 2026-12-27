import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { CurrencyCode } from '../model/types.ts';
import {
  currencySymbol,
  displayToEur,
  formatEditableMoney,
} from '../model/currency.ts';

interface MoneyInputProps {
  id: string;
  label: string;
  valueEur: number;
  currency: CurrencyCode;
  exchangeRate: number;
  min?: number;
  step?: number;
  onChangeEur: (nextEur: number) => void;
}

export function MoneyInput({
  id,
  label,
  valueEur,
  currency,
  exchangeRate,
  min = 0,
  step = 100,
  onChangeEur,
}: MoneyInputProps) {
  const formattedDisplay = formatEditableMoney(valueEur, currency, exchangeRate);
  const [draft, setDraft] = useState(formattedDisplay);
  const [focused, setFocused] = useState(false);
  const dirtyRef = useRef(false);
  const stepBaseEurRef = useRef<number | null>(null);

  useEffect(() => {
    if (!focused) {
      setDraft(formatEditableMoney(valueEur, currency, exchangeRate));
    }
  }, [valueEur, currency, exchangeRate, focused]);

  const symbol = currencySymbol(currency);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const delta = event.key === 'ArrowUp' ? step : -step;
    const minEur = displayToEur(min, currency, exchangeRate);
    let baseEur: number;
    if (stepBaseEurRef.current !== null) {
      baseEur = stepBaseEurRef.current;
    } else if (draft.trim() !== '' && Number.isFinite(Number(draft))) {
      const parsed = Number(draft);
      baseEur = parsed < min ? minEur : displayToEur(parsed, currency, exchangeRate);
    } else {
      baseEur = valueEur;
    }
    const rawNextEur = baseEur + displayToEur(delta, currency, exchangeRate);
    const nextEur = rawNextEur <= minEur + 1e-9 ? minEur : rawNextEur;
    dirtyRef.current = true;
    stepBaseEurRef.current = nextEur;
    setDraft(formatEditableMoney(nextEur, currency, exchangeRate));
    onChangeEur(nextEur);
  };

  return (
    <div className="field">
      <label htmlFor={id}>
        {label} ({symbol})
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        step="any"
        value={focused ? draft : formattedDisplay}
        onFocus={() => {
          setFocused(true);
          dirtyRef.current = false;
          stepBaseEurRef.current = valueEur;
          setDraft(formattedDisplay);
        }}
        onKeyDown={handleKeyDown}
        onChange={(event) => {
          const text = event.target.value;
          dirtyRef.current = true;
          stepBaseEurRef.current = null;
          setDraft(text);
          if (text.trim() === '') return;
          const parsed = Number(text);
          if (Number.isFinite(parsed) && parsed >= min) {
            onChangeEur(displayToEur(parsed, currency, exchangeRate));
          }
        }}
        onBlur={(event) => {
          setFocused(false);
          const hadStepped = stepBaseEurRef.current !== null;
          stepBaseEurRef.current = null;
          if (!dirtyRef.current || hadStepped) {
            dirtyRef.current = false;
            return;
          }
          dirtyRef.current = false;
          const text = event.currentTarget.value;
          const parsed = Number(text);
          if (text.trim() === '' || !Number.isFinite(parsed)) {
            setDraft(formattedDisplay);
            return;
          }
          if (parsed < min) {
            onChangeEur(displayToEur(min, currency, exchangeRate));
            return;
          }
          onChangeEur(displayToEur(parsed, currency, exchangeRate));
        }}
      />
    </div>
  );
}
