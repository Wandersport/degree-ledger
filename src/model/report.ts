import type { AppState, ComparisonResult, DegreeProjection } from './types.ts';
import {
  displayToEur,
  eurToDisplay,
  formatExchangeRate,
  formatMoney,
  formatPercent,
  formatYears,
  roundHalfAway,
} from './currency.ts';
import { DISCLAIMER_TEXT, displayDegreeName } from './defaults.ts';
import { computeNiceAxisTicks, getUnsustainedDipYear } from './math.ts';

export const SERIES_COLORS = ['#194d3e', '#9a6b25', '#8b2635'] as const;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildJsonReport(
  state: AppState,
  comparison: ComparisonResult,
  generatedAt = new Date().toISOString(),
): string {
  const convert = (eur: number) =>
    roundHalfAway(eurToDisplay(eur, state.currency, state.exchangeRate), 2);
  const payload = {
    schemaVersion: '1.0.0',
    app: 'DegreeLedger',
    generatedAt,
    disclaimer: DISCLAIMER_TEXT,
    currency: state.currency,
    exchangeRateUsdPerEur: state.exchangeRate,
    displayMode: state.displayMode,
    assumptions: {
      alternativeSalary: convert(state.assumptions.alternativeSalary),
      baselineLivingCost: convert(state.assumptions.baselineLivingCost),
      effectiveTaxRatePct: state.assumptions.effectiveTaxRate,
      annualSalaryGrowthPct: state.assumptions.annualSalaryGrowth,
      inSchoolInterest: state.assumptions.inSchoolInterest,
    },
    sensitivity: {
      aprDeltaPctPoints: state.sensitivity.aprDelta,
      salaryDeltaPct: state.sensitivity.salaryDeltaPct,
      inflationRatePct: state.sensitivity.inflationRate,
    },
    comparisonSummary: {
      degreeCount: comparison.projections.length,
      bestYear10RealId: comparison.bestYear10RealId,
      bestYear10NominalId: comparison.bestYear10NominalId,
      lowestUnfundedId: comparison.lowestUnfundedId,
      fastestBreakEvenRealId: comparison.fastestBreakEvenRealId,
      fastestBreakEvenRealPostGradId: comparison.fastestBreakEvenRealPostGradId,
      fastestBreakEvenNominalId: comparison.fastestBreakEvenNominalId,
      fastestBreakEvenNominalPostGradId: comparison.fastestBreakEvenNominalPostGradId,
    },
    degrees: comparison.projections.map((proj, idx) => ({
      id: proj.degree.id,
      name: displayDegreeName(proj.degree, idx),
      trackNote: proj.degree.trackNote,
      inputs: {
        years: proj.degree.years,
        tuitionPerYear: convert(proj.degree.tuition),
        housingPerYear: convert(proj.degree.housing),
        livingPerYear: convert(proj.degree.living),
        grantsPerYear: convert(proj.degree.grants),
        scholarshipsPerYear: convert(proj.degree.scholarships),
        partTimeWorkPerYear: convert(proj.degree.partTimeWork),
        loanBorrowingPerYear: convert(proj.degree.loanBorrowing),
        aprPct: proj.degree.apr,
        repaymentYears: proj.degree.repaymentYears,
        startingSalary: convert(proj.degree.startingSalary),
      },
      metrics: {
        effectiveAprPct: proj.effectiveApr,
        effectiveStartingSalary: convert(proj.effectiveStartingSalary),
        totalStudyCostNominal: convert(proj.totalStudyCostNominal),
        totalNonLoanFundingNominal: convert(proj.totalNonLoanFundingNominal),
        totalUnfundedCostNominal: convert(proj.totalUnfundedCostNominal),
        totalSurplusCashNominal: convert(proj.totalSurplusCashNominal),
        totalOpportunityCostReal: convert(proj.totalOpportunityCostReal),
        principalDisbursed: convert(proj.amortization.principalDisbursed),
        inSchoolInterestAccrued: convert(proj.amortization.inSchoolInterestAccrued),
        balanceAtGraduation: convert(proj.amortization.balanceAtGraduation),
        monthlyPayment: convert(proj.amortization.monthlyPayment),
        totalRepaymentInterest: convert(proj.amortization.totalRepaymentInterest),
        totalInterestAll: convert(proj.amortization.totalInterestAll),
        totalPaid: convert(proj.amortization.totalPaid),
        payoffMonths: proj.amortization.payoffMonths,
        debtToSalaryRatio:
          proj.debtToSalaryRatio === null ? null : roundHalfAway(proj.debtToSalaryRatio, 2),
        monthlyPaymentToGrossPct:
          proj.monthlyPaymentToGrossPct === null
            ? null
            : roundHalfAway(proj.monthlyPaymentToGrossPct, 1),
        year10NetWorthReal: convert(proj.year10NetWorthReal),
        year10NetWorthNominal: convert(proj.year10NetWorthNominal),
        year10BaselineReal: convert(proj.year10BaselineReal),
        year10BaselineNominal: convert(proj.year10BaselineNominal),
        year10AdvantageReal: convert(proj.year10AdvantageReal),
        year10AdvantageNominal: convert(proj.year10AdvantageNominal),
        breakEvenRealFromStartYears: proj.breakEvenRealFromStart,
        breakEvenRealPostGradYears: proj.breakEvenRealPostGrad,
        breakEvenNominalFromStartYears: proj.breakEvenNominalFromStart,
        breakEvenNominalPostGradYears: proj.breakEvenNominalPostGrad,
      },
      yearlyNetWorth: proj.series10.map((row) => ({
        year: row.year,
        phase: row.phase,
        netWorthReal: convert(row.netWorthReal),
        netWorthNominal: convert(row.netWorthNominal),
        baselineNetWorthReal: convert(row.baselineNetWorthReal),
        baselineNetWorthNominal: convert(row.baselineNetWorthNominal),
        unfundedCostNominal: convert(row.unfundedCostNominal),
        debtBalanceNominal: convert(row.debtBalanceNominal),
      })),
    })),
    checklist: state.checklist.map((item) => ({
      category: item.category,
      title: item.title,
      detail: item.detail,
      timing: item.timing,
      done: item.done,
    })),
  };

  return JSON.stringify(payload, null, 2);
}

function buildInlineSvgChart(state: AppState, projections: DegreeProjection[]): string {
  const width = 760;
  const height = 270;
  const pad = { top: 24, right: 24, bottom: 42, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const isReal = state.displayMode === 'real';
  const values: number[] = [0];
  for (const proj of projections) {
    for (const row of proj.series10) {
      values.push(isReal ? row.netWorthReal : row.netWorthNominal);
      values.push(isReal ? row.baselineNetWorthReal : row.baselineNetWorthNominal);
    }
  }
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const niceDisplay = computeNiceAxisTicks(
    eurToDisplay(minVal, state.currency, state.exchangeRate),
    eurToDisplay(maxVal, state.currency, state.exchangeRate),
    5,
  );
  const yMin = displayToEur(niceDisplay.yMin, state.currency, state.exchangeRate);
  const yMax = displayToEur(niceDisplay.yMax, state.currency, state.exchangeRate);
  const axisTicks = niceDisplay.ticks.map((t) =>
    displayToEur(t, state.currency, state.exchangeRate),
  );

  const xScale = (yr: number) => pad.left + (yr / 10) * plotW;
  const yScale = (val: number) => pad.top + ((yMax - val) / Math.max(1, yMax - yMin)) * plotH;

  const gridLines: string[] = [];
  for (const val of axisTicks) {
    const y = yScale(val);
    gridLines.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="#dfd7c8" stroke-width="1" />` +
        `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#525a63">${escapeHtml(
          formatMoney(val, state.currency, state.exchangeRate, { compact: true }),
        )}</text>`,
    );
  }

  const zeroY = yScale(0);
  const zeroLine =
    zeroY >= pad.top && zeroY <= height - pad.bottom
      ? `<line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${width - pad.right}" y2="${zeroY.toFixed(1)}" stroke="#8d8373" stroke-width="1.2" />`
      : '';

  const xLabels: string[] = [];
  for (let yr = 0; yr <= 10; yr += 2) {
    const x = xScale(yr);
    xLabels.push(
      `<text x="${x.toFixed(1)}" y="${height - 16}" text-anchor="middle" font-size="11" fill="#525a63">Yr ${yr}</text>`,
    );
  }

  const baselineSeries = projections[0]?.series10 ?? [];
  const baselinePath = baselineSeries
    .map((r, i) => `${i === 0 ? 'M' : 'L'}${xScale(r.year).toFixed(1)},${yScale(isReal ? r.baselineNetWorthReal : r.baselineNetWorthNominal).toFixed(1)}`)
    .join(' ');

  const degreePaths = projections
    .map((proj, idx) => {
      const color = SERIES_COLORS[idx % SERIES_COLORS.length]!;
      const d = proj.series10
        .map((r, i) => `${i === 0 ? 'M' : 'L'}${xScale(r.year).toFixed(1)},${yScale(isReal ? r.netWorthReal : r.netWorthNominal).toFixed(1)}`)
        .join(' ');
      const beStart = isReal ? proj.breakEvenRealFromStart : proj.breakEvenNominalFromStart;
      let marker = '';
      if (beStart !== null && beStart <= 10) {
        const lo = Math.floor(beStart);
        const hi = Math.min(10, lo + 1);
        const frac = beStart - lo;
        const loRow = proj.series10[lo];
        const hiRow = proj.series10[hi];
        const loVal = loRow ? (isReal ? loRow.netWorthReal : loRow.netWorthNominal) : 0;
        const hiVal = hiRow ? (isReal ? hiRow.netWorthReal : hiRow.netWorthNominal) : loVal;
        const bx = xScale(beStart).toFixed(1);
        const by = yScale(loVal + (hiVal - loVal) * frac).toFixed(1);
        marker = `<circle cx="${bx}" cy="${by}" r="5" fill="#fffdf8" stroke="${color}" stroke-width="2" /><circle cx="${bx}" cy="${by}" r="1.8" fill="${color}" />`;
      }
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />${marker}`;
    })
    .join('\n');

  const legendItems = [
    `<span class="legend-item"><span class="swatch swatch-base"></span>No-degree baseline</span>`,
    ...projections.map(
      (p, i) =>
        `<span class="legend-item"><span class="swatch" style="background:${SERIES_COLORS[i % SERIES_COLORS.length]}"></span>${escapeHtml(displayDegreeName(p.degree, i))}</span>`,
    ),
  ].join('');

  return `<figure class="chart-box">
    <svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="10-year cumulative net worth trajectory">
      <title>10-Year Cumulative Net Worth Trajectory</title>
      ${gridLines.join('\n')}
      ${zeroLine}
      ${baselinePath ? `<path d="${baselinePath}" fill="none" stroke="#5b6470" stroke-width="1.8" stroke-dasharray="5 5" />` : ''}
      ${degreePaths}
      ${xLabels.join('\n')}
    </svg>
    <div class="legend">${legendItems}</div>
  </figure>`;
}

export function buildHtmlReport(
  state: AppState,
  comparison: ComparisonResult,
  generatedAt = new Date().toISOString(),
): string {
  const modeLabel = state.displayMode === 'real' ? 'Real (today purchasing power)' : 'Nominal currency';
  const money = (eur: number, signed = false) =>
    escapeHtml(formatMoney(eur, state.currency, state.exchangeRate, { signed }));
  const moneyCents = (eur: number, signed = false) =>
    escapeHtml(formatMoney(eur, state.currency, state.exchangeRate, { signed, decimals: 2 }));
  const hasFractionalCents = (eurValues: number[]) =>
    eurValues.some((eur) => {
      const rounded = roundHalfAway(eurToDisplay(eur, state.currency, state.exchangeRate), 2);
      return Math.abs(rounded - Math.round(rounded)) >= 1e-9;
    });
  const assumptionDecimals = hasFractionalCents([
    state.assumptions.alternativeSalary,
    state.assumptions.baselineLivingCost,
  ])
    ? 2
    : 0;
  const inputDecimals = hasFractionalCents(
    comparison.projections.flatMap((proj) => [
      proj.degree.tuition,
      proj.degree.housing,
      proj.degree.living,
      proj.degree.grants,
      proj.degree.scholarships,
      proj.degree.partTimeWork,
      proj.degree.loanBorrowing,
      proj.degree.startingSalary,
      proj.effectiveStartingSalary,
    ]),
  )
    ? 2
    : 0;
  const moneyAssumption = (eur: number) =>
    escapeHtml(formatMoney(eur, state.currency, state.exchangeRate, { decimals: assumptionDecimals }));
  const moneyInput = (eur: number) =>
    escapeHtml(formatMoney(eur, state.currency, state.exchangeRate, { decimals: inputDecimals }));

  const doneCount = state.checklist.filter((item) => item.done).length;
  const dateLabel = escapeHtml(generatedAt.slice(0, 10));

  const comparisonRows = comparison.projections
    .map((proj, idx) => {
      const be = state.displayMode === 'real' ? proj.breakEvenRealPostGrad : proj.breakEvenNominalPostGrad;
      const dipYear = getUnsustainedDipYear(proj, state.displayMode);
      const yr10 = state.displayMode === 'real' ? proj.year10NetWorthReal : proj.year10NetWorthNominal;
      const adv = state.displayMode === 'real' ? proj.year10AdvantageReal : proj.year10AdvantageNominal;
      return `<tr>
        <td><strong>${escapeHtml(displayDegreeName(proj.degree, idx))}</strong><br/><span class="muted">${escapeHtml(proj.degree.trackNote)} (${proj.degree.years} yrs)</span></td>
        <td class="num">${money(proj.totalStudyCostNominal)}</td>
        <td class="num ${proj.totalUnfundedCostNominal > 0.5 ? 'neg' : ''}">${money(proj.totalUnfundedCostNominal)}</td>
        <td class="num">${money(proj.amortization.balanceAtGraduation)}</td>
        <td class="num">${formatPercent(proj.effectiveApr, 2)}</td>
        <td class="num">${money(proj.amortization.monthlyPayment)}</td>
        <td class="num">${money(proj.amortization.totalInterestAll)}</td>
        <td class="num">${money(proj.totalOpportunityCostReal)}</td>
        <td class="num">${escapeHtml(formatYears(be))}${dipYear !== null ? `<br/><span class="muted">Dips Yr ${dipYear}</span>` : ''}</td>
        <td class="num">${money(yr10)}</td>
        <td class="num ${adv >= 0 ? 'pos' : 'neg'}">${money(adv, true)}</td>
      </tr>`;
    })
    .join('\n');

  const inputRows = comparison.projections
    .map(
      (proj, idx) => `<tr>
        <td><strong>${escapeHtml(displayDegreeName(proj.degree, idx))}</strong></td>
        <td class="num">${proj.degree.years}</td>
        <td class="num">${moneyInput(proj.degree.tuition)}</td>
        <td class="num">${moneyInput(proj.degree.housing)}</td>
        <td class="num">${moneyInput(proj.degree.living)}</td>
        <td class="num">${moneyInput(proj.degree.grants)}</td>
        <td class="num">${moneyInput(proj.degree.scholarships)}</td>
        <td class="num">${moneyInput(proj.degree.partTimeWork)}</td>
        <td class="num">${moneyInput(proj.degree.loanBorrowing)}</td>
        <td class="num">${formatPercent(proj.degree.apr, 2)}</td>
        <td class="num">${proj.degree.repaymentYears} yr</td>
        <td class="num">${moneyInput(proj.degree.startingSalary)}${state.sensitivity.salaryDeltaPct !== 0 ? `<br/><span class="muted">Eff. ${moneyInput(proj.effectiveStartingSalary)}</span>` : ''}</td>
      </tr>`,
    )
    .join('\n');

  const loanReconciliationRows = comparison.projections
    .map((proj, idx) => {
      const amort = proj.amortization;
      const termLabel =
        amort.payoffMonths > 0
          ? `${amort.payoffMonths} mo | ${formatPercent(proj.effectiveApr, 2)} APR`
          : `No debt | ${formatPercent(proj.effectiveApr, 2)} APR`;
      return `<tr>
        <td><strong>${escapeHtml(displayDegreeName(proj.degree, idx))}</strong><br/><span class="muted">${termLabel}</span></td>
        <td class="num">${moneyCents(amort.principalDisbursed)}</td>
        <td class="num">${moneyCents(amort.inSchoolInterestAccrued)}</td>
        <td class="num">${moneyCents(amort.balanceAtGraduation)}</td>
        <td class="num">${moneyCents(amort.monthlyPayment)}</td>
        <td class="num">${moneyCents(amort.totalRepaymentInterest)}</td>
        <td class="num">${moneyCents(amort.totalInterestAll)}</td>
        <td class="num">${moneyCents(amort.totalPaid)}</td>
      </tr>`;
    })
    .join('\n');

  const yearlyHeaders = comparison.projections
    .map((proj, idx) => `<th class="num">${escapeHtml(displayDegreeName(proj.degree, idx))}</th>`)
    .join('');

  const yearlyRows = Array.from({ length: 11 }, (_, yr) => {
    const baseRow = comparison.projections[0]?.series10[yr];
    const baseVal = baseRow
      ? state.displayMode === 'real'
        ? baseRow.baselineNetWorthReal
        : baseRow.baselineNetWorthNominal
      : 0;
    const cells = comparison.projections
      .map((proj) => {
        const snap = proj.series10[yr]!;
        const val = state.displayMode === 'real' ? snap.netWorthReal : snap.netWorthNominal;
        return `<td class="num">${money(val)}</td>`;
      })
      .join('');
    return `<tr><td>Year ${yr}</td><td class="num">${money(baseVal)}</td>${cells}</tr>`;
  }).join('\n');

  const checklistRows = state.checklist
    .map(
      (item) => `<tr>
        <td>${item.done ? 'Done' : 'Open'}</td>
        <td>${escapeHtml(item.category)}</td>
        <td><strong>${escapeHtml(item.title)}</strong><br/><span class="muted">${escapeHtml(item.detail)}</span></td>
        <td>${escapeHtml(item.timing)}</td>
      </tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:;" />
  <title>DegreeLedger Decision Report (${dateLabel})</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 24px;
      background: #f6f2ea;
      color: #1c2126;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.5;
    }
    main { max-width: 1020px; margin: 0 auto; background: #fffdf8; padding: 36px; border: 1px solid #d9d1c2; border-radius: 10px; }
    h1, h2 { font-family: Georgia, "Iowan Old Style", "Palatino Linotype", serif; color: #16211d; margin: 0 0 8px; }
    h1 { font-size: 30px; letter-spacing: -0.02em; }
    h2 { font-size: 18px; margin-top: 28px; padding-bottom: 6px; border-bottom: 1px solid #dfd7c8; }
    .eyebrow { text-transform: uppercase; letter-spacing: 0.12em; font-size: 11px; color: #194d3e; font-weight: 700; margin: 0 0 6px; }
    .meta { color: #525a63; font-size: 12px; margin: 0 0 18px; }
    .notice { background: #f2ebe0; border-left: 3px solid #9a6b25; padding: 10px 14px; font-size: 12px; margin: 16px 0 22px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 12px; }
    .pill { border: 1px solid #dfd7c8; border-radius: 6px; padding: 10px 12px; background: #faf7f0; }
    .pill strong { display: block; font-size: 14px; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .table-wrap { width: 100%; overflow-x: auto; margin-top: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border-bottom: 1px solid #e4ddd0; padding: 6px 5px; text-align: left; vertical-align: top; }
    th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #525a63; background: #f7f3eb; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .muted { color: #646c75; font-size: 11px; }
    .pos { color: #194d3e; font-weight: 700; }
    .neg { color: #8b2635; font-weight: 700; }
    .chart-box { margin: 14px 0; padding: 14px; border: 1px solid #e4ddd0; border-radius: 8px; background: #fcfaf5; }
    .legend { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 8px; font-size: 11px; color: #434b54; }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .swatch { width: 12px; height: 3px; border-radius: 2px; display: inline-block; }
    .swatch-base { border-top: 2px dashed #5b6470; height: 0; }
    footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #dfd7c8; font-size: 11px; color: #5d646d; }
    @media (max-width: 640px) {
      body { padding: 14px 10px; }
      main { padding: 18px 14px; }
    }
    @media print {
      @page { margin: 12mm; }
      body { background: #ffffff; padding: 0; font-size: 10px; }
      main { border: none; padding: 0; border-radius: 0; max-width: none; }
      .table-wrap { overflow: visible; }
      table { font-size: 8.5px; width: 100%; }
      th, td { padding: 4px 3px; }
      th { font-size: 7.5px; white-space: normal; }
      .num { white-space: nowrap; }
      .muted { font-size: 8px; }
    }
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">DegreeLedger Decision Report</p>
    <h1>Economics Degree Comparison</h1>
    <p class="meta">Generated ${dateLabel} | Currency: ${escapeHtml(state.currency)} (1 EUR = ${escapeHtml(formatExchangeRate(state.exchangeRate))} USD) | Basis: ${escapeHtml(modeLabel)}</p>
    <div class="notice"><strong>Disclaimer:</strong> ${escapeHtml(DISCLAIMER_TEXT)}</div>

    <div class="grid">
      <div class="pill">Alternative Salary<span><strong>${moneyAssumption(state.assumptions.alternativeSalary)}/yr</strong></span></div>
      <div class="pill">Baseline Living Cost<span><strong>${moneyAssumption(state.assumptions.baselineLivingCost)}/yr</strong></span></div>
      <div class="pill">Tax &amp; Wage Growth<span><strong>${formatPercent(state.assumptions.effectiveTaxRate, 0)} tax / ${formatPercent(state.assumptions.annualSalaryGrowth, 1)} growth</strong></span></div>
      <div class="pill">Sensitivity Shocks<span><strong>${state.sensitivity.aprDelta >= 0 ? '+' : ''}${state.sensitivity.aprDelta.toFixed(2)} pp APR / ${state.sensitivity.salaryDeltaPct >= 0 ? '+' : ''}${state.sensitivity.salaryDeltaPct}% salary / ${formatPercent(state.sensitivity.inflationRate, 2)} infl.</strong></span></div>
      <div class="pill">In-School Interest<span><strong>${state.assumptions.inSchoolInterest ? 'Accrues during study' : 'Subsidized (0% in school)'}</strong></span></div>
    </div>

    <h2>Outcome Summary</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Outcome summary table">
    <table>
      <thead>
        <tr>
          <th>Program</th>
          <th class="num">Total Cost</th>
          <th class="num">Unfunded</th>
          <th class="num">Debt at Grad</th>
          <th class="num">Eff. APR</th>
          <th class="num">Monthly Pmt</th>
          <th class="num">Total Interest</th>
          <th class="num">Opp. Cost (Real)</th>
          <th class="num">Break-Even (Sust.)*</th>
          <th class="num">Yr 10 NW</th>
          <th class="num">vs Baseline</th>
        </tr>
      </thead>
      <tbody>${comparisonRows}</tbody>
    </table>
    </div>
    <p class="muted">*Sustained break-even reports years after graduation until cumulative net worth equals or exceeds working immediately at the alternative salary and stays ahead through Year 30. Options showing 30+ yrs either never catch up or dip back below baseline before Year 30. Total Interest includes in-school compounding when enabled. Opp. Cost (Real) equals foregone net earnings plus net out-of-pocket study costs above baseline living, discounted by ${formatPercent(state.sensitivity.inflationRate, 2)} inflation. Nominal cash flows are discounted by ${formatPercent(state.sensitivity.inflationRate, 2)} inflation when Real basis is selected. Outcome Summary currency columns are rounded half away from zero to whole units; exact cents appear in Annual Inputs (when fractional) and Loan Amortization &amp; Interest Reconciliation below.</p>

    <h2>10-Year Cumulative Net Worth</h2>
    ${buildInlineSvgChart(state, comparison.projections)}

    <h2>Annual Inputs (Per Year)</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Annual degree inputs table">
    <table>
      <thead>
        <tr>
          <th>Program</th>
          <th class="num">Yrs</th>
          <th class="num">Tuition</th>
          <th class="num">Housing</th>
          <th class="num">Living</th>
          <th class="num">Grants</th>
          <th class="num">Scholarships</th>
          <th class="num">Work</th>
          <th class="num">Loan/yr</th>
          <th class="num">APR</th>
          <th class="num">Term</th>
          <th class="num">Start Salary</th>
        </tr>
      </thead>
      <tbody>${inputRows}</tbody>
    </table>
    </div>

    <h2>Loan Amortization &amp; Interest Reconciliation (Nominal)</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Loan amortization and interest reconciliation table">
    <table>
      <thead>
        <tr>
          <th>Program</th>
          <th class="num">Principal Disbursed</th>
          <th class="num">In-School Interest</th>
          <th class="num">Balance at Grad (Cap.)</th>
          <th class="num">Monthly Pmt</th>
          <th class="num">Repayment Interest</th>
          <th class="num">Total Interest</th>
          <th class="num">Total Repaid</th>
        </tr>
      </thead>
      <tbody>${loanReconciliationRows}</tbody>
    </table>
    </div>
    <p class="muted">Contract loan values stay in nominal currency even when Real basis is selected. Principal Disbursed + In-School Interest = Balance at Grad (capitalized). In-School Interest + Repayment Interest = Total Interest. Balance at Grad + Repayment Interest = Total Repaid (equivalently Principal Disbursed + Total Interest = Total Repaid). Values are rounded independently from unrounded monthly figures, so displayed cent sums may differ by 0.01. Full monthly amortization schedules remain interactive inside the app.</p>

    <h2>Year-by-Year Net Worth Table (${escapeHtml(modeLabel)})</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Year-by-year net worth table">
    <table>
      <thead><tr><th>Year</th><th class="num">No-Degree Baseline</th>${yearlyHeaders}</tr></thead>
      <tbody>${yearlyRows}</tbody>
    </table>
    </div>

    <h2>Community &amp; Scholarship Checklist (${doneCount} of ${state.checklist.length} done)</h2>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Checklist items table">
    <table>
      <thead><tr><th>Status</th><th>Category</th><th>Action</th><th>Timing</th></tr></thead>
      <tbody>${checklistRows}</tbody>
    </table>
    </div>

    <footer>Self-contained offline report exported by DegreeLedger (MIT License), built for Cosmo Hacks College+ (not registered yet). No external scripts, fonts, or network requests are embedded in this document.</footer>
  </main>
</body>
</html>`;
}
