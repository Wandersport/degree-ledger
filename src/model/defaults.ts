import type { AppState, ChecklistItem, DegreeOption } from './types.ts';
import { DEFAULT_EXCHANGE_RATE } from './currency.ts';

export const DISCLAIMER_TEXT =
  'Illustrative editable sample for educational planning only. Not financial, tax, legal, or admissions advice. Verify official tuition, grant eligibility, and loan terms directly with each institution and lender.';

export function displayDegreeName(degree: Pick<DegreeOption, 'name'>, index: number): string {
  return degree.name.trim() || `Option ${index + 1}`;
}

export function createSampleDegrees(): DegreeOption[] {
  return [
    {
      id: 'deg-public-bsc',
      name: 'Public B.Sc. Economics',
      trackNote: '3-year state program, shared housing',
      years: 3,
      tuition: 2400,
      housing: 7200,
      living: 4800,
      grants: 2500,
      scholarships: 1000,
      partTimeWork: 4500,
      loanBorrowing: 5500,
      apr: 3.8,
      repaymentYears: 10,
      startingSalary: 38000,
    },
    {
      id: 'deg-private-ba',
      name: 'Private B.A. Economics',
      trackNote: '4-year private program, campus housing',
      years: 4,
      tuition: 16500,
      housing: 9000,
      living: 5400,
      grants: 3000,
      scholarships: 5000,
      partTimeWork: 4000,
      loanBorrowing: 16000,
      apr: 6.4,
      repaymentYears: 15,
      startingSalary: 49000,
    },
    {
      id: 'deg-transfer-quant',
      name: 'Transfer B.Sc. Quant Econ',
      trackNote: '3-year commuter track, 0% public loan',
      years: 3,
      tuition: 4200,
      housing: 4200,
      living: 4500,
      grants: 1800,
      scholarships: 2200,
      partTimeWork: 5200,
      loanBorrowing: 3700,
      apr: 0,
      repaymentYears: 8,
      startingSalary: 43000,
    },
  ];
}

let blankDegreeSeq = 0;

export function createBlankDegree(index: number): DegreeOption {
  blankDegreeSeq += 1;
  return {
    id: `deg-custom-${index}-${Date.now().toString(36)}-${blankDegreeSeq}`,
    name: `Option ${index} Economics Track`,
    trackNote: 'Custom editable scenario',
    years: 3,
    tuition: 5000,
    housing: 6500,
    living: 4500,
    grants: 1500,
    scholarships: 1000,
    partTimeWork: 3500,
    loanBorrowing: 6500,
    apr: 4.5,
    repaymentYears: 10,
    startingSalary: 40000,
  };
}

export function createDefaultChecklist(): ChecklistItem[] {
  return [
    {
      id: 'chk-net-price',
      category: 'Verification',
      title: 'Request itemized annual net-price statements',
      detail: 'Separate mandatory tuition, lab fees, health insurance, books, and housing inflation clauses.',
      timing: '4 to 6 months before enrollment',
      done: false,
    },
    {
      id: 'chk-aid-appeal',
      category: 'Aid & Loans',
      title: 'Compare subsidized vs unsubsidized loan rules',
      detail: 'Confirm whether interest accrues during study, grace periods, origination fees, and prepayment penalties.',
      timing: 'Before signing any note',
      done: false,
    },
    {
      id: 'chk-need-grants',
      category: 'Scholarships',
      title: 'File national and institutional need-based aid forms',
      detail: 'Submit tax records early so first-come institutional grants are not exhausted.',
      timing: 'Priority filing window',
      done: false,
    },
    {
      id: 'chk-econ-scholarships',
      category: 'Scholarships',
      title: 'Shortlist Economics department and local foundation awards',
      detail: 'Target smaller regional, civic, and policy-society awards with lower applicant pools.',
      timing: '3 to 5 months before term',
      done: false,
    },
    {
      id: 'chk-renewable-terms',
      category: 'Verification',
      title: 'Check scholarship renewal GPA and credit minimums',
      detail: 'Model a fallback year without merit aid if renewal thresholds are strict.',
      timing: 'Before deposit deadline',
      done: false,
    },
    {
      id: 'chk-peer-community',
      category: 'Community',
      title: 'Talk to two recent graduates and a financial aid advisor',
      detail: 'Ask about realistic first-year salaries, part-time work load, and hidden semester fees.',
      timing: 'Decision month',
      done: false,
    },
    {
      id: 'chk-coop-hours',
      category: 'Community',
      title: 'Identify paid research, TA, or campus data roles',
      detail: 'Campus roles protect study time while replacing high-APR borrowing with earned income.',
      timing: '6 weeks before orientation',
      done: false,
    },
    {
      id: 'chk-transfer-credit',
      category: 'Community',
      title: 'Verify textbook swaps, housing co-ops, and credit transfers',
      detail: 'Lower fixed housing and materials costs first before raising annual loan limits.',
      timing: 'Summer before Year 1',
      done: false,
    },
    {
      id: 'chk-unfunded-buffer',
      category: 'Aid & Loans',
      title: 'Close every unfunded annual gap on paper',
      detail: 'Ensure cash savings, family help, or work hours cover shortfalls without high-interest cards.',
      timing: '30 days before billing',
      done: false,
    },
    {
      id: 'chk-salary-evidence',
      category: 'Verification',
      title: 'Cross-check starting salaries against official labor surveys',
      detail: 'Use median regional outcomes for Economics graduates rather than top-decile recruiter brochures.',
      timing: 'Before finalizing option',
      done: false,
    },
  ];
}

export function createDefaultState(): AppState {
  return {
    version: 1,
    currency: 'EUR',
    exchangeRate: DEFAULT_EXCHANGE_RATE,
    displayMode: 'real',
    assumptions: {
      alternativeSalary: 24000,
      baselineLivingCost: 12000,
      effectiveTaxRate: 22,
      annualSalaryGrowth: 3.5,
      inSchoolInterest: true,
    },
    sensitivity: {
      aprDelta: 0,
      salaryDeltaPct: 0,
      inflationRate: 2.5,
    },
    degrees: createSampleDegrees(),
    checklist: createDefaultChecklist(),
  };
}
