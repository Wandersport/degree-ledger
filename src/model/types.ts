export type CurrencyCode = 'EUR' | 'USD';

export type DisplayMode = 'real' | 'nominal';

export interface DegreeOption {
  id: string;
  name: string;
  trackNote: string;
  years: number;
  tuition: number;
  housing: number;
  living: number;
  grants: number;
  scholarships: number;
  partTimeWork: number;
  loanBorrowing: number;
  apr: number;
  repaymentYears: number;
  startingSalary: number;
}

export interface GlobalAssumptions {
  alternativeSalary: number;
  baselineLivingCost: number;
  effectiveTaxRate: number;
  annualSalaryGrowth: number;
  inSchoolInterest: boolean;
}

export interface SensitivityControls {
  aprDelta: number;
  salaryDeltaPct: number;
  inflationRate: number;
}

export type ChecklistCategory =
  | 'Scholarships'
  | 'Community'
  | 'Aid & Loans'
  | 'Verification';

export interface ChecklistItem {
  id: string;
  category: ChecklistCategory;
  title: string;
  detail: string;
  timing: string;
  done: boolean;
  custom?: boolean;
}

export interface AppState {
  version: 1;
  currency: CurrencyCode;
  exchangeRate: number;
  displayMode: DisplayMode;
  assumptions: GlobalAssumptions;
  sensitivity: SensitivityControls;
  degrees: DegreeOption[];
  checklist: ChecklistItem[];
}

export interface AmortizationMonth {
  month: number;
  repaymentYear: number;
  payment: number;
  principal: number;
  interest: number;
  endingBalance: number;
}

export interface AmortizationSummary {
  principalDisbursed: number;
  inSchoolInterestAccrued: number;
  balanceAtGraduation: number;
  effectiveApr: number;
  termMonths: number;
  monthlyPayment: number;
  totalRepaymentInterest: number;
  totalInterestAll: number;
  totalPaid: number;
  payoffMonths: number;
  schedule: AmortizationMonth[];
}

export interface YearSnapshot {
  year: number;
  phase: 'start' | 'study' | 'repayment' | 'post-debt';
  deflator: number;
  studyCostNominal: number;
  nonLoanFundingNominal: number;
  loanDisbursedNominal: number;
  unfundedCostNominal: number;
  surplusCashNominal: number;
  grossIncomeNominal: number;
  netIncomeNominal: number;
  livingCostNominal: number;
  loanPaymentNominal: number;
  cashAssetsNominal: number;
  debtBalanceNominal: number;
  netWorthNominal: number;
  netWorthReal: number;
  baselineNetWorthNominal: number;
  baselineNetWorthReal: number;
  deltaVsBaselineNominal: number;
  deltaVsBaselineReal: number;
}

export interface DegreeProjection {
  degree: DegreeOption;
  effectiveApr: number;
  effectiveStartingSalary: number;
  annualStudyCostYear1: number;
  annualNonLoanFundingYear1: number;
  annualFundingNeedYear1: number;
  annualUnfundedGapYear1: number;
  annualSurplusYear1: number;
  totalStudyCostNominal: number;
  totalNonLoanFundingNominal: number;
  totalUnfundedCostNominal: number;
  totalSurplusCashNominal: number;
  totalOpportunityCostReal: number;
  amortization: AmortizationSummary;
  debtToSalaryRatio: number | null;
  monthlyPaymentToGrossPct: number | null;
  year10NetWorthReal: number;
  year10NetWorthNominal: number;
  year10BaselineReal: number;
  year10BaselineNominal: number;
  year10AdvantageReal: number;
  year10AdvantageNominal: number;
  breakEvenRealFromStart: number | null;
  breakEvenRealPostGrad: number | null;
  breakEvenNominalFromStart: number | null;
  breakEvenNominalPostGrad: number | null;
  series10: YearSnapshot[];
  seriesFull: YearSnapshot[];
}

export interface ComparisonResult {
  projections: DegreeProjection[];
  bestYear10RealId: string;
  bestYear10NominalId: string;
  lowestUnfundedId: string;
  fastestBreakEvenRealId: string | null;
  fastestBreakEvenRealPostGradId: string | null;
  fastestBreakEvenNominalId: string | null;
  fastestBreakEvenNominalPostGradId: string | null;
}
