import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXCHANGE_RATE,
  MAX_EXCHANGE_RATE,
  MIN_EXCHANGE_RATE,
  clampExchangeRate,
  currencySymbol,
  displayToEur,
  eurToDisplay,
  formatEditableMoney,
  formatExchangeRate,
  formatMoney,
  formatPercent,
  formatYears,
} from './model/currency.ts';
import { createDefaultState } from './model/defaults.ts';
import { compareDegrees } from './model/math.ts';
import { buildHtmlReport, buildJsonReport, escapeHtml } from './model/report.ts';
import { loadAppState, parseStoredState, saveAppState } from './model/storage.ts';

test('EUR and USD conversion round-trips accurately at custom exchange rate', () => {
  const rate = 1.15;
  const amountEur = 12345.67;
  const usd = eurToDisplay(amountEur, 'USD', rate);
  const backToEur = displayToEur(usd, 'USD', rate);

  assert.ok(Math.abs(usd - amountEur * rate) < 1e-9);
  assert.ok(Math.abs(backToEur - amountEur) < 1e-9);
  assert.equal(eurToDisplay(amountEur, 'EUR', rate), amountEur);
  assert.equal(displayToEur(amountEur, 'EUR', rate), amountEur);
});

test('clampExchangeRate handles NaN, Infinity, and out-of-bounds values', () => {
  assert.equal(clampExchangeRate(Number.NaN), DEFAULT_EXCHANGE_RATE);
  assert.equal(clampExchangeRate(Number.POSITIVE_INFINITY), DEFAULT_EXCHANGE_RATE);
  assert.equal(clampExchangeRate(0.001), MIN_EXCHANGE_RATE);
  assert.equal(clampExchangeRate(99), MAX_EXCHANGE_RATE);
  assert.equal(clampExchangeRate(1.22), 1.22);
});

test('formatMoney, formatPercent, formatYears, and currencySymbol format cleanly', () => {
  assert.equal(currencySymbol('EUR'), '\u20AC');
  assert.equal(currencySymbol('USD'), '$');
  assert.equal(formatMoney(12500, 'EUR', 1.08), '\u20AC12,500');
  assert.equal(formatMoney(10000, 'USD', 1.2), '$12,000');
  assert.equal(formatMoney(-3500, 'USD', 1, { signed: true }), '-$3,500');
  assert.equal(formatMoney(3500, 'EUR', 1, { signed: true }), '+\u20AC3,500');
  assert.equal(formatMoney(0, 'EUR', 1, { signed: true }), '\u20AC0');
  assert.equal(formatMoney(45500, 'USD', 1, { compact: true }), '$45.5k');
  assert.equal(formatMoney(1250000, 'EUR', 1, { compact: true }), '\u20AC1.3M');
  assert.equal(formatMoney(123.45, 'USD', 1, { decimals: 2 }), '$123.45');
  assert.equal(formatPercent(3.75, 2), '3.75%');
  assert.equal(formatPercent(Number.NaN), '0%');
  assert.equal(formatYears(null), '30+ yrs');
  assert.equal(formatYears(0), 'At grad');
  assert.equal(formatYears(4.26), '4.3 yrs');
  assert.equal(formatExchangeRate(1.1), '1.10');
  assert.equal(formatExchangeRate(1.08), '1.08');
  assert.equal(formatExchangeRate(1.073), '1.073');
});

test('parseStoredState falls back cleanly on null, invalid JSON, and wrong root types', () => {
  const def = createDefaultState();
  assert.equal(parseStoredState(null).degrees.length, def.degrees.length);
  assert.equal(parseStoredState('{bad json').currency, 'EUR');
  assert.equal(parseStoredState('[]').degrees.length, 3);
  assert.equal(parseStoredState('"string"').displayMode, 'real');
});

test('parseStoredState restores valid edited state, clamps ranges, and preserves custom checklist items', () => {
  const state = createDefaultState();
  state.currency = 'USD';
  state.exchangeRate = 1.25;
  state.displayMode = 'nominal';
  state.degrees = [
    {
      ...state.degrees[0]!,
      name: 'Custom Econ Track',
      tuition: 9999,
      apr: 77, // clamped to 35
      years: 9, // clamped to 6
    },
  ];
  state.checklist = [
    {
      id: 'c-1',
      category: 'Scholarships',
      title: 'Apply to Policy Grant',
      detail: 'Essay due May 1',
      timing: 'May 1',
      done: true,
      custom: true,
    },
  ];

  const restored = parseStoredState(JSON.stringify(state));
  assert.equal(restored.currency, 'USD');
  assert.equal(restored.exchangeRate, 1.25);
  assert.equal(restored.displayMode, 'nominal');
  assert.equal(restored.degrees.length, 1);
  assert.equal(restored.degrees[0]!.name, 'Custom Econ Track');
  assert.equal(restored.degrees[0]!.tuition, 9999);
  assert.equal(restored.degrees[0]!.apr, 35);
  assert.equal(restored.degrees[0]!.years, 6);
  assert.equal(restored.checklist.length, 1);
  assert.equal(restored.checklist[0]!.done, true);
  assert.equal(restored.checklist[0]!.custom, true);
});

test('parseStoredState enforces maximum 3 degrees and recovers empty degrees or checklist', () => {
  const state = createDefaultState();
  const extra = { ...state.degrees[0]!, id: 'extra-4', name: 'Fourth' };
  const parsedMany = parseStoredState(
    JSON.stringify({ ...state, degrees: [...state.degrees, extra] }),
  );
  assert.equal(parsedMany.degrees.length, 3);

  const parsedEmpty = parseStoredState(
    JSON.stringify({ ...state, degrees: [], checklist: [] }),
  );
  assert.equal(parsedEmpty.degrees.length, 3);
  assert.ok(parsedEmpty.checklist.length >= 10);

  const dupDegrees = parseStoredState(
    JSON.stringify({
      ...state,
      degrees: [
        { ...state.degrees[0]!, id: 'dup-id', name: 'Track A' },
        { ...state.degrees[1]!, id: 'dup-id', name: 'Track B' },
      ],
      checklist: [
        { ...state.checklist[0]!, id: 'dup-chk' },
        { ...state.checklist[1]!, id: 'dup-chk' },
      ],
    }),
  );
  assert.notEqual(dupDegrees.degrees[0]!.id, dupDegrees.degrees[1]!.id);
  assert.notEqual(dupDegrees.checklist[0]!.id, dupDegrees.checklist[1]!.id);
});

test('loadAppState and saveAppState degrade gracefully outside browser window', () => {
  const loaded = loadAppState();
  assert.equal(loaded.version, 1);
  assert.equal(saveAppState(loaded), false);
});

test('buildJsonReport reflects edits, sensitivity shifts, checklist completion, and USD conversion', () => {
  const state = createDefaultState();
  state.currency = 'USD';
  state.exchangeRate = 1.2;
  state.displayMode = 'nominal';
  state.sensitivity = { aprDelta: 1.5, salaryDeltaPct: -10, inflationRate: 3 };
  state.degrees = [
    {
      ...state.degrees[0]!,
      name: 'Edited Macro Track',
      tuition: 10000,
    },
  ];
  state.checklist[0]!.done = true;

  const cmp = compareDegrees(state.degrees, state.assumptions, state.sensitivity);
  const raw = buildJsonReport(state, cmp, '2026-12-25T12:00:00.000Z');
  const parsed = JSON.parse(raw);

  assert.equal(parsed.app, 'DegreeLedger');
  assert.equal(parsed.generatedAt, '2026-12-25T12:00:00.000Z');
  assert.equal(parsed.currency, 'USD');
  assert.equal(parsed.exchangeRateUsdPerEur, 1.2);
  assert.equal(parsed.displayMode, 'nominal');
  assert.equal(parsed.assumptions.alternativeSalary, 28800);
  assert.equal(parsed.sensitivity.aprDeltaPctPoints, 1.5);
  assert.equal(parsed.sensitivity.salaryDeltaPct, -10);
  assert.equal(parsed.sensitivity.inflationRatePct, 3);
  assert.equal(parsed.degrees.length, 1);
  assert.equal(parsed.degrees[0].name, 'Edited Macro Track');
  assert.equal(parsed.degrees[0].inputs.tuitionPerYear, 12000);
  assert.equal(parsed.degrees[0].yearlyNetWorth.length, 11);
  assert.ok(parsed.degrees[0].metrics.totalOpportunityCostReal > 0);
  assert.equal(parsed.checklist[0].done, true);
  assert.equal(raw.includes('\u2014'), false);
});

test('buildHtmlReport is self-contained, reflects live edits, includes SVG, and has zero external URLs', () => {
  const state = createDefaultState();
  state.currency = 'USD';
  state.exchangeRate = 1.1;
  state.degrees[0]!.name = 'Honors Applied Economics';
  state.checklist[0]!.done = true;
  state.checklist.push({
    id: 'custom-report',
    category: 'Community',
    title: 'Meet Econ Dept Advisor',
    detail: 'Confirm credit transfers',
    timing: 'January 15',
    done: false,
    custom: true,
  });

  const cmp = compareDegrees(state.degrees, state.assumptions, state.sensitivity);
  const html = buildHtmlReport(state, cmp, '2026-12-25T12:00:00.000Z');

  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes('Honors Applied Economics'));
  assert.ok(html.includes('Meet Econ Dept Advisor'));
  assert.ok(html.includes('1 EUR = 1.10 USD'));
  assert.ok(html.includes('Opp. Cost (Real)'));
  assert.ok(html.includes('<svg viewBox='));
  assert.ok(html.includes('Illustrative editable sample'));
  assert.ok(html.includes('1 of 11 done'));
  assert.equal(/https?:\/\//i.test(html), false);
  assert.equal(html.includes('\u2014'), false);
  assert.equal(html.includes('\u2013'), false);
  assert.equal(/--/.test(html.replace(/<!--[\s\S]*?-->/g, '')), false);
});

test('escapeHtml and buildHtmlReport neutralize XSS vectors in user-editable strings', () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script> & 'y'`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
  );

  const state = createDefaultState();
  state.degrees[0]!.name = '<img src=x onerror=alert(1)>';
  state.degrees[0]!.trackNote = '<script>steal()</script>';
  state.checklist[0]!.title = '<b>Injected</b> & "quoted"';

  const cmp = compareDegrees(state.degrees, state.assumptions, state.sensitivity);
  const html = buildHtmlReport(state, cmp, '2026-12-25T12:00:00.000Z');

  assert.equal(html.includes('<img src=x'), false);
  assert.equal(html.includes('<script>steal()'), false);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;script&gt;steal()&lt;/script&gt;'));
  assert.ok(html.includes('&lt;b&gt;Injected&lt;/b&gt; &amp; &quot;quoted&quot;'));
});

test('buildHtmlReport wraps tables in accessible scroll containers and preserves 3-decimal FX rates', () => {
  const state = createDefaultState();
  state.currency = 'USD';
  state.exchangeRate = 1.073;
  const cmp = compareDegrees(state.degrees, state.assumptions, state.sensitivity);
  const html = buildHtmlReport(state, cmp, '2026-12-25T12:00:00.000Z');

  assert.ok(html.includes('1 EUR = 1.073 USD'));
  assert.ok(html.includes('Tax &amp; Wage Growth'));
  assert.equal((html.match(/class="table-wrap" tabindex="0" role="region"/g) ?? []).length, 4);
  assert.ok(html.includes('class="num neg"'));
  assert.ok(html.includes('>$50k</text>') || html.includes('>$100k</text>'));
  assert.equal(html.includes('$53.6k'), false);
});

test('formatMoney preserves minus signs for negative fractional values without emitting negative zero', () => {
  assert.equal(formatMoney(-0.5, 'EUR', 1), '-\u20AC1');
  assert.equal(formatMoney(-0.5, 'USD', 1, { signed: true }), '-$1');
  assert.equal(formatMoney(-0.4999, 'EUR', 1), '\u20AC0');
  assert.equal(formatMoney(-0.4999, 'EUR', 1, { signed: true }), '\u20AC0');
  assert.equal(formatMoney(-0.4, 'EUR', 1, { decimals: 2 }), '-\u20AC0.40');
  assert.equal(formatMoney(-0.005, 'USD', 1, { decimals: 2 }), '-$0.01');
  assert.equal(formatMoney(-0.0049, 'USD', 1, { decimals: 2 }), '$0.00');
  assert.equal(formatMoney(0.5, 'EUR', 1, { signed: true }), '+\u20AC1');
  assert.equal(formatMoney(0.4999, 'EUR', 1, { signed: true }), '\u20AC0');
  assert.equal(formatMoney(-0, 'EUR', 1, { signed: true }), '\u20AC0');
  assert.equal(formatMoney(-1000, 'EUR', 1, { compact: true }), '-\u20AC1k');
});

test('formatEditableMoney shows exact integers and precise cents without rounding drift', () => {
  assert.equal(formatEditableMoney(2400, 'EUR', 1.08), '2400');
  assert.equal(formatEditableMoney(2400.5, 'EUR', 1.08), '2400.50');
  assert.equal(formatEditableMoney(0.5, 'EUR', 1.08), '0.50');
  assert.equal(formatEditableMoney(2400, 'USD', 1.08), '2592');
  assert.equal(formatEditableMoney(2400, 'USD', 1.083), '2599.20');
  assert.equal(formatEditableMoney(2400.5, 'USD', 1.08), '2592.54');
  assert.equal(formatEditableMoney(-0, 'EUR', 1.08), '0');
  assert.equal(displayToEur(Number(formatEditableMoney(2400, 'USD', 1.083)), 'USD', 1.083), 2400);
});

test('buildJsonReport includes nominal fastest break-even IDs and applies blank degree name fallback', () => {
  const state = createDefaultState();
  state.displayMode = 'nominal';
  state.degrees[0]!.name = '   ';
  const cmp = compareDegrees(state.degrees, state.assumptions, state.sensitivity);
  const parsed = JSON.parse(buildJsonReport(state, cmp, '2026-12-25T12:00:00.000Z'));

  assert.equal(parsed.comparisonSummary.fastestBreakEvenNominalId, cmp.fastestBreakEvenNominalId);
  assert.equal(
    parsed.comparisonSummary.fastestBreakEvenNominalPostGradId,
    cmp.fastestBreakEvenNominalPostGradId,
  );
  assert.equal(parsed.degrees[0].name, 'Option 1');

  const html = buildHtmlReport(state, cmp, '2026-12-25T12:00:00.000Z');
  assert.ok(html.includes('Option 1'));
  assert.ok(html.includes('Break-Even (Sust.)*'));
  assert.ok(html.includes('Sustained break-even'));
});
