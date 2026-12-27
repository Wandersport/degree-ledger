import type { CurrencyCode, DegreeProjection } from '../model/types.ts';
import { formatMoney } from '../model/currency.ts';
import { displayDegreeName } from '../model/defaults.ts';

interface CostBreakdownChartProps {
  projections: DegreeProjection[];
  currency: CurrencyCode;
  exchangeRate: number;
}

const SEGMENTS = [
  { key: 'grantsWork', label: 'Grants, scholarships & work', color: '#194d3e' },
  { key: 'loans', label: 'Annual loan borrowing', color: '#9a6b25' },
  { key: 'unfunded', label: 'Unfunded gap (out of pocket)', color: '#8b2635' },
] as const;

export function CostBreakdownChart({
  projections,
  currency,
  exchangeRate,
}: CostBreakdownChartProps) {
  const maxTotal = Math.max(
    1000,
    ...projections.map((p) => p.annualStudyCostYear1),
  );

  const barWidth = 560;
  const barHeight = 28;

  return (
    <section id="funding" className="panel section-block" aria-labelledby="cost-chart-title">
      <div className="panel-header">
        <div>
          <h2 id="cost-chart-title">Annual Funding Mix &amp; Unfunded Cost Gaps</h2>
          <p className="panel-desc">
            Year 1 tuition, housing, and living costs compared against non-repayable aid, work, loans, and any remaining cash gap.
          </p>
        </div>
      </div>

      <div className="cost-rows">
        {projections.map((proj, idx) => {
          const name = displayDegreeName(proj.degree, idx);
          const totalCost = proj.annualStudyCostYear1;
          const nonLoanCovered = Math.min(totalCost, proj.annualNonLoanFundingYear1);
          const remainingAfterAid = Math.max(0, totalCost - nonLoanCovered);
          const loanCovered = Math.min(remainingAfterAid, proj.degree.loanBorrowing);
          const unfunded = Math.max(0, remainingAfterAid - loanCovered);
          const laterGap = unfunded <= 0.5 && proj.totalUnfundedCostNominal > 0.5;
          const surplus = proj.annualSurplusYear1;

          const wNonLoan = (nonLoanCovered / maxTotal) * barWidth;
          const wLoan = (loanCovered / maxTotal) * barWidth;
          const wUnfunded = (unfunded / maxTotal) * barWidth;

          const svgTitleId = `cost-svg-title-${proj.degree.id}`;
          const svgDescId = `cost-svg-desc-${proj.degree.id}`;
          const descText = `${name}: Year 1 cost ${formatMoney(totalCost, currency, exchangeRate)}, non-loan aid and work ${formatMoney(proj.annualNonLoanFundingYear1, currency, exchangeRate)}, loan ${formatMoney(proj.degree.loanBorrowing, currency, exchangeRate)}, Year 1 unfunded gap ${formatMoney(unfunded, currency, exchangeRate)}, total unfunded across ${proj.degree.years} years ${formatMoney(proj.totalUnfundedCostNominal, currency, exchangeRate)}.`;

          return (
            <div className="cost-row" key={proj.degree.id}>
              <div className="cost-row-top">
                <span className="cost-row-name">{name}</span>
                <span className="cost-row-total">
                  {formatMoney(totalCost, currency, exchangeRate)}/yr
                </span>
              </div>

              <svg
                className="chart-svg"
                viewBox={`0 0 ${barWidth} ${barHeight}`}
                preserveAspectRatio="xMinYMid meet"
                role="img"
                aria-labelledby={`${svgTitleId} ${svgDescId}`}
              >
                <title id={svgTitleId}>{`${name} funding breakdown`}</title>
                <desc id={svgDescId}>{descText}</desc>
                <rect x={0} y={2} width={barWidth} height={24} rx={5} fill="#efe9dc" />
                {wNonLoan > 0 && (
                  <rect x={0} y={2} width={wNonLoan} height={24} rx={wLoan === 0 && wUnfunded === 0 ? 5 : 4} fill="#194d3e" />
                )}
                {wLoan > 0 && (
                  <rect x={wNonLoan} y={2} width={wLoan} height={24} rx={wUnfunded === 0 ? 3 : 0} fill="#9a6b25" />
                )}
                {wUnfunded > 0 && (
                  <rect x={wNonLoan + wLoan} y={2} width={wUnfunded} height={24} rx={4} fill="#8b2635" />
                )}
              </svg>

              <div className="cost-row-meta">
                <span>
                  Aid &amp; work {formatMoney(proj.annualNonLoanFundingYear1, currency, exchangeRate)} | Loan{' '}
                  {formatMoney(proj.degree.loanBorrowing, currency, exchangeRate)} | {proj.degree.years} yrs
                </span>
                <span
                  className={
                    unfunded > 0.5 || laterGap ? 'neg-text' : 'pos-text'
                  }
                >
                  {unfunded > 0.5
                    ? `Unfunded: ${formatMoney(unfunded, currency, exchangeRate)}/yr (${formatMoney(proj.totalUnfundedCostNominal, currency, exchangeRate)} total)`
                    : laterGap
                      ? `Later-yr inflation gap: ${formatMoney(proj.totalUnfundedCostNominal, currency, exchangeRate)} total`
                      : surplus > 0.5
                        ? `Surplus: ${formatMoney(surplus, currency, exchangeRate)}/yr`
                        : 'Fully funded'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="chart-legend">
        {SEGMENTS.map((seg) => (
          <span className="legend-item" key={seg.key}>
            <span className="swatch-box" style={{ background: seg.color }} aria-hidden="true" />
            {seg.label}
          </span>
        ))}
      </div>
    </section>
  );
}
