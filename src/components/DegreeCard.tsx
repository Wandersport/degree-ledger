import type { CurrencyCode, DegreeOption, DegreeProjection, DisplayMode } from '../model/types.ts';
import { formatMoney, formatPercent, formatYears } from '../model/currency.ts';
import { displayDegreeName } from '../model/defaults.ts';
import { getUnsustainedDipYear } from '../model/math.ts';
import { SERIES_COLORS } from '../model/report.ts';
import { MoneyInput } from './MoneyInput.tsx';
import { NumberDraftInput } from './NumberDraftInput.tsx';

interface DegreeCardProps {
  projection: DegreeProjection;
  index: number;
  canRemove: boolean;
  currency: CurrencyCode;
  exchangeRate: number;
  displayMode: DisplayMode;
  onUpdate: (next: DegreeOption) => void;
  onRemove: (id: string) => void;
}

export function DegreeCard({
  projection,
  index,
  canRemove,
  currency,
  exchangeRate,
  displayMode,
  onUpdate,
  onRemove,
}: DegreeCardProps) {
  const { degree } = projection;
  const safeName = displayDegreeName(degree, index);
  const accent = SERIES_COLORS[index % SERIES_COLORS.length]!;
  const prefix = `deg-${degree.id}`;
  const unfundedYr1 = projection.annualUnfundedGapYear1;
  const surplusYr1 = projection.annualSurplusYear1;
  const isReal = displayMode === 'real';
  const breakEvenPostGrad = isReal
    ? projection.breakEvenRealPostGrad
    : projection.breakEvenNominalPostGrad;
  const dipYear = getUnsustainedDipYear(projection, displayMode);
  const year10NetWorth = isReal
    ? projection.year10NetWorthReal
    : projection.year10NetWorthNominal;

  const patch = (updates: Partial<DegreeOption>) => onUpdate({ ...degree, ...updates });

  return (
    <article
      className="degree-card"
      style={{ borderTopColor: accent }}
      aria-labelledby={`${prefix}-heading`}
    >
      <div className="degree-card-header">
        <div className="degree-title-fields">
          <h3 id={`${prefix}-heading`} className="sr-only">
            {safeName} scenario
          </h3>
          <label htmlFor={`${prefix}-name`} className="sr-only">
            Degree option {index + 1} name
          </label>
          <input
            id={`${prefix}-name`}
            className="degree-name-input"
            type="text"
            value={degree.name}
            maxLength={80}
            placeholder={`Option ${index + 1}`}
            onChange={(event) => patch({ name: event.target.value })}
          />
          <label htmlFor={`${prefix}-note`} className="sr-only">
            Degree option {index + 1} program note
          </label>
          <input
            id={`${prefix}-note`}
            className="degree-note-input"
            type="text"
            value={degree.trackNote}
            maxLength={120}
            placeholder="Program format or housing note"
            onChange={(event) => patch({ trackNote: event.target.value })}
          />
        </div>
        <button
          type="button"
          className="btn btn-danger btn-sm no-print"
          disabled={!canRemove}
          onClick={() => onRemove(degree.id)}
          aria-label={`Remove ${safeName}`}
          title={canRemove ? `Remove ${safeName}` : 'At least one degree is required'}
        >
          Remove
        </button>
      </div>

      <span
        className={`status-badge ${
          unfundedYr1 > 0.5 || projection.totalUnfundedCostNominal > 0.5
            ? 'badge-warn'
            : projection.amortization.balanceAtGraduation === 0
              ? 'badge-ok'
              : 'badge-neutral'
        }`}
      >
        {unfundedYr1 > 0.5
          ? `Unfunded gap: ${formatMoney(unfundedYr1, currency, exchangeRate)}/yr`
          : projection.totalUnfundedCostNominal > 0.5
            ? `Later-yr gap: ${formatMoney(projection.totalUnfundedCostNominal, currency, exchangeRate)} total`
            : surplusYr1 > 0.5
              ? `Surplus cash: ${formatMoney(surplusYr1, currency, exchangeRate)}/yr`
              : 'Fully funded each year'}
      </span>

      <fieldset className="fieldset-group">
        <legend>Program &amp; Annual Costs</legend>
        <div className="fields-2col">
          <NumberDraftInput
            id={`${prefix}-years`}
            label="Duration (yrs)"
            value={degree.years}
            min={1}
            max={6}
            step={1}
            round
            onChange={(years) => patch({ years })}
          />
          <MoneyInput
            id={`${prefix}-tuition`}
            label="Tuition / yr"
            valueEur={degree.tuition}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(tuition) => patch({ tuition })}
          />
          <MoneyInput
            id={`${prefix}-housing`}
            label="Housing / yr"
            valueEur={degree.housing}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(housing) => patch({ housing })}
          />
          <MoneyInput
            id={`${prefix}-living`}
            label="Living / yr"
            valueEur={degree.living}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(living) => patch({ living })}
          />
        </div>
      </fieldset>

      <fieldset className="fieldset-group">
        <legend>Non-Loan Funding &amp; Work</legend>
        <div className="fields-2col">
          <MoneyInput
            id={`${prefix}-grants`}
            label="Grants / yr"
            valueEur={degree.grants}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(grants) => patch({ grants })}
          />
          <MoneyInput
            id={`${prefix}-scholarships`}
            label="Scholarships / yr"
            valueEur={degree.scholarships}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(scholarships) => patch({ scholarships })}
          />
          <div style={{ gridColumn: '1 / -1' }}>
            <MoneyInput
              id={`${prefix}-work`}
              label="Part-time work net / yr"
              valueEur={degree.partTimeWork}
              currency={currency}
              exchangeRate={exchangeRate}
              onChangeEur={(partTimeWork) => patch({ partTimeWork })}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="fieldset-group">
        <legend>Student Loan &amp; Career Outcome</legend>
        <div className="fields-2col">
          <MoneyInput
            id={`${prefix}-loan`}
            label="Loan / yr"
            valueEur={degree.loanBorrowing}
            currency={currency}
            exchangeRate={exchangeRate}
            onChangeEur={(loanBorrowing) => patch({ loanBorrowing })}
          />
          <NumberDraftInput
            id={`${prefix}-apr`}
            label="Loan APR (%)"
            value={degree.apr}
            min={0}
            max={35}
            step={0.1}
            onChange={(apr) => patch({ apr })}
          />
          <NumberDraftInput
            id={`${prefix}-term`}
            label="Repay term (yrs)"
            value={degree.repaymentYears}
            min={1}
            max={30}
            step={1}
            round
            onChange={(repaymentYears) => patch({ repaymentYears })}
          />
          <MoneyInput
            id={`${prefix}-salary`}
            label="Starting salary / yr"
            valueEur={degree.startingSalary}
            currency={currency}
            exchangeRate={exchangeRate}
            step={500}
            onChangeEur={(startingSalary) => patch({ startingSalary })}
          />
        </div>
      </fieldset>

      <div className="degree-summary-box" aria-label={`${safeName} live summary`}>
        <div className="summary-kv">
          <span className="summary-k">Debt at graduation</span>
          <span className="summary-v">
            {formatMoney(projection.amortization.balanceAtGraduation, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">Monthly payment ({formatPercent(projection.effectiveApr, 2)})</span>
          <span className="summary-v">
            {formatMoney(projection.amortization.monthlyPayment, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">Total interest (incl. study)</span>
          <span className="summary-v">
            {formatMoney(projection.amortization.totalInterestAll, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">Total unfunded cost</span>
          <span className={`summary-v ${projection.totalUnfundedCostNominal > 0.5 ? 'warn' : 'ok'}`}>
            {formatMoney(projection.totalUnfundedCostNominal, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">In-school interest</span>
          <span className="summary-v">
            {formatMoney(projection.amortization.inSchoolInterestAccrued, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">Opportunity cost (real)</span>
          <span className="summary-v">
            {formatMoney(projection.totalOpportunityCostReal, currency, exchangeRate)}
          </span>
        </div>
        <div className="summary-kv">
          <span className="summary-k">Break-even (post-grad, {isReal ? 'real' : 'nom.'})</span>
          <span className="summary-v">{formatYears(breakEvenPostGrad)}</span>
          {dipYear !== null && (
            <span className="cell-note">Not sustained (dips Yr {dipYear})</span>
          )}
        </div>
        <div className="summary-kv">
          <span className="summary-k">Year 10 net worth ({isReal ? 'real' : 'nom.'})</span>
          <span className={`summary-v ${year10NetWorth >= 0 ? 'ok' : 'warn'}`}>
            {formatMoney(year10NetWorth, currency, exchangeRate)}
          </span>
        </div>
      </div>
    </article>
  );
}
