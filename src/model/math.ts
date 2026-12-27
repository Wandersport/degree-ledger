import type {
  AmortizationMonth,
  AmortizationSummary,
  ComparisonResult,
  DegreeOption,
  DegreeProjection,
  DisplayMode,
  GlobalAssumptions,
  SensitivityControls,
  YearSnapshot,
} from './types.ts';

export const PROJECTION_HORIZON_YEARS = 30;
export const DISPLAY_HORIZON_YEARS = 10;
export const MIN_STUDY_YEARS = 1;
export const MAX_STUDY_YEARS = 6;
export const MIN_REPAYMENT_YEARS = 1;
export const MAX_REPAYMENT_YEARS = 30;
export const MAX_APR = 35;
const ZERO_EPS = 1e-6;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeDegree(degree: DegreeOption): DegreeOption {
  return {
    ...degree,
    years: Math.round(clamp(degree.years, MIN_STUDY_YEARS, MAX_STUDY_YEARS)),
    tuition: Math.max(0, Number.isFinite(degree.tuition) ? degree.tuition : 0),
    housing: Math.max(0, Number.isFinite(degree.housing) ? degree.housing : 0),
    living: Math.max(0, Number.isFinite(degree.living) ? degree.living : 0),
    grants: Math.max(0, Number.isFinite(degree.grants) ? degree.grants : 0),
    scholarships: Math.max(0, Number.isFinite(degree.scholarships) ? degree.scholarships : 0),
    partTimeWork: Math.max(0, Number.isFinite(degree.partTimeWork) ? degree.partTimeWork : 0),
    loanBorrowing: Math.max(0, Number.isFinite(degree.loanBorrowing) ? degree.loanBorrowing : 0),
    apr: clamp(degree.apr, 0, MAX_APR),
    repaymentYears: Math.round(clamp(degree.repaymentYears, MIN_REPAYMENT_YEARS, MAX_REPAYMENT_YEARS)),
    startingSalary: Math.max(0, Number.isFinite(degree.startingSalary) ? degree.startingSalary : 0),
  };
}

export function sanitizeAssumptions(assumptions: GlobalAssumptions): GlobalAssumptions {
  return {
    alternativeSalary: Math.max(0, Number.isFinite(assumptions.alternativeSalary) ? assumptions.alternativeSalary : 0),
    baselineLivingCost: Math.max(0, Number.isFinite(assumptions.baselineLivingCost) ? assumptions.baselineLivingCost : 0),
    effectiveTaxRate: clamp(assumptions.effectiveTaxRate, 0, 60),
    annualSalaryGrowth: clamp(assumptions.annualSalaryGrowth, 0, 12),
    inSchoolInterest: Boolean(assumptions.inSchoolInterest),
  };
}

export function sanitizeSensitivity(sensitivity: SensitivityControls): SensitivityControls {
  return {
    aprDelta: clamp(sensitivity.aprDelta, -3, 5),
    salaryDeltaPct: clamp(sensitivity.salaryDeltaPct, -30, 30),
    inflationRate: clamp(sensitivity.inflationRate, 0, 8),
  };
}

/**
 * Computes annual loan disbursements with exact monthly in-school compounding
 * followed by bounded monthly amortization over repaymentYears * 12 months.
 * Guards 0 principal, 0 APR, and clears floating-point remainder on final payment.
 */
export function computeStudyAndAmortization(params: {
  studyYears: number;
  annualBorrowing: number;
  effectiveApr: number;
  repaymentYears: number;
  inSchoolInterest: boolean;
}): {
  summary: AmortizationSummary;
  studyYearEndDebt: number[];
  annualPayments: number[];
  repaymentYearEndDebt: number[];
} {
  const studyYears = Math.round(clamp(params.studyYears, MIN_STUDY_YEARS, MAX_STUDY_YEARS));
  const annualBorrowing = Math.max(0, Number.isFinite(params.annualBorrowing) ? params.annualBorrowing : 0);
  const effectiveApr = clamp(params.effectiveApr, 0, MAX_APR);
  const repaymentYears = Math.round(clamp(params.repaymentYears, MIN_REPAYMENT_YEARS, MAX_REPAYMENT_YEARS));
  const termMonths = repaymentYears * 12;
  const monthlyRate = effectiveApr / 100 / 12;

  let principalDisbursed = 0;
  let inSchoolInterestAccrued = 0;
  let studyBalance = 0;
  const studyYearEndDebt: number[] = [];

  for (let y = 0; y < studyYears; y += 1) {
    principalDisbursed += annualBorrowing;
    studyBalance += annualBorrowing;
    for (let m = 0; m < 12; m += 1) {
      if (params.inSchoolInterest && monthlyRate > 0 && studyBalance > 0) {
        const interest = studyBalance * monthlyRate;
        inSchoolInterestAccrued += interest;
        studyBalance += interest;
      }
    }
    studyYearEndDebt.push(studyBalance);
  }

  const balanceAtGraduation = studyBalance;
  const schedule: AmortizationMonth[] = [];
  const annualPayments: number[] = new Array(repaymentYears).fill(0);
  const repaymentYearEndDebt: number[] = new Array(repaymentYears).fill(0);

  if (balanceAtGraduation <= 1e-9) {
    return {
      summary: {
        principalDisbursed,
        inSchoolInterestAccrued,
        balanceAtGraduation: 0,
        effectiveApr,
        termMonths,
        monthlyPayment: 0,
        totalRepaymentInterest: 0,
        totalInterestAll: inSchoolInterestAccrued,
        totalPaid: 0,
        payoffMonths: 0,
        schedule,
      },
      studyYearEndDebt,
      annualPayments,
      repaymentYearEndDebt,
    };
  }

  const scheduledMonthlyPayment =
    monthlyRate === 0
      ? balanceAtGraduation / termMonths
      : (balanceAtGraduation * (monthlyRate * Math.pow(1 + monthlyRate, termMonths))) /
        (Math.pow(1 + monthlyRate, termMonths) - 1);

  let remaining = balanceAtGraduation;
  let totalRepaymentInterest = 0;
  let totalPaid = 0;

  for (let month = 1; month <= termMonths; month += 1) {
    const repaymentYear = Math.ceil(month / 12);
    const interest = monthlyRate === 0 ? 0 : remaining * monthlyRate;
    const isFinal = month === termMonths;
    const principal = isFinal ? remaining : Math.min(remaining, Math.max(0, scheduledMonthlyPayment - interest));
    const payment = principal + interest;
    remaining = isFinal ? 0 : Math.max(0, remaining - principal);

    totalRepaymentInterest += interest;
    totalPaid += payment;

    const yearIdx = repaymentYear - 1;
    annualPayments[yearIdx] = (annualPayments[yearIdx] ?? 0) + payment;
    repaymentYearEndDebt[yearIdx] = remaining;

    schedule.push({
      month,
      repaymentYear,
      payment,
      principal,
      interest,
      endingBalance: remaining,
    });
  }

  return {
    summary: {
      principalDisbursed,
      inSchoolInterestAccrued,
      balanceAtGraduation,
      effectiveApr,
      termMonths,
      monthlyPayment: scheduledMonthlyPayment,
      totalRepaymentInterest,
      totalInterestAll: inSchoolInterestAccrued + totalRepaymentInterest,
      totalPaid,
      payoffMonths: termMonths,
      schedule,
    },
    studyYearEndDebt,
    annualPayments,
    repaymentYearEndDebt,
  };
}

function findBreakEven(
  series: YearSnapshot[],
  studyYears: number,
  key: 'deltaVsBaselineReal' | 'deltaVsBaselineNominal',
): { fromStart: number | null; postGrad: number | null } {
  const atGrad = series[studyYears];
  if (!atGrad) return { fromStart: null, postGrad: null };

  // Check if degree never falls behind baseline at graduation and stays ahead
  if (atGrad[key] >= -ZERO_EPS) {
    const staysAhead = series.slice(studyYears).every((row) => row[key] >= -ZERO_EPS);
    if (staysAhead) {
      return { fromStart: studyYears, postGrad: 0 };
    }
  }

  for (let y = studyYears + 1; y < series.length; y += 1) {
    const prev = series[y - 1];
    const curr = series[y];
    if (!prev || !curr) continue;
    const prevVal = prev[key];
    const currVal = curr[key];
    if (prevVal < 0 && currVal >= 0) {
      const span = currVal - prevVal;
      const fraction = span > 0 ? -prevVal / span : 0;
      const fromStart = (y - 1) + fraction;
      return {
        fromStart,
        postGrad: Math.max(0, fromStart - studyYears),
      };
    }
  }

  return { fromStart: null, postGrad: null };
}

/**
 * Identifies the first post-graduation year a projection falls below the baseline
 * when break-even is null despite being ahead at graduation or Year 10.
 */
export function getUnsustainedDipYear(
  projection: DegreeProjection,
  displayMode: DisplayMode,
): number | null {
  const be =
    displayMode === 'real'
      ? projection.breakEvenRealFromStart
      : projection.breakEvenNominalFromStart;
  if (be !== null) return null;
  const key =
    displayMode === 'real' ? 'deltaVsBaselineReal' : 'deltaVsBaselineNominal';
  const studyYears = projection.degree.years;
  const atGrad = projection.seriesFull[studyYears];
  const yr10 = projection.series10[DISPLAY_HORIZON_YEARS];
  const wasAhead =
    (atGrad !== undefined && atGrad[key] >= -ZERO_EPS) ||
    (yr10 !== undefined && yr10[key] >= -ZERO_EPS);
  if (!wasAhead) return null;
  const dipRow = projection.seriesFull
    .slice(studyYears + 1)
    .find((row) => row[key] < -ZERO_EPS);
  return dipRow ? dipRow.year : null;
}

export function computeDegreeProjection(
  rawDegree: DegreeOption,
  rawAssumptions: GlobalAssumptions,
  rawSensitivity: SensitivityControls,
): DegreeProjection {
  const degree = sanitizeDegree(rawDegree);
  const assumptions = sanitizeAssumptions(rawAssumptions);
  const sensitivity = sanitizeSensitivity(rawSensitivity);

  const effectiveApr = Math.round(clamp(degree.apr + sensitivity.aprDelta, 0, MAX_APR) * 10000) / 10000;
  const effectiveStartingSalary = Math.max(0, degree.startingSalary * (1 + sensitivity.salaryDeltaPct / 100));
  const inflation = sensitivity.inflationRate / 100;
  const salaryGrowth = assumptions.annualSalaryGrowth / 100;
  const taxMultiplier = 1 - assumptions.effectiveTaxRate / 100;

  const { summary: amortization, studyYearEndDebt, annualPayments, repaymentYearEndDebt } =
    computeStudyAndAmortization({
      studyYears: degree.years,
      annualBorrowing: degree.loanBorrowing,
      effectiveApr,
      repaymentYears: degree.repaymentYears,
      inSchoolInterest: assumptions.inSchoolInterest,
    });

  const annualStudyCostYear1 = degree.tuition + degree.housing + degree.living;
  const annualNonLoanFundingYear1 = degree.grants + degree.scholarships + degree.partTimeWork;
  const rawNeedYear1 = annualStudyCostYear1 - annualNonLoanFundingYear1;
  const annualFundingNeedYear1 = rawNeedYear1 > ZERO_EPS ? rawNeedYear1 : 0;
  const rawGapYear1 = annualStudyCostYear1 - annualNonLoanFundingYear1 - degree.loanBorrowing;
  const annualUnfundedGapYear1 = rawGapYear1 > ZERO_EPS ? rawGapYear1 : 0;
  const annualSurplusYear1 = rawGapYear1 < -ZERO_EPS ? -rawGapYear1 : 0;

  let cashAssetsNominal = 0;
  let baselineCashNominal = 0;
  let totalStudyCostNominal = 0;
  let totalNonLoanFundingNominal = 0;
  let totalUnfundedCostNominal = 0;
  let totalSurplusCashNominal = 0;
  let totalOpportunityCostReal = 0;

  const seriesFull: YearSnapshot[] = [
    {
      year: 0,
      phase: 'start',
      deflator: 1,
      studyCostNominal: 0,
      nonLoanFundingNominal: 0,
      loanDisbursedNominal: 0,
      unfundedCostNominal: 0,
      surplusCashNominal: 0,
      grossIncomeNominal: 0,
      netIncomeNominal: 0,
      livingCostNominal: 0,
      loanPaymentNominal: 0,
      cashAssetsNominal: 0,
      debtBalanceNominal: 0,
      netWorthNominal: 0,
      netWorthReal: 0,
      baselineNetWorthNominal: 0,
      baselineNetWorthReal: 0,
      deltaVsBaselineNominal: 0,
      deltaVsBaselineReal: 0,
    },
  ];

  for (let y = 1; y <= PROJECTION_HORIZON_YEARS; y += 1) {
    const deflator = Math.pow(1 + inflation, y);
    const costIndex = Math.pow(1 + inflation, y - 1);

    const baselineGross = assumptions.alternativeSalary * Math.pow(1 + salaryGrowth, y - 1);
    const baselineNet = baselineGross * taxMultiplier;
    const baselineLiving = assumptions.baselineLivingCost * costIndex;
    baselineCashNominal += baselineNet - baselineLiving;

    let phase: YearSnapshot['phase'];
    let studyCostNominal = 0;
    let nonLoanFundingNominal = 0;
    let loanDisbursedNominal = 0;
    let unfundedCostNominal = 0;
    let surplusCashNominal = 0;
    let grossIncomeNominal = 0;
    let netIncomeNominal = 0;
    let livingCostNominal = 0;
    let loanPaymentNominal = 0;
    let debtBalanceNominal = 0;

    if (y <= degree.years) {
      phase = 'study';
      studyCostNominal = annualStudyCostYear1 * costIndex;
      nonLoanFundingNominal = annualNonLoanFundingYear1 * costIndex;
      loanDisbursedNominal = degree.loanBorrowing;

      const rawGap = studyCostNominal - nonLoanFundingNominal - loanDisbursedNominal;
      if (rawGap > ZERO_EPS) {
        unfundedCostNominal = rawGap;
        cashAssetsNominal -= unfundedCostNominal;
      } else if (rawGap < -ZERO_EPS) {
        surplusCashNominal = -rawGap;
        cashAssetsNominal += surplusCashNominal;
      }

      debtBalanceNominal = studyYearEndDebt[y - 1] ?? amortization.balanceAtGraduation;
      totalStudyCostNominal += studyCostNominal;
      totalNonLoanFundingNominal += nonLoanFundingNominal;
      totalUnfundedCostNominal += unfundedCostNominal;
      totalSurplusCashNominal += surplusCashNominal;

      // Foregone net earnings plus net out-of-pocket cost above baseline living in real terms
      const incrementalStudyCost = studyCostNominal - nonLoanFundingNominal - baselineLiving;
      totalOpportunityCostReal += (baselineNet + incrementalStudyCost) / deflator;
    } else {
      const postYear = y - degree.years;
      grossIncomeNominal = effectiveStartingSalary * Math.pow(1 + salaryGrowth, postYear - 1);
      netIncomeNominal = grossIncomeNominal * taxMultiplier;
      livingCostNominal = baselineLiving;
      loanPaymentNominal = annualPayments[postYear - 1] ?? 0;
      debtBalanceNominal = postYear <= degree.repaymentYears ? (repaymentYearEndDebt[postYear - 1] ?? 0) : 0;
      phase = postYear <= degree.repaymentYears && amortization.balanceAtGraduation > 0 ? 'repayment' : 'post-debt';

      cashAssetsNominal += netIncomeNominal - livingCostNominal - loanPaymentNominal;
    }

    const netWorthNominal = cashAssetsNominal - debtBalanceNominal;
    const netWorthReal = netWorthNominal / deflator;
    const baselineNetWorthReal = baselineCashNominal / deflator;

    seriesFull.push({
      year: y,
      phase,
      deflator,
      studyCostNominal,
      nonLoanFundingNominal,
      loanDisbursedNominal,
      unfundedCostNominal,
      surplusCashNominal,
      grossIncomeNominal,
      netIncomeNominal,
      livingCostNominal,
      loanPaymentNominal,
      cashAssetsNominal,
      debtBalanceNominal,
      netWorthNominal,
      netWorthReal,
      baselineNetWorthNominal: baselineCashNominal,
      baselineNetWorthReal,
      deltaVsBaselineNominal: netWorthNominal - baselineCashNominal,
      deltaVsBaselineReal: netWorthReal - baselineNetWorthReal,
    });
  }

  const series10 = seriesFull.slice(0, DISPLAY_HORIZON_YEARS + 1);
  const yr10 = series10[DISPLAY_HORIZON_YEARS]!;

  const realBreakEven = findBreakEven(seriesFull, degree.years, 'deltaVsBaselineReal');
  const nominalBreakEven = findBreakEven(seriesFull, degree.years, 'deltaVsBaselineNominal');

  const debtToSalaryRatio =
    effectiveStartingSalary > 0 ? amortization.balanceAtGraduation / effectiveStartingSalary : null;
  const monthlyPaymentToGrossPct =
    effectiveStartingSalary > 0
      ? (amortization.monthlyPayment / (effectiveStartingSalary / 12)) * 100
      : null;

  return {
    degree,
    effectiveApr,
    effectiveStartingSalary,
    annualStudyCostYear1,
    annualNonLoanFundingYear1,
    annualFundingNeedYear1,
    annualUnfundedGapYear1,
    annualSurplusYear1,
    totalStudyCostNominal,
    totalNonLoanFundingNominal,
    totalUnfundedCostNominal,
    totalSurplusCashNominal,
    totalOpportunityCostReal,
    amortization,
    debtToSalaryRatio,
    monthlyPaymentToGrossPct,
    year10NetWorthReal: yr10.netWorthReal,
    year10NetWorthNominal: yr10.netWorthNominal,
    year10BaselineReal: yr10.baselineNetWorthReal,
    year10BaselineNominal: yr10.baselineNetWorthNominal,
    year10AdvantageReal: yr10.deltaVsBaselineReal,
    year10AdvantageNominal: yr10.deltaVsBaselineNominal,
    breakEvenRealFromStart: realBreakEven.fromStart,
    breakEvenRealPostGrad: realBreakEven.postGrad,
    breakEvenNominalFromStart: nominalBreakEven.fromStart,
    breakEvenNominalPostGrad: nominalBreakEven.postGrad,
    series10,
    seriesFull,
  };
}

export function compareDegrees(
  degrees: DegreeOption[],
  assumptions: GlobalAssumptions,
  sensitivity: SensitivityControls,
): ComparisonResult {
  const projections = degrees.map((degree) =>
    computeDegreeProjection(degree, assumptions, sensitivity),
  );

  if (projections.length === 0) {
    return {
      projections,
      bestYear10RealId: '',
      bestYear10NominalId: '',
      lowestUnfundedId: '',
      fastestBreakEvenRealId: null,
      fastestBreakEvenRealPostGradId: null,
      fastestBreakEvenNominalId: null,
      fastestBreakEvenNominalPostGradId: null,
    };
  }

  let bestReal = projections[0]!;
  let bestNominal = projections[0]!;
  let lowestUnfunded = projections[0]!;
  let fastestBreakEven: DegreeProjection | null = null;
  let fastestBreakEvenPostGrad: DegreeProjection | null = null;
  let fastestBreakEvenNominal: DegreeProjection | null = null;
  let fastestBreakEvenNominalPostGrad: DegreeProjection | null = null;

  for (const proj of projections) {
    if (proj.year10NetWorthReal > bestReal.year10NetWorthReal) bestReal = proj;
    if (proj.year10NetWorthNominal > bestNominal.year10NetWorthNominal) bestNominal = proj;
    if (proj.totalUnfundedCostNominal < lowestUnfunded.totalUnfundedCostNominal) {
      lowestUnfunded = proj;
    }
    if (proj.breakEvenRealFromStart !== null) {
      if (
        fastestBreakEven === null ||
        proj.breakEvenRealFromStart < (fastestBreakEven.breakEvenRealFromStart ?? Infinity)
      ) {
        fastestBreakEven = proj;
      }
    }
    if (proj.breakEvenRealPostGrad !== null) {
      if (
        fastestBreakEvenPostGrad === null ||
        proj.breakEvenRealPostGrad < (fastestBreakEvenPostGrad.breakEvenRealPostGrad ?? Infinity)
      ) {
        fastestBreakEvenPostGrad = proj;
      }
    }
    if (proj.breakEvenNominalFromStart !== null) {
      if (
        fastestBreakEvenNominal === null ||
        proj.breakEvenNominalFromStart < (fastestBreakEvenNominal.breakEvenNominalFromStart ?? Infinity)
      ) {
        fastestBreakEvenNominal = proj;
      }
    }
    if (proj.breakEvenNominalPostGrad !== null) {
      if (
        fastestBreakEvenNominalPostGrad === null ||
        proj.breakEvenNominalPostGrad < (fastestBreakEvenNominalPostGrad.breakEvenNominalPostGrad ?? Infinity)
      ) {
        fastestBreakEvenNominalPostGrad = proj;
      }
    }
  }

  return {
    projections,
    bestYear10RealId: bestReal.degree.id,
    bestYear10NominalId: bestNominal.degree.id,
    lowestUnfundedId: lowestUnfunded.degree.id,
    fastestBreakEvenRealId: fastestBreakEven ? fastestBreakEven.degree.id : null,
    fastestBreakEvenRealPostGradId: fastestBreakEvenPostGrad ? fastestBreakEvenPostGrad.degree.id : null,
    fastestBreakEvenNominalId: fastestBreakEvenNominal ? fastestBreakEvenNominal.degree.id : null,
    fastestBreakEvenNominalPostGradId: fastestBreakEvenNominalPostGrad
      ? fastestBreakEvenNominalPostGrad.degree.id
      : null,
  };
}

export function computeNiceAxisTicks(
  rawMin: number,
  rawMax: number,
  targetSteps = 5,
): { yMin: number; yMax: number; ticks: number[] } {
  const safeMin = Number.isFinite(rawMin) ? Math.min(0, rawMin) : 0;
  const safeMax = Number.isFinite(rawMax) ? Math.max(0, rawMax) : 10000;
  const rawSpan = Math.max(2000, safeMax - safeMin);
  const roughStep = rawSpan / Math.max(2, targetSteps);
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;

  let niceFactor = 1;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;

  const step = niceFactor * magnitude;
  const yMin = Math.floor(safeMin / step) * step;
  const yMax = Math.ceil(safeMax / step) * step;
  const count = Math.max(1, Math.round((yMax - yMin) / step));
  const ticks: number[] = [];
  for (let i = 0; i <= count; i += 1) {
    const val = yMin + i * step;
    ticks.push(Math.abs(val) < 1e-6 ? 0 : Math.round(val * 100) / 100);
  }
  return { yMin, yMax: yMin + count * step, ticks };
}
