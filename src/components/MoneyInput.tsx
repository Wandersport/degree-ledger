import { useEffect, useRef, useState } from 'react';
import type { CurrencyCode } from '../model/types.ts';
import { currencySymbol, displayToEur, eurToDisplay } from '../model/currency.ts';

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
  const displayValue = Math.round(eurToDisplay(valueEur, currency, exchangeRate));
  const [draft, setDraft] = useState(String(displayValue));
  const [focused, setFocused] = useState(false);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(Math.round(eurToDisplay(valueEur, currency, exchangeRate))));
    }
  }, [valueEur, currency, exchangeRate, focused]);

  const symbol = currencySymbol(currency);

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
        step={step}
        value={focused ? draft : String(displayValue)}
        onFocus={() => {
          setFocused(true);
          dirtyRef.current = false;
          setDraft(String(displayValue));
        }}
        onChange={(event) => {
          const text = event.target.value;
          dirtyRef.current = true;
          setDraft(text);
          if (text.trim() === '') return;
          const parsed = Number(text);
          if (Number.isFinite(parsed) && parsed >= min) {
            onChangeEur(displayToEur(parsed, currency, exchangeRate));
          }
        }}
        onBlur={(event) => {
          setFocused(false);
          if (!dirtyRef.current) return;
          dirtyRef.current = false;
          const text = event.currentTarget.value;
          const parsed = Number(text);
          if (text.trim() === '' || !Number.isFinite(parsed) || parsed < min) {
            onChangeEur(displayToEur(min, currency, exchangeRate));
          } else {
            onChangeEur(displayToEur(parsed, currency, exchangeRate));
          }
        }}
      />
    </div>
  );
}
