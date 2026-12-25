import type { CurrencyCode, GlobalAssumptions, SensitivityControls } from '../model/types.ts';
import { formatPercent } from '../model/currency.ts';
import { MoneyInput } from './MoneyInput.tsx';
import { NumberDraftInput } from './NumberDraftInput.tsx';

interface AssumptionsBarProps {
  currency: CurrencyCode;
  exchangeRate: number;
  assumptions: GlobalAssumptions;
  sensitivity: SensitivityControls;
  onChangeAssumptions: (next: GlobalAssumptions) => void;
  onChangeSensitivity: (next: SensitivityControls) => void;
  onResetSensitivity: () => void;
}

export function AssumptionsBar({
  currency,
  exchangeRate,
  assumptions,
  sensitivity,
  onChangeAssumptions,
  onChangeSensitivity,
  onResetSensitivity,
}: AssumptionsBarProps) {
  const isDefaultSensitivity =
    sensitivity.aprDelta === 0 &&
    sensitivity.salaryDeltaPct === 0 &&
    sensitivity.inflationRate === 2.5;

  return (
    <div className="stack-col">
      <section className="panel" aria-labelledby="sensitivity-title">
        <div className="panel-header">
          <div>
            <h2 id="sensitivity-title">Sensitivity Stress Test</h2>
            <p className="panel-desc">Test how rate, pay, and inflation shifts move break-even and Year 10 wealth.</p>
          </div>
          <button
            type="button"
            className="btn btn-sm no-print"
            onClick={onResetSensitivity}
            disabled={isDefaultSensitivity}
          >
            Reset
          </button>
        </div>

        <div className="slider-row">
          <div className="slider-label-row">
            <label htmlFor="slider-apr">Interest rate shift (APR)</label>
            <output htmlFor="slider-apr" className="slider-output">
              {sensitivity.aprDelta >= 0 ? '+' : ''}
              {sensitivity.aprDelta.toFixed(2)} pp
            </output>
          </div>
          <input
            id="slider-apr"
            type="range"
            min={-3}
            max={5}
            step={0.25}
            value={sensitivity.aprDelta}
            onChange={(event) =>
              onChangeSensitivity({ ...sensitivity, aprDelta: Number(event.target.value) })
            }
          />
          <div className="slider-bounds">
            <span>-3.00 pp</span>
            <span>0.00</span>
            <span>+5.00 pp</span>
          </div>
        </div>

        <div className="slider-row">
          <div className="slider-label-row">
            <label htmlFor="slider-salary">Starting salary shift</label>
            <output htmlFor="slider-salary" className="slider-output">
              {sensitivity.salaryDeltaPct >= 0 ? '+' : ''}
              {sensitivity.salaryDeltaPct}%
            </output>
          </div>
          <input
            id="slider-salary"
            type="range"
            min={-30}
            max={30}
            step={1}
            value={sensitivity.salaryDeltaPct}
            onChange={(event) =>
              onChangeSensitivity({ ...sensitivity, salaryDeltaPct: Number(event.target.value) })
            }
          />
          <div className="slider-bounds">
            <span>-30%</span>
            <span>0%</span>
            <span>+30%</span>
          </div>
        </div>

        <div className="slider-row">
          <div className="slider-label-row">
            <label htmlFor="slider-inflation">Annual inflation rate</label>
            <output htmlFor="slider-inflation" className="slider-output">
              {formatPercent(sensitivity.inflationRate, 2)}
            </output>
          </div>
          <input
            id="slider-inflation"
            type="range"
            min={0}
            max={8}
            step={0.25}
            value={sensitivity.inflationRate}
            onChange={(event) =>
              onChangeSensitivity({ ...sensitivity, inflationRate: Number(event.target.value) })
            }
          />
          <div className="slider-bounds">
            <span>0.0%</span>
            <span>2.5%</span>
            <span>8.0%</span>
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="assumptions-title">
        <div className="panel-header">
          <div>
            <h2 id="assumptions-title">Baseline Assumptions</h2>
            <p className="panel-desc">Shared opportunity-cost rules applied equally to all options.</p>
          </div>
        </div>

        <div className="assumption-grid">
          <MoneyInput
            id="asm-alt-salary"
            label="Alt. salary / yr"
            valueEur={assumptions.alternativeSalary}
            currency={currency}
            exchangeRate={exchangeRate}
            step={500}
            onChangeEur={(next) =>
              onChangeAssumptions({ ...assumptions, alternativeSalary: next })
            }
          />
          <MoneyInput
            id="asm-living"
            label="Post-grad living / yr"
            valueEur={assumptions.baselineLivingCost}
            currency={currency}
            exchangeRate={exchangeRate}
            step={500}
            onChangeEur={(next) =>
              onChangeAssumptions({ ...assumptions, baselineLivingCost: next })
            }
          />
          <NumberDraftInput
            id="asm-tax"
            label="Effective tax (%)"
            value={assumptions.effectiveTaxRate}
            min={0}
            max={60}
            step={1}
            onChange={(effectiveTaxRate) =>
              onChangeAssumptions({ ...assumptions, effectiveTaxRate })
            }
          />
          <NumberDraftInput
            id="asm-growth"
            label="Wage growth (%/yr)"
            value={assumptions.annualSalaryGrowth}
            min={0}
            max={12}
            step={0.5}
            onChange={(annualSalaryGrowth) =>
              onChangeAssumptions({ ...assumptions, annualSalaryGrowth })
            }
          />
        </div>

        <div className="checkbox-row">
          <input
            id="asm-inschool"
            type="checkbox"
            checked={assumptions.inSchoolInterest}
            onChange={(event) =>
              onChangeAssumptions({
                ...assumptions,
                inSchoolInterest: event.target.checked,
              })
            }
          />
          <label htmlFor="asm-inschool">
            <strong>Accrue interest during study</strong> (unsubsidized loans compound monthly before graduation).
          </label>
        </div>
      </section>
    </div>
  );
}
