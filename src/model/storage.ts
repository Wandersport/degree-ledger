import type {
  AppState,
  ChecklistCategory,
  ChecklistItem,
  CurrencyCode,
  DegreeOption,
  DisplayMode,
} from './types.ts';
import { clampExchangeRate } from './currency.ts';
import { createDefaultChecklist, createDefaultState, createSampleDegrees } from './defaults.ts';
import { sanitizeAssumptions, sanitizeDegree, sanitizeSensitivity } from './math.ts';

export const STORAGE_KEY = 'degreeledger.state.v1';

const VALID_CATEGORIES = new Set<ChecklistCategory>([
  'Scholarships',
  'Community',
  'Aid & Loans',
  'Verification',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback: string, maxLen = 120): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen) || fallback;
}

function parseDegree(raw: unknown, index: number): DegreeOption | null {
  if (!isRecord(raw)) return null;
  const defaults = createSampleDegrees();
  const base = defaults[index] ?? defaults[0]!;
  return sanitizeDegree({
    id: asString(raw.id, `deg-restored-${index}`, 64),
    name: asString(raw.name, base.name, 80),
    trackNote: typeof raw.trackNote === 'string' ? raw.trackNote.slice(0, 120) : base.trackNote,
    years: asNumber(raw.years, base.years),
    tuition: asNumber(raw.tuition, base.tuition),
    housing: asNumber(raw.housing, base.housing),
    living: asNumber(raw.living, base.living),
    grants: asNumber(raw.grants, base.grants),
    scholarships: asNumber(raw.scholarships, base.scholarships),
    partTimeWork: asNumber(raw.partTimeWork, base.partTimeWork),
    loanBorrowing: asNumber(raw.loanBorrowing, base.loanBorrowing),
    apr: asNumber(raw.apr, base.apr),
    repaymentYears: asNumber(raw.repaymentYears, base.repaymentYears),
    startingSalary: asNumber(raw.startingSalary, base.startingSalary),
  });
}

function parseChecklistItem(raw: unknown, index: number): ChecklistItem | null {
  if (!isRecord(raw)) return null;
  const category = VALID_CATEGORIES.has(raw.category as ChecklistCategory)
    ? (raw.category as ChecklistCategory)
    : 'Verification';
  const title = asString(raw.title, '', 140);
  if (!title) return null;
  return {
    id: asString(raw.id, `chk-restored-${index}`, 64),
    category,
    title,
    detail: typeof raw.detail === 'string' ? raw.detail.slice(0, 260) : '',
    timing: typeof raw.timing === 'string' ? raw.timing.slice(0, 60) : 'Before enrollment',
    done: Boolean(raw.done),
    custom: Boolean(raw.custom),
  };
}

export function parseStoredState(jsonText: string | null): AppState {
  const fallback = createDefaultState();
  if (!jsonText) return fallback;

  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (!isRecord(parsed)) return fallback;

    const currency: CurrencyCode = parsed.currency === 'USD' ? 'USD' : 'EUR';
    const displayMode: DisplayMode = parsed.displayMode === 'nominal' ? 'nominal' : 'real';
    const exchangeRate = clampExchangeRate(asNumber(parsed.exchangeRate, fallback.exchangeRate));

    const rawAssumptions = isRecord(parsed.assumptions) ? parsed.assumptions : {};
    const assumptions = sanitizeAssumptions({
      alternativeSalary: asNumber(rawAssumptions.alternativeSalary, fallback.assumptions.alternativeSalary),
      baselineLivingCost: asNumber(rawAssumptions.baselineLivingCost, fallback.assumptions.baselineLivingCost),
      effectiveTaxRate: asNumber(rawAssumptions.effectiveTaxRate, fallback.assumptions.effectiveTaxRate),
      annualSalaryGrowth: asNumber(rawAssumptions.annualSalaryGrowth, fallback.assumptions.annualSalaryGrowth),
      inSchoolInterest:
        typeof rawAssumptions.inSchoolInterest === 'boolean'
          ? rawAssumptions.inSchoolInterest
          : fallback.assumptions.inSchoolInterest,
    });

    const rawSensitivity = isRecord(parsed.sensitivity) ? parsed.sensitivity : {};
    const sensitivity = sanitizeSensitivity({
      aprDelta: asNumber(rawSensitivity.aprDelta, fallback.sensitivity.aprDelta),
      salaryDeltaPct: asNumber(rawSensitivity.salaryDeltaPct, fallback.sensitivity.salaryDeltaPct),
      inflationRate: asNumber(rawSensitivity.inflationRate, fallback.sensitivity.inflationRate),
    });

    const rawDegrees = Array.isArray(parsed.degrees) ? parsed.degrees : [];
    const seenDegreeIds = new Set<string>();
    const degrees = rawDegrees
      .map((item, index) => parseDegree(item, index))
      .filter((item): item is DegreeOption => item !== null)
      .slice(0, 3)
      .map((item, index) => {
        let id = item.id;
        if (seenDegreeIds.has(id)) {
          id = `${id}-${index + 1}`;
        }
        seenDegreeIds.add(id);
        return id === item.id ? item : { ...item, id };
      });

    const rawChecklist = Array.isArray(parsed.checklist) ? parsed.checklist : [];
    const seenChecklistIds = new Set<string>();
    const checklist = rawChecklist
      .map((item, index) => parseChecklistItem(item, index))
      .filter((item): item is ChecklistItem => item !== null)
      .slice(0, 60)
      .map((item, index) => {
        let id = item.id;
        if (seenChecklistIds.has(id)) {
          id = `${id}-${index + 1}`;
        }
        seenChecklistIds.add(id);
        return id === item.id ? item : { ...item, id };
      });

    return {
      version: 1,
      currency,
      exchangeRate,
      displayMode,
      assumptions,
      sensitivity,
      degrees: degrees.length >= 1 ? degrees : fallback.degrees,
      checklist: checklist.length >= 1 ? checklist : createDefaultChecklist(),
    };
  } catch {
    return fallback;
  }
}

export function loadAppState(): AppState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultState();
    }
    return parseStoredState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return createDefaultState();
  }
}

export function saveAppState(state: AppState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
