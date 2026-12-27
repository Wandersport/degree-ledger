import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { CurrencyCode, DegreeProjection, DisplayMode } from '../model/types.ts';
import { formatMoney, formatPercent } from '../model/currency.ts';
import { displayDegreeName } from '../model/defaults.ts';
import { SERIES_COLORS } from '../model/report.ts';

interface ScheduleInspectorProps {
  projections: DegreeProjection[];
  currency: CurrencyCode;
  exchangeRate: number;
  displayMode: DisplayMode;
}

type InspectorTab = 'networth' | 'amortization';
type AmortizationGranularity = 'annual' | 'monthly';

export function ScheduleInspector({
  projections,
  currency,
  exchangeRate,
  displayMode,
}: ScheduleInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>('networth');
  const [granularity, setGranularity] = useState<AmortizationGranularity>('annual');
  const [selectedId, setSelectedId] = useState<string>(projections[0]?.degree.id ?? '');

  const nwTabRef = useRef<HTMLButtonElement>(null);
  const amortTabRef = useRef<HTMLButtonElement>(null);

  const activeIndex = projections.findIndex((p) => p.degree.id === selectedId);
  const resolvedIndex = activeIndex >= 0 ? activeIndex : 0;
  const activeProj = projections[resolvedIndex];
  const activeName = activeProj ? displayDegreeName(activeProj.degree, resolvedIndex) : '';
  const isReal = displayMode === 'real';
  const amortDecimals = granularity === 'monthly' ? 2 : 0;

  const focusTab = (next: InspectorTab) => {
    setTab(next);
    if (next === 'networth') nwTabRef.current?.focus();
    else amortTabRef.current?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === 'ArrowRight' ||
      event.key === 'ArrowLeft' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault();
      if (event.key === 'Home') focusTab('networth');
      else if (event.key === 'End') focusTab('amortization');
      else focusTab(tab === 'networth' ? 'amortization' : 'networth');
    }
  };

  const annualAmortization: Array<{
    repaymentYear: number;
    paid: number;
    principal: number;
    interest: number;
    endingBalance: number;
  }> = [];

  if (activeProj) {
    for (const row of activeProj.amortization.schedule) {
      const existing = annualAmortization[row.repaymentYear - 1];
      if (!existing) {
        annualAmortization[row.repaymentYear - 1] = {
          repaymentYear: row.repaymentYear,
          paid: row.payment,
          principal: row.principal,
          interest: row.interest,
          endingBalance: row.endingBalance,
        };
      } else {
        existing.paid += row.payment;
        existing.principal += row.principal;
        existing.interest += row.interest;
        existing.endingBalance = row.endingBalance;
      }
    }
  }

  return (
    <section id="inspector" className="panel section-block" aria-labelledby="inspector-title">
      <div className="panel-header">
        <div>
          <h2 id="inspector-title">Detailed Ledger &amp; Amortization Schedule</h2>
          <p className="panel-desc">
            Inspect year-by-year net worth or bounded principal and interest payoff schedules.
          </p>
        </div>

        <div className="tab-list no-print" role="tablist" aria-label="Ledger view">
          <button
            ref={nwTabRef}
            id="tab-networth"
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={tab === 'networth'}
            aria-controls="panel-networth"
            tabIndex={tab === 'networth' ? 0 : -1}
            onClick={() => setTab('networth')}
            onKeyDown={handleTabKeyDown}
          >
            Net Worth by Year
          </button>
          <button
            ref={amortTabRef}
            id="tab-amortization"
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={tab === 'amortization'}
            aria-controls="panel-amortization"
            tabIndex={tab === 'amortization' ? 0 : -1}
            onClick={() => setTab('amortization')}
            onKeyDown={handleTabKeyDown}
          >
            Loan Amortization
          </button>
        </div>
      </div>

      {tab === 'networth' ? (
        <div
          id="panel-networth"
          role="tabpanel"
          aria-labelledby="tab-networth"
          tabIndex={0}
          className="table-scroll"
        >
          <table className="ledger-table">
            <caption className="sr-only">
              Yearly cumulative net worth from Year 0 to Year 10 on {isReal ? 'real' : 'nominal'} basis
            </caption>
            <thead>
              <tr>
                <th scope="col" className="sticky-col">Year</th>
                <th scope="col" className="num">No-Degree Baseline</th>
                {projections.map((proj, idx) => (
                  <th scope="col" key={proj.degree.id} className="num">
                    <span
                      className="dot"
                      style={{ background: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                      aria-hidden="true"
                    />
                    {displayDegreeName(proj.degree, idx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 11 }, (_, yr) => {
                const baseSnap = projections[0]?.series10[yr];
                const baseVal = baseSnap
                  ? isReal
                    ? baseSnap.baselineNetWorthReal
                    : baseSnap.baselineNetWorthNominal
                  : 0;
                return (
                  <tr key={yr}>
                    <th scope="row" className="sticky-col">
                      Year {yr}
                    </th>
                    <td className="num">{formatMoney(baseVal, currency, exchangeRate)}</td>
                    {projections.map((proj) => {
                      const snap = proj.series10[yr];
                      const val = snap ? (isReal ? snap.netWorthReal : snap.netWorthNominal) : 0;
                      const adv = snap
                        ? isReal
                          ? snap.deltaVsBaselineReal
                          : snap.deltaVsBaselineNominal
                        : 0;
                      return (
                        <td key={proj.degree.id} className="num">
                          <span className={adv >= 0 && yr > 0 ? 'pos-text' : ''}>
                            {formatMoney(val, currency, exchangeRate)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          id="panel-amortization"
          role="tabpanel"
          aria-labelledby="tab-amortization"
          tabIndex={0}
        >
          <div className="amort-toolbar no-print">
            <div className="degree-pills" role="group" aria-label="Select degree for amortization">
              {projections.map((proj, idx) => {
                const active = activeProj?.degree.id === proj.degree.id;
                return (
                  <button
                    key={proj.degree.id}
                    type="button"
                    className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                    aria-pressed={active}
                    onClick={() => setSelectedId(proj.degree.id)}
                  >
                    <span
                      className="dot"
                      style={{
                        background: active ? '#ffffff' : SERIES_COLORS[idx % SERIES_COLORS.length],
                      }}
                      aria-hidden="true"
                    />
                    {displayDegreeName(proj.degree, idx)}
                  </button>
                );
              })}
            </div>

            {annualAmortization.length > 0 && (
              <div className="control-group" role="group" aria-label="Amortization period view">
                <button
                  type="button"
                  className="seg-btn seg-btn-sm"
                  aria-pressed={granularity === 'annual'}
                  onClick={() => setGranularity('annual')}
                >
                  Annual
                </button>
                <button
                  type="button"
                  className="seg-btn seg-btn-sm"
                  aria-pressed={granularity === 'monthly'}
                  onClick={() => setGranularity('monthly')}
                >
                  Monthly
                </button>
              </div>
            )}
          </div>

          {activeProj && (
            <>
              <div className="amort-disclosure">
                <span className="status-badge badge-neutral">
                  Nominal loan terms (not inflation-adjusted)
                </span>
                <p className="panel-desc">
                  <strong>{activeName}:</strong>{' '}
                  {formatMoney(activeProj.amortization.principalDisbursed, currency, exchangeRate, { decimals: amortDecimals })} principal disbursed
                  {' + '}
                  {formatMoney(activeProj.amortization.inSchoolInterestAccrued, currency, exchangeRate, { decimals: amortDecimals })} in-school interest
                  {' = '}
                  {formatMoney(activeProj.amortization.balanceAtGraduation, currency, exchangeRate, { decimals: amortDecimals })} capitalized balance
                  {' | '}
                  {formatMoney(activeProj.amortization.totalRepaymentInterest, currency, exchangeRate, { decimals: amortDecimals })} repayment interest
                  {' | '}
                  {formatMoney(activeProj.amortization.totalInterestAll, currency, exchangeRate, { decimals: amortDecimals })} total interest
                  {' | '}
                  {formatPercent(activeProj.effectiveApr, 2)} effective APR over {activeProj.amortization.termMonths} months.
                </p>
              </div>

              {annualAmortization.length === 0 ? (
                <p
                  style={{
                    padding: '14px 16px',
                    background: '#e6f0ec',
                    borderRadius: 6,
                    color: '#194d3e',
                    fontWeight: 600,
                    margin: 0,
                  }}
                >
                  No student loan debt at graduation for this option. Monthly repayment is {formatMoney(0, currency, exchangeRate)} and total interest is {formatMoney(0, currency, exchangeRate)}.
                </p>
              ) : (
                <>
                  <div
                    className={`table-scroll${granularity === 'monthly' ? ' table-scroll-bounded' : ''}`}
                    tabIndex={0}
                    role="region"
                    aria-label={`${granularity === 'annual' ? 'Annual' : 'Monthly'} nominal loan amortization schedule table`}
                  >
                    <table className="ledger-table">
                      <caption className="sr-only">
                        {granularity === 'annual' ? 'Annual' : 'Monthly'} nominal loan amortization schedule for {activeName}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className="sticky-col">
                            {granularity === 'annual' ? 'Repay Year' : 'Month'}
                          </th>
                          <th scope="col" className="num">Total Paid (Nom.)</th>
                          <th scope="col" className="num">Capitalized Balance Paid</th>
                          <th scope="col" className="num">Repayment Interest</th>
                          <th scope="col" className="num">Ending Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {granularity === 'annual'
                          ? annualAmortization.map((row) => (
                              <tr key={row.repaymentYear}>
                                <th scope="row" className="sticky-col">
                                  Year {row.repaymentYear}
                                </th>
                                <td className="num">{formatMoney(row.paid, currency, exchangeRate)}</td>
                                <td className="num">{formatMoney(row.principal, currency, exchangeRate)}</td>
                                <td className="num">{formatMoney(row.interest, currency, exchangeRate)}</td>
                                <td className="num">{formatMoney(row.endingBalance, currency, exchangeRate)}</td>
                              </tr>
                            ))
                          : activeProj.amortization.schedule.map((row) => (
                              <tr key={row.month}>
                                <th scope="row" className="sticky-col">
                                  Mo {row.month} (Y{row.repaymentYear})
                                </th>
                                <td className="num">
                                  {formatMoney(row.payment, currency, exchangeRate, { decimals: 2 })}
                                </td>
                                <td className="num">
                                  {formatMoney(row.principal, currency, exchangeRate, { decimals: 2 })}
                                </td>
                                <td className="num">
                                  {formatMoney(row.interest, currency, exchangeRate, { decimals: 2 })}
                                </td>
                                <td className="num">
                                  {formatMoney(row.endingBalance, currency, exchangeRate, { decimals: 2 })}
                                </td>
                              </tr>
                            ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th scope="row" className="sticky-col">Totals</th>
                          <td className="num">
                            {formatMoney(activeProj.amortization.totalPaid, currency, exchangeRate, {
                              decimals: amortDecimals,
                            })}
                          </td>
                          <td className="num">
                            {formatMoney(activeProj.amortization.balanceAtGraduation, currency, exchangeRate, {
                              decimals: amortDecimals,
                            })}
                          </td>
                          <td className="num">
                            {formatMoney(activeProj.amortization.totalRepaymentInterest, currency, exchangeRate, {
                              decimals: amortDecimals,
                            })}
                          </td>
                          <td className="num">
                            {formatMoney(0, currency, exchangeRate, {
                              decimals: amortDecimals,
                            })}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p className="panel-desc" style={{ marginTop: 8 }}>
                    Contract loan schedules stay in nominal currency even when the toolbar is set to Real. Reconciliation: {formatMoney(activeProj.amortization.inSchoolInterestAccrued, currency, exchangeRate, { decimals: amortDecimals })} in-school interest + {formatMoney(activeProj.amortization.totalRepaymentInterest, currency, exchangeRate, { decimals: amortDecimals })} repayment interest = {formatMoney(activeProj.amortization.totalInterestAll, currency, exchangeRate, { decimals: amortDecimals })} total interest (matching Decision Ledger).
                    {granularity === 'annual' ? ' Annual rows are rounded to whole units.' : ''}
                  </p>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
