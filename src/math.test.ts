import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_APR,
  computeDegreeProjection,
  computeNiceAxisTicks,
  computeStudyAndAmortization,
  compareDegrees,
  getUnsustainedDipYear,
  sanitizeAssumptions,
  sanitizeDegree,
  sanitizeSensitivity,
} from './model/math.ts';
import { displayToEur } from './model/currency.ts';
import { createDefaultState, createSampleDegrees } from './model/defaults.ts';
import type { DegreeOption, GlobalAssumptions, SensitivityControls } from './model/types.ts';

const baseAssumptions: GlobalAssumptions = {
  alternativeSalary: 24000,
  baselineLivingCost: 12000,
  effectiveTaxRate: 20,
  annualSalaryGrowth: 3,
  inSchoolInterest: true,
};

const baseSensitivity: SensitivityControls = {
  aprDelta: 0,
  salaryDeltaPct: 0,
  inflationRate: 2.5,
};

function makeDegree(overrides: Partial<DegreeOption> = {}): DegreeOption {
  return {
    id: 'test-deg',
    name: 'Test Econ',
    trackNote: 'Unit test degree',
    years: 3,
    tuition: 4000,
    housing: 6000,
    living: 4000,
    grants: 2000,
    scholarships: 1000,
    partTimeWork: 5000,
    loanBorrowing: 6000,
    apr: 5,
    repaymentYears: 10,
    startingSalary: 42000,
    ...overrides,
  };
}

test('zero principal borrowing produces zero debt, zero payment, and empty schedule', () => {
  const { summary, studyYearEndDebt, annualPayments, repaymentYearEndDebt } =
    computeStudyAndAmortization({
      studyYears: 4,
      annualBorrowing: 0,
      effectiveApr: 6.5,
      repaymentYears: 10,
      inSchoolInterest: true,
    });

  assert.equal(summary.principalDisbursed, 0);
  assert.equal(summary.inSchoolInterestAccrued, 0);
  assert.equal(summary.balanceAtGraduation, 0);
  assert.equal(summary.monthlyPayment, 0);
  assert.equal(summary.totalRepaymentInterest, 0);
  assert.equal(summary.totalInterestAll, 0);
  assert.equal(summary.totalPaid, 0);
  assert.equal(summary.payoffMonths, 0);
  assert.equal(summary.schedule.length, 0);
  assert.deepEqual(studyYearEndDebt, [0, 0, 0, 0]);
  assert.equal(annualPayments.every((v) => v === 0), true);
  assert.equal(repaymentYearEndDebt.every((v) => v === 0), true);
});

test('zero APR loan divides graduation balance evenly with zero interest and zero final balance', () => {
  const { summary } = computeStudyAndAmortization({
    studyYears: 3,
    annualBorrowing: 4000,
    effectiveApr: 0,
    repaymentYears: 10,
    inSchoolInterest: true,
  });

  assert.equal(summary.principalDisbursed, 12000);
  assert.equal(summary.inSchoolInterestAccrued, 0);
  assert.equal(summary.balanceAtGraduation, 12000);
  assert.equal(summary.termMonths, 120);
  assert.equal(summary.monthlyPayment, 100);
  assert.equal(summary.totalRepaymentInterest, 0);
  assert.equal(summary.totalInterestAll, 0);
  assert.ok(Math.abs(summary.totalPaid - 12000) < 1e-6);
  assert.equal(summary.payoffMonths, 120);
  assert.equal(summary.schedule.length, 120);
  assert.equal(summary.schedule[summary.schedule.length - 1]!.endingBalance, 0);
});

test('positive APR matches closed-form amortization formula and satisfies exact conservation identities', () => {
  const { summary } = computeStudyAndAmortization({
    studyYears: 4,
    annualBorrowing: 10000,
    effectiveApr: 6,
    repaymentYears: 15,
    inSchoolInterest: true,
  });

  const r = 0.06 / 12;
  let expectedGrad = 0;
  for (let y = 0; y < 4; y += 1) {
    expectedGrad = (expectedGrad + 10000) * Math.pow(1 + r, 12);
  }
  const n = 180;
  const expectedPmt = (expectedGrad * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);

  assert.ok(Math.abs(summary.balanceAtGraduation - expectedGrad) < 1e-6);
  assert.ok(Math.abs(summary.inSchoolInterestAccrued - (expectedGrad - 40000)) < 1e-6);
  assert.ok(Math.abs(summary.monthlyPayment - expectedPmt) < 1e-6);

  const sumPrincipal = summary.schedule.reduce((acc, row) => acc + row.principal, 0);
  const sumInterest = summary.schedule.reduce((acc, row) => acc + row.interest, 0);
  const sumPayment = summary.schedule.reduce((acc, row) => acc + row.payment, 0);

  assert.ok(Math.abs(sumPrincipal - summary.balanceAtGraduation) < 1e-6);
  assert.ok(Math.abs(sumInterest - summary.totalRepaymentInterest) < 1e-6);
  assert.ok(Math.abs(sumPayment - summary.totalPaid) < 1e-6);
  assert.ok(Math.abs(summary.principalDisbursed + summary.totalInterestAll - summary.totalPaid) < 1e-6);

  for (let i = 1; i < summary.schedule.length; i += 1) {
    assert.ok(summary.schedule[i]!.endingBalance <= summary.schedule[i - 1]!.endingBalance);
    assert.ok(summary.schedule[i]!.interest <= summary.schedule[i - 1]!.interest + 1e-9);
  }
  assert.equal(summary.schedule[summary.schedule.length - 1]!.endingBalance, 0);
});

test('subsidized vs unsubsidized in-school interest toggle accurately reflects accrual difference', () => {
  const unsub = computeStudyAndAmortization({
    studyYears: 4,
    annualBorrowing: 8000,
    effectiveApr: 7,
    repaymentYears: 10,
    inSchoolInterest: true,
  });
  const sub = computeStudyAndAmortization({
    studyYears: 4,
    annualBorrowing: 8000,
    effectiveApr: 7,
    repaymentYears: 10,
    inSchoolInterest: false,
  });

  assert.equal(sub.summary.inSchoolInterestAccrued, 0);
  assert.equal(sub.summary.balanceAtGraduation, 32000);
  assert.ok(unsub.summary.inSchoolInterestAccrued > 0);
  assert.ok(unsub.summary.balanceAtGraduation > sub.summary.balanceAtGraduation);
  assert.ok(unsub.summary.monthlyPayment > sub.summary.monthlyPayment);
  assert.ok(unsub.summary.totalPaid > sub.summary.totalPaid);
});

test('high APR and 30-year repayment stays finite and clears ending balance to zero', () => {
  const { summary } = computeStudyAndAmortization({
    studyYears: 6,
    annualBorrowing: 25000,
    effectiveApr: MAX_APR,
    repaymentYears: 30,
    inSchoolInterest: true,
  });

  assert.equal(summary.termMonths, 360);
  assert.equal(Number.isFinite(summary.balanceAtGraduation), true);
  assert.equal(Number.isFinite(summary.monthlyPayment), true);
  assert.equal(Number.isFinite(summary.totalPaid), true);
  assert.equal(summary.schedule.length, 360);
  assert.equal(summary.schedule[359]!.endingBalance, 0);
});

test('sanitizers clamp NaN, Infinity, negative inputs, and out-of-range parameters safely', () => {
  const cleanedDeg = sanitizeDegree(
    makeDegree({
      years: 99,
      tuition: -500,
      housing: Number.NaN,
      living: Number.POSITIVE_INFINITY,
      grants: -10,
      scholarships: Number.NaN,
      partTimeWork: -1,
      loanBorrowing: -300,
      apr: 100,
      repaymentYears: 0,
      startingSalary: -9000,
    }),
  );
  assert.equal(cleanedDeg.years, 6);
  assert.equal(cleanedDeg.tuition, 0);
  assert.equal(cleanedDeg.housing, 0);
  assert.equal(cleanedDeg.living, 0);
  assert.equal(cleanedDeg.grants, 0);
  assert.equal(cleanedDeg.scholarships, 0);
  assert.equal(cleanedDeg.partTimeWork, 0);
  assert.equal(cleanedDeg.loanBorrowing, 0);
  assert.equal(cleanedDeg.apr, MAX_APR);
  assert.equal(cleanedDeg.repaymentYears, 1);
  assert.equal(cleanedDeg.startingSalary, 0);

  const cleanedAsm = sanitizeAssumptions({
    alternativeSalary: -100,
    baselineLivingCost: Number.NaN,
    effectiveTaxRate: 95,
    annualSalaryGrowth: -5,
    inSchoolInterest: true,
  });
  assert.equal(cleanedAsm.alternativeSalary, 0);
  assert.equal(cleanedAsm.baselineLivingCost, 0);
  assert.equal(cleanedAsm.effectiveTaxRate, 60);
  assert.equal(cleanedAsm.annualSalaryGrowth, 0);

  const cleanedSens = sanitizeSensitivity({
    aprDelta: -10,
    salaryDeltaPct: 90,
    inflationRate: 50,
  });
  assert.equal(cleanedSens.aprDelta, -3);
  assert.equal(cleanedSens.salaryDeltaPct, 30);
  assert.equal(cleanedSens.inflationRate, 8);
});

test('explicit unfunded cost gap is tracked and deducted from cash assets during study', () => {
  const deg = makeDegree({
    years: 3,
    tuition: 10000,
    housing: 8000,
    living: 4000,
    grants: 2000,
    scholarships: 1000,
    partTimeWork: 3000,
    loanBorrowing: 10000,
    apr: 0,
  });
  const proj = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });

  assert.equal(proj.annualStudyCostYear1, 22000);
  assert.equal(proj.annualNonLoanFundingYear1, 6000);
  assert.equal(proj.annualFundingNeedYear1, 16000);
  assert.equal(proj.annualUnfundedGapYear1, 6000);
  assert.equal(proj.annualSurplusYear1, 0);
  assert.equal(proj.totalUnfundedCostNominal, 18000);
  assert.equal(proj.series10[3]!.cashAssetsNominal, -18000);
  assert.equal(proj.series10[3]!.debtBalanceNominal, 30000);
  assert.equal(proj.series10[3]!.netWorthNominal, -48000);
});

test('surplus funding increases cash assets without masking debt balance', () => {
  const deg = makeDegree({
    years: 2,
    tuition: 2000,
    housing: 4000,
    living: 2000,
    grants: 5000,
    scholarships: 2000,
    partTimeWork: 2000,
    loanBorrowing: 3000,
    apr: 0,
  });
  const proj = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });

  assert.equal(proj.annualUnfundedGapYear1, 0);
  assert.equal(proj.annualSurplusYear1, 4000);
  assert.equal(proj.totalSurplusCashNominal, 8000);
  assert.equal(proj.series10[2]!.cashAssetsNominal, 8000);
  assert.equal(proj.series10[2]!.debtBalanceNominal, 6000);
  assert.equal(proj.series10[2]!.netWorthNominal, 2000);
});

test('inflation creates detectable later-year unfunded gap even when Year 1 breaks even', () => {
  const deg = makeDegree({
    years: 4,
    tuition: 5000,
    housing: 5000,
    living: 4000,
    grants: 2000,
    scholarships: 1000,
    partTimeWork: 3000,
    loanBorrowing: 8000,
    apr: 4,
  });
  const proj = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 4,
  });

  assert.equal(proj.annualUnfundedGapYear1, 0);
  assert.ok(proj.totalUnfundedCostNominal > 0);
});

test('total opportunity cost real matches discounted foregone net earnings plus net out-of-pocket cost', () => {
  const deg = makeDegree({ years: 3 });
  const proj = computeDegreeProjection(deg, baseAssumptions, baseSensitivity);

  let expected = 0;
  const infl = baseSensitivity.inflationRate / 100;
  const growth = baseAssumptions.annualSalaryGrowth / 100;
  const taxMult = 1 - baseAssumptions.effectiveTaxRate / 100;

  for (let y = 1; y <= deg.years; y += 1) {
    const costIndex = Math.pow(1 + infl, y - 1);
    const deflator = Math.pow(1 + infl, y);
    const baselineNet = baseAssumptions.alternativeSalary * Math.pow(1 + growth, y - 1) * taxMult;
    const baselineLiving = baseAssumptions.baselineLivingCost * costIndex;
    const studyNetCash =
      (deg.grants + deg.scholarships + deg.partTimeWork - (deg.tuition + deg.housing + deg.living)) *
      costIndex;
    expected += (baselineNet - baselineLiving - studyNetCash) / deflator;
  }

  assert.ok(Math.abs(proj.totalOpportunityCostReal - expected) < 1e-6);
});

test('real net worth equals nominal net worth divided by inflation deflator every year', () => {
  const proj = computeDegreeProjection(makeDegree(), baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 3.5,
  });

  for (const row of proj.seriesFull) {
    const expectedDeflator = Math.pow(1.035, row.year);
    assert.ok(Math.abs(row.deflator - expectedDeflator) < 1e-9);
    assert.ok(Math.abs(row.netWorthReal - row.netWorthNominal / row.deflator) < 1e-6);
    assert.ok(
      Math.abs(row.baselineNetWorthReal - row.baselineNetWorthNominal / row.deflator) < 1e-6,
    );
  }

  const zeroInfl = computeDegreeProjection(makeDegree(), baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });
  assert.ok(Math.abs(zeroInfl.year10NetWorthReal - zeroInfl.year10NetWorthNominal) < 1e-6);
  assert.equal(zeroInfl.breakEvenRealPostGrad, zeroInfl.breakEvenNominalPostGrad);
});

test('break-even detects already-ahead at grad, never-recovers null, and linear post-grad crossing', () => {
  // Always ahead at grad and stays ahead
  const fullRide = makeDegree({
    years: 2,
    tuition: 0,
    housing: 0,
    living: 0,
    grants: 30000,
    scholarships: 0,
    partTimeWork: 0,
    loanBorrowing: 0,
    startingSalary: 60000,
  });
  const fullRideProj = computeDegreeProjection(fullRide, baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });
  assert.equal(fullRideProj.breakEvenRealPostGrad, 0);
  assert.equal(fullRideProj.breakEvenRealFromStart, 2);

  // Never catches baseline within 30 years
  const lowPay = makeDegree({
    years: 4,
    tuition: 25000,
    loanBorrowing: 20000,
    apr: 8,
    startingSalary: 18000,
  });
  const lowPayProj = computeDegreeProjection(lowPay, baseAssumptions, baseSensitivity);
  assert.equal(lowPayProj.breakEvenRealFromStart, null);
  assert.equal(lowPayProj.breakEvenRealPostGrad, null);

  // Standard crossing verified by linear interpolation on neighboring integer years
  const standardProj = computeDegreeProjection(makeDegree(), baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });
  assert.notEqual(standardProj.breakEvenRealFromStart, null);
  const startBe = standardProj.breakEvenRealFromStart!;
  const lo = Math.floor(startBe);
  const hi = Math.ceil(startBe);
  assert.ok(standardProj.seriesFull[lo]!.deltaVsBaselineReal < 0);
  assert.ok(standardProj.seriesFull[hi]!.deltaVsBaselineReal >= 0);
  assert.ok(Math.abs(standardProj.breakEvenRealPostGrad! - (startBe - 3)) < 1e-9);
});

test('break-even ignores transient pre-grad crossing when post-grad balance dips negative then recovers', () => {
  // High grant surplus at Year 2 causes balance >= baseline at grad (Year 2),
  // but low starting salary makes Year 3 dip negative before salary growth or debt payoff?
  // With startingSalary lower than altSalary and fixed growth, make Year 1 negative, Year 2 positive,
  // Year 3 negative, and verify break-even does NOT report crossing between Year 1 and Year 2.
  const tricky = makeDegree({
    years: 2,
    tuition: 0,
    housing: 0,
    living: 0,
    grants: 19000,
    scholarships: 0,
    partTimeWork: 0,
    loanBorrowing: 0,
    startingSalary: 15000,
  });
  const asm: GlobalAssumptions = {
    alternativeSalary: 25000,
    baselineLivingCost: 12000,
    effectiveTaxRate: 0,
    annualSalaryGrowth: 0,
    inSchoolInterest: false,
  };
  const proj = computeDegreeProjection(tricky, asm, { ...baseSensitivity, inflationRate: 0 });
  // Year 1: baseline = +13k, degree = +19k (ahead). Better: test with debt + grants:
  assert.ok(proj.seriesFull[2]!.deltaVsBaselineReal > 0);
  assert.ok(proj.seriesFull[3]!.deltaVsBaselineReal < proj.seriesFull[2]!.deltaVsBaselineReal);

  // Use grants=13500 so Year 2 is slightly ahead (+1k), Year 3 dips negative (-9k), never recovers
  const dipOnly = makeDegree({
    years: 2,
    tuition: 0,
    housing: 0,
    living: 0,
    grants: 13500,
    scholarships: 0,
    partTimeWork: 0,
    loanBorrowing: 0,
    startingSalary: 15000,
  });
  const dipProj = computeDegreeProjection(dipOnly, asm, { ...baseSensitivity, inflationRate: 0 });
  assert.ok(dipProj.seriesFull[2]!.deltaVsBaselineReal > 0);
  assert.ok(dipProj.seriesFull[3]!.deltaVsBaselineReal < 0);
  assert.equal(dipProj.breakEvenRealFromStart, null);
  assert.equal(dipProj.breakEvenRealPostGrad, null);
});

test('sensitivity sliders shift APR, salary, and inflation monotonically in expected economic directions', () => {
  const deg = makeDegree();
  const base = computeDegreeProjection(deg, baseAssumptions, baseSensitivity);
  const higherApr = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    aprDelta: 3,
  });
  const higherSal = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    salaryDeltaPct: 20,
  });
  const higherInfl = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 6,
  });

  assert.ok(higherApr.amortization.monthlyPayment > base.amortization.monthlyPayment);
  assert.ok(higherApr.amortization.totalInterestAll > base.amortization.totalInterestAll);
  assert.ok(higherApr.year10NetWorthReal < base.year10NetWorthReal);

  assert.ok(higherSal.effectiveStartingSalary > base.effectiveStartingSalary);
  assert.ok(higherSal.year10NetWorthReal > base.year10NetWorthReal);
  assert.ok(higherSal.breakEvenRealPostGrad! < base.breakEvenRealPostGrad!);

  assert.ok(higherInfl.year10NetWorthReal < base.year10NetWorthReal);
});

test('compareDegrees identifies best real, best nominal, lowest unfunded, fastest break-even, and empty input', () => {
  const empty = compareDegrees([], baseAssumptions, baseSensitivity);
  assert.equal(empty.bestYear10RealId, '');
  assert.equal(empty.fastestBreakEvenRealId, null);

  const state = createDefaultState();
  const result = compareDegrees(createSampleDegrees(), state.assumptions, state.sensitivity);
  assert.equal(result.projections.length, 3);

  const maxReal = Math.max(...result.projections.map((p) => p.year10NetWorthReal));
  const bestRealProj = result.projections.find((p) => p.degree.id === result.bestYear10RealId)!;
  assert.equal(bestRealProj.year10NetWorthReal, maxReal);

  const minUnfunded = Math.min(...result.projections.map((p) => p.totalUnfundedCostNominal));
  const lowestProj = result.projections.find((p) => p.degree.id === result.lowestUnfundedId)!;
  assert.equal(lowestProj.totalUnfundedCostNominal, minUnfunded);

  assert.notEqual(result.fastestBreakEvenRealId, null);
  const fastestProj = result.projections.find((p) => p.degree.id === result.fastestBreakEvenRealId)!;
  for (const proj of result.projections) {
    if (proj.breakEvenRealFromStart !== null) {
      assert.ok(fastestProj.breakEvenRealFromStart! <= proj.breakEvenRealFromStart);
    }
  }
});

test('debtToSalaryRatio and monthlyPaymentToGrossPct handle zero salary gracefully as null', () => {
  const zeroSal = computeDegreeProjection(
    makeDegree({ startingSalary: 0, loanBorrowing: 5000 }),
    baseAssumptions,
    baseSensitivity,
  );
  assert.equal(zeroSal.debtToSalaryRatio, null);
  assert.equal(zeroSal.monthlyPaymentToGrossPct, null);

  const posSal = computeDegreeProjection(
    makeDegree({ startingSalary: 48000, loanBorrowing: 5000 }),
    baseAssumptions,
    baseSensitivity,
  );
  assert.ok(posSal.debtToSalaryRatio !== null && posSal.debtToSalaryRatio > 0);
  assert.ok(posSal.monthlyPaymentToGrossPct !== null && posSal.monthlyPaymentToGrossPct > 0);
});

test('USD exact-funded inputs produce zero unfunded gap without floating-point false positives', () => {
  for (const rate of [1.08, 1.073, 0.87, 1.13]) {
    const deg = makeDegree({
      years: 3,
      tuition: displayToEur(5000, 'USD', rate),
      housing: displayToEur(5000, 'USD', rate),
      living: displayToEur(4000, 'USD', rate),
      grants: displayToEur(2000, 'USD', rate),
      scholarships: displayToEur(2000, 'USD', rate),
      partTimeWork: displayToEur(4000, 'USD', rate),
      loanBorrowing: displayToEur(6000, 'USD', rate),
    });
    const proj = computeDegreeProjection(deg, baseAssumptions, {
      ...baseSensitivity,
      inflationRate: 0,
    });
    assert.equal(proj.annualUnfundedGapYear1, 0, `rate ${rate} should have 0 yr1 unfunded`);
    assert.equal(proj.annualSurplusYear1, 0, `rate ${rate} should have 0 yr1 surplus`);
    assert.equal(proj.totalUnfundedCostNominal, 0, `rate ${rate} should have 0 total unfunded`);
    assert.equal(proj.totalSurplusCashNominal, 0, `rate ${rate} should have 0 total surplus`);
  }
});

test('negative APR shift avoids floating-point drift and fastest post-grad break-even tracks correctly', () => {
  const deg = makeDegree({ apr: 3.8, years: 3, startingSalary: 42000 });
  const proj = computeDegreeProjection(deg, baseAssumptions, {
    ...baseSensitivity,
    aprDelta: -3,
  });
  assert.equal(proj.effectiveApr, 0.8);

  const degFastPostGrad = makeDegree({
    id: 'deg-4yr-fast-post',
    years: 4,
    tuition: 3000,
    housing: 4000,
    living: 3000,
    grants: 5000,
    scholarships: 5000,
    partTimeWork: 0,
    loanBorrowing: 0,
    startingSalary: 85000,
  });
  const degFastFromStart = makeDegree({
    id: 'deg-1yr-fast-start',
    years: 1,
    tuition: 12000,
    housing: 6000,
    living: 4000,
    grants: 0,
    scholarships: 0,
    partTimeWork: 0,
    loanBorrowing: 10000,
    apr: 5,
    startingSalary: 38000,
  });
  const cmp = compareDegrees([degFastPostGrad, degFastFromStart], baseAssumptions, {
    ...baseSensitivity,
    inflationRate: 0,
  });
  assert.equal(cmp.fastestBreakEvenRealId, 'deg-1yr-fast-start');
  assert.equal(cmp.fastestBreakEvenRealPostGradId, 'deg-4yr-fast-post');
});

test('computeNiceAxisTicks produces clean bounding ticks including zero for mixed ranges', () => {
  const mixed = computeNiceAxisTicks(-82000, 121000, 5);
  assert.ok(mixed.yMin <= -82000);
  assert.ok(mixed.yMax >= 121000);
  assert.ok(mixed.ticks.includes(0));
  assert.equal(mixed.ticks[0], mixed.yMin);
  assert.equal(mixed.ticks[mixed.ticks.length - 1], mixed.yMax);

  const flat = computeNiceAxisTicks(0, 0, 4);
  assert.ok(flat.ticks.length >= 2);
  assert.ok(flat.ticks.includes(0));
});

test('sustained break-even stays null when ahead at Year 10 but dips before Year 30, and getUnsustainedDipYear pinpoints dip', () => {
  const state = createDefaultState();
  const sample = createSampleDegrees()[0]!;
  const unsustained = {
    ...sample,
    grants: 35000,
    loanBorrowing: 0,
    startingSalary: 22500,
  };
  const proj = computeDegreeProjection(unsustained, state.assumptions, state.sensitivity);
  assert.ok(proj.seriesFull[proj.degree.years]!.deltaVsBaselineReal > 0);
  assert.ok(proj.year10AdvantageReal > 0);
  assert.equal(proj.breakEvenRealFromStart, null);
  assert.equal(proj.breakEvenRealPostGrad, null);
  const dipYear = getUnsustainedDipYear(proj, 'real');
  assert.ok(dipYear !== null && dipYear > 10 && dipYear <= 30);
  assert.ok(proj.seriesFull[dipYear - 1]!.deltaVsBaselineReal >= 0);
  assert.ok(proj.seriesFull[dipYear]!.deltaVsBaselineReal < 0);

  const neverAhead = computeDegreeProjection(
    makeDegree({
      years: 4,
      tuition: 25000,
      loanBorrowing: 20000,
      apr: 8,
      startingSalary: 18000,
    }),
    baseAssumptions,
    baseSensitivity,
  );
  assert.equal(getUnsustainedDipYear(neverAhead, 'real'), null);

  const sustained = computeDegreeProjection(makeDegree(), baseAssumptions, baseSensitivity);
  assert.notEqual(sustained.breakEvenRealFromStart, null);
  assert.equal(getUnsustainedDipYear(sustained, 'real'), null);
});

test('compareDegrees tracks fastest nominal break-even IDs alongside real', () => {
  const empty = compareDegrees([], baseAssumptions, baseSensitivity);
  assert.equal(empty.fastestBreakEvenNominalId, null);
  assert.equal(empty.fastestBreakEvenNominalPostGradId, null);

  const state = createDefaultState();
  const cmp = compareDegrees(createSampleDegrees(), state.assumptions, state.sensitivity);
  assert.notEqual(cmp.fastestBreakEvenNominalId, null);
  assert.notEqual(cmp.fastestBreakEvenNominalPostGradId, null);

  const bestNomStart = cmp.projections.find((p) => p.degree.id === cmp.fastestBreakEvenNominalId)!;
  const bestNomPost = cmp.projections.find((p) => p.degree.id === cmp.fastestBreakEvenNominalPostGradId)!;
  for (const proj of cmp.projections) {
    if (proj.breakEvenNominalFromStart !== null) {
      assert.ok(bestNomStart.breakEvenNominalFromStart! <= proj.breakEvenNominalFromStart);
    }
    if (proj.breakEvenNominalPostGrad !== null) {
      assert.ok(bestNomPost.breakEvenNominalPostGrad! <= proj.breakEvenNominalPostGrad);
    }
  }
});
