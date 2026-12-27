import type { CurrencyCode, DegreeProjection, DisplayMode } from '../model/types.ts';
import { formatMoney, formatPercent, formatYears } from '../model/currency.ts';
import { displayDegreeName } from '../model/defaults.ts';
import { getUnsustainedDipYear } from '../model/math.ts';
import { SERIES_COLORS } from '../model/report.ts';

interface SummaryTableProps {
  projections: DegreeProjection[];
  currency: CurrencyCode;
  exchangeRate: number;
  displayMode: DisplayMode;
}

export function SummaryTable({
  projections,
  currency,
  exchangeRate,
  displayMode,
}: SummaryTableProps) {
  const isReal = displayMode === 'real';

  return (
    <section id="ledger" className="panel section-block" aria-labelledby="summary-table-title">
      <div className="panel-header">
        <div>
          <h2 id="summary-table-title">Side-by-Side Decision Ledger</h2>
          <p className="panel-desc">
            Full comparison including explicit unfunded costs, bounded monthly amortization, and break-even vs working immediately.
          </p>
        </div>
      </div>

      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label="Side-by-side decision ledger table"
      >
        <table className="ledger-table">
          <caption className="sr-only">
            Comparison of active Economics degree options across cost, debt, amortization, break-even, and 10-year net worth
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky-col">Degree Option</th>
              <th scope="col" className="num">Total Cost</th>
              <th scope="col" className="num">Unfunded</th>
              <th scope="col" className="num">Debt at Grad</th>
              <th scope="col" className="num">Eff. APR</th>
              <th scope="col" className="num">Monthly Pmt</th>
              <th scope="col" className="num">Total Interest</th>
              <th scope="col" className="num">Debt / Salary</th>
              <th scope="col" className="num">Break-Even (Sust.)*</th>
              <th scope="col" className="num">Yr 10 NW</th>
              <th scope="col" className="num">vs Baseline</th>
            </tr>
          </thead>
          <tbody>
            {projections.map((proj, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length]!;
              const name = displayDegreeName(proj.degree, idx);
              const be = isReal ? proj.breakEvenRealPostGrad : proj.breakEvenNominalPostGrad;
              const dipYear = getUnsustainedDipYear(proj, displayMode);
              const yr10 = isReal ? proj.year10NetWorthReal : proj.year10NetWorthNominal;
              const adv = isReal ? proj.year10AdvantageReal : proj.year10AdvantageNominal;

              return (
                <tr key={proj.degree.id}>
                  <th scope="row" className="sticky-col">
                    <span className="dot" style={{ background: color }} aria-hidden="true" />
                    <strong>{name}</strong>
                    <div style={{ fontSize: '0.75rem', fontWeight: 400, color: '#5d6670', marginLeft: 15 }}>
                      {proj.degree.years} yrs | {proj.degree.repaymentYears}-yr loan
                    </div>
                  </th>
                  <td className="num">{formatMoney(proj.totalStudyCostNominal, currency, exchangeRate)}</td>
                  <td className={`num ${proj.totalUnfundedCostNominal > 0.5 ? 'neg-text' : ''}`}>
                    {formatMoney(proj.totalUnfundedCostNominal, currency, exchangeRate)}
                  </td>
                  <td className="num">
                    {formatMoney(proj.amortization.balanceAtGraduation, currency, exchangeRate)}
                  </td>
                  <td className="num">{formatPercent(proj.effectiveApr, 2)}</td>
                  <td className="num">
                    {formatMoney(proj.amortization.monthlyPayment, currency, exchangeRate)}
                  </td>
                  <td className="num">
                    {formatMoney(proj.amortization.totalInterestAll, currency, exchangeRate)}
                  </td>
                  <td className="num">
                    {proj.debtToSalaryRatio === null ? 'n/a' : `${proj.debtToSalaryRatio.toFixed(2)}x`}
                  </td>
                  <td className="num">
                    {formatYears(be)}
                    {dipYear !== null && (
                      <div className="cell-note">Dips Yr {dipYear}</div>
                    )}
                  </td>
                  <td className="num">{formatMoney(yr10, currency, exchangeRate)}</td>
                  <td className={`num ${adv >= 0 ? 'pos-text' : 'neg-text'}`}>
                    {formatMoney(adv, currency, exchangeRate, { signed: true })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="panel-desc" style={{ marginTop: 8 }}>
        *Sustained break-even shows years after graduation until cumulative net worth matches or surpasses the no-degree baseline and stays ahead through Year 30 ({isReal ? 'real' : 'nominal'} basis). &quot;30+ yrs&quot; means the option never catches up or dips back below baseline before Year 30. Total Cost and Unfunded columns show nominal cash required across study years. Total Interest includes in-school compounding when enabled.
      </p>
    </section>
  );
}
