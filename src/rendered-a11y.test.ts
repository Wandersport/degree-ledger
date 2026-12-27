import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { createDefaultState } from './model/defaults.ts';
import type { AppState } from './model/types.ts';

type DegreeLedgerViewComponent = (props: {
  state: AppState;
  savedOk: boolean;
  onChangeState: (next: AppState) => void;
}) => unknown;

let cachedViewPromise: Promise<DegreeLedgerViewComponent> | null = null;

async function loadDegreeLedgerView(): Promise<DegreeLedgerViewComponent> {
  if (!cachedViewPromise) {
    cachedViewPromise = (async () => {
      const result = await build({
        entryPoints: [resolve(process.cwd(), 'src/App.tsx')],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        jsx: 'automatic',
        plugins: [
          {
            name: 'resolve-react-absolute',
            setup(buildApi) {
              buildApi.onResolve({ filter: /^react(\/.*)?$/ }, (args) => ({
                path: import.meta.resolve(args.path),
                external: true,
              }));
            },
          },
        ],
      });
      const code = result.outputFiles[0]!.text;
      const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
      const mod = (await import(dataUrl)) as { DegreeLedgerView: DegreeLedgerViewComponent };
      return mod.DegreeLedgerView;
    })();
  }
  return cachedViewPromise;
}

function renderApp(state: AppState, savedOk = true): Promise<string> {
  return loadDegreeLedgerView().then((DegreeLedgerView) =>
    renderToStaticMarkup(
      createElement(DegreeLedgerView as never, {
        state,
        savedOk,
        onChangeState: () => {},
      }),
    ),
  );
}

function visibleTextFromHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

test('rendered app exposes required semantic landmarks, h1, skip link, section nav, and disclaimer', async () => {
  const html = await renderApp(createDefaultState());
  assert.ok(html.includes('<header class="masthead">'));
  assert.ok(html.includes('<nav class="section-nav no-print" aria-label="Page sections">'));
  assert.ok(html.includes('<main id="main-content">'));
  assert.ok(html.includes('<footer class="site-footer">'));
  assert.ok(html.includes('href="#main-content"'));
  assert.ok(html.includes('href="#degrees"'));
  assert.ok(html.includes('href="#inspector"'));
  assert.ok(html.includes('href="#checklist"'));
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
  assert.ok(html.includes('<h1>DegreeLedger</h1>'));
  assert.ok(html.includes('Illustrative editable sample for educational planning only.'));
  assert.ok(html.includes('Saved offline on this device'));
});

test('scrollable table containers expose keyboard focus and region semantics', async () => {
  const html = await renderApp(createDefaultState());
  assert.ok(html.includes('aria-label="Side-by-side decision ledger table"'));
  assert.ok(html.includes('tabindex="0"'));
  assert.ok(html.includes('id="panel-networth"'));
});

test('every rendered input and select has an explicit label or aria-label', async () => {
  const html = await renderApp(createDefaultState());
  const labelFors = new Set(
    Array.from(html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g), (m) => m[1]!),
  );
  const controls = Array.from(html.matchAll(/<(input|select)\b([^>]*)>/g));
  assert.ok(controls.length >= 40);

  for (const [, tag, attrs] of controls) {
    const idMatch = attrs!.match(/\bid="([^"]+)"/);
    const ariaLabelMatch = attrs!.match(/\baria-label="([^"]+)"/);
    const hasForLabel = Boolean(idMatch && labelFors.has(idMatch[1]!));
    assert.ok(
      hasForLabel || Boolean(ariaLabelMatch && ariaLabelMatch[1]!.trim().length > 0),
      `Unlabeled <${tag} ${attrs}>`,
    );
  }
});

test('every rendered SVG is either aria-hidden or has role="img" with resolvable title and desc', async () => {
  const html = await renderApp(createDefaultState());
  const svgs = Array.from(html.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g));
  assert.ok(svgs.length >= 5);

  for (const [, attrs, inner] of svgs) {
    const isHidden = attrs!.includes('aria-hidden="true"');
    if (isHidden) continue;

    assert.ok(attrs!.includes('role="img"'), `Chart SVG missing role="img": ${attrs}`);
    const labelledBy = attrs!.match(/\baria-labelledby="([^"]+)"/);
    assert.ok(labelledBy, `Chart SVG missing aria-labelledby: ${attrs}`);
    for (const refId of labelledBy![1]!.split(/\s+/)) {
      assert.ok(inner!.includes(`id="${refId}"`), `SVG aria-labelledby target #${refId} missing`);
    }
    assert.ok(inner!.includes('<title'), 'Chart SVG missing <title>');
    assert.ok(inner!.includes('<desc'), 'Chart SVG missing <desc>');
  }
});

test('currency, valuation mode, and tab accessibility states reflect app state accurately', async () => {
  const eurHtml = await renderApp(createDefaultState());
  assert.ok(eurHtml.includes('aria-pressed="true">EUR</button>'));
  assert.ok(eurHtml.includes('aria-pressed="false">USD</button>'));
  assert.ok(eurHtml.includes('aria-pressed="true">Real</button>'));
  assert.ok(eurHtml.includes('aria-pressed="false">Nominal</button>'));
  assert.ok(eurHtml.includes('role="tablist"'));
  assert.ok(eurHtml.includes('id="tab-networth"'));
  assert.ok(eurHtml.includes('aria-selected="true"'));
  assert.ok(eurHtml.includes('aria-controls="panel-networth"'));
  assert.ok(eurHtml.includes('\u20AC'));

  const usdNominal = createDefaultState();
  usdNominal.currency = 'USD';
  usdNominal.displayMode = 'nominal';
  const usdHtml = await renderApp(usdNominal);
  assert.ok(usdHtml.includes('aria-pressed="true">USD</button>'));
  assert.ok(usdHtml.includes('aria-pressed="true">Nominal</button>'));
  assert.ok(usdHtml.includes('Break-even (post-grad, nom.)'));
  assert.ok(usdHtml.includes('Year 10 net worth (nom.)'));
  assert.ok(usdHtml.includes('$'));
});

test('1-degree state disables Remove, 3-degree state disables Add, and 2-degree enables both', async () => {
  const one = createDefaultState();
  one.degrees = [one.degrees[0]!];
  const oneHtml = await renderApp(one);
  assert.ok(oneHtml.includes('count-1'));
  assert.ok(/disabled=""[^>]*aria-label="Remove /.test(oneHtml) || /aria-label="Remove [^"]*"[^>]*disabled/.test(oneHtml));
  assert.ok(oneHtml.includes('Add Degree (1/3)'));

  const two = createDefaultState();
  two.degrees = [two.degrees[0]!, two.degrees[1]!];
  const twoHtml = await renderApp(two);
  assert.ok(twoHtml.includes('count-2'));
  assert.ok(twoHtml.includes('Add Degree (2/3)'));

  const three = createDefaultState();
  const threeHtml = await renderApp(three);
  assert.ok(threeHtml.includes('count-3'));
  assert.ok(/<button[^>]*disabled=""[^>]*>Add Degree \(3\/3\)<\/button>/.test(threeHtml));
});

test('rendered UI surfaces Year 1 unfunded gap and inflation-driven later-year unfunded gap clearly', async () => {
  const yr1Gap = createDefaultState();
  yr1Gap.degrees[0]!.tuition = 20000;
  yr1Gap.degrees[0]!.loanBorrowing = 1000;
  const yr1Html = await renderApp(yr1Gap);
  assert.ok(yr1Html.includes('Unfunded gap:'));
  assert.ok(yr1Html.includes('badge-warn'));

  const laterGap = createDefaultState();
  laterGap.sensitivity.inflationRate = 5;
  laterGap.degrees = [
    {
      ...laterGap.degrees[0]!,
      name: 'Inflation Gap Econ',
      years: 4,
      tuition: 4000,
      housing: 6000,
      living: 4000,
      grants: 2000,
      scholarships: 1000,
      partTimeWork: 3000,
      loanBorrowing: 8000,
    },
  ];
  const laterHtml = await renderApp(laterGap);
  assert.ok(laterHtml.includes('Later-yr gap:'));
  assert.ok(laterHtml.includes('Later-yr inflation gap:'));
});

test('checklist progressbar and completion copy reflect toggled items and savedOk fallback', async () => {
  const state = createDefaultState();
  state.checklist[0]!.done = true;
  state.checklist[1]!.done = true;
  const html = await renderApp(state, false);

  assert.ok(html.includes('role="progressbar"'));
  assert.ok(html.includes('aria-valuenow="20"'));
  assert.ok(html.includes('aria-valuemin="0"'));
  assert.ok(html.includes('aria-valuemax="100"'));
  assert.ok(html.includes('2 of 10 actions completed'));
  assert.ok(html.includes('Session memory only'));
});

test('rendered HTML, metadata, and README use neutral college cost planner copy with zero award claims or dash artifacts', async () => {
  const html = await renderApp(createDefaultState());
  const text = visibleTextFromHtml(html);

  assert.equal(/https?:\/\//i.test(html), false);
  assert.equal(text.includes('\u2014'), false);
  assert.equal(text.includes('\u2013'), false);
  assert.equal(text.includes('--'), false);
  assert.ok(text.includes('College cost planner'));
  assert.ok(text.includes('built for Cosmo Hacks College+ (not registered yet)'));
  assert.equal(/open award|gradbuddy|editorial offline-first|original entry/i.test(text), false);

  const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(/https?:\/\//i.test(indexHtml), false);
  assert.ok(indexHtml.includes("default-src 'self'"));
  assert.equal(indexHtml.includes('\u2014'), false);
  assert.ok(indexHtml.includes('College Cost Planner'));
  assert.equal(/open award|gradbuddy|editorial|offline-first/i.test(indexHtml), false);

  const pkgJson = readFileSync(resolve(process.cwd(), 'package.json'), 'utf8');
  assert.equal(/open award|gradbuddy|editorial|offline-first/i.test(pkgJson), false);
  assert.ok(pkgJson.includes('not registered yet'));

  const manifest = readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8');
  assert.equal(/open award|gradbuddy|editorial|offline-first/i.test(manifest), false);

  const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8');
  assert.equal(readme.includes('\u2014'), false);
  assert.equal(readme.includes('\u2013'), false);
  assert.equal(/--/.test(readme), false);
  assert.equal(/open award|gradbuddy|editorial|offline-first|original entry/i.test(readme), false);
  assert.ok(readme.includes('built for Cosmo Hacks College+ (not registered yet)'));
  assert.ok(readme.includes('MIT License'));
  assert.ok(readme.includes('/ws100-tools/degree-ledger/'));
});

test('rendered controls use step="any" for money and FX inputs and display precise cents', async () => {
  const state = createDefaultState();
  state.degrees[0]!.tuition = 2400.5;
  const html = await renderApp(state);

  assert.ok(/<input[^>]*id="fx-rate-input"[^>]*step="any"/.test(html));
  assert.ok(/<input[^>]*id="deg-deg-public-bsc-tuition"[^>]*step="any"[^>]*value="2400\.50"/.test(html));
  assert.ok(/<input[^>]*id="asm-alt-salary"[^>]*step="any"/.test(html));
});

test('blank degree names fall back consistently to Option 1 across KPI, table, chart, and inspector', async () => {
  const state = createDefaultState();
  state.degrees[0]!.name = '   ';
  const html = await renderApp(state);

  assert.ok(html.includes('<strong>Option 1</strong>'));
  assert.ok(html.includes('<span class="cost-row-name">Option 1</span>'));
  assert.ok(html.includes('<title id="cost-svg-title-deg-public-bsc">Option 1 funding breakdown</title>'));
  assert.ok(html.includes('Option 1: Year 10'));
  assert.ok(html.includes('aria-hidden="true"></span>Option 1</span>'));
});

test('unsustained ahead scenario labels sustained break-even clearly and reports dip year', async () => {
  const state = createDefaultState();
  state.degrees = [
    {
      ...state.degrees[0]!,
      grants: 35000,
      loanBorrowing: 0,
      startingSalary: 22500,
    },
  ];
  const html = await renderApp(state);

  assert.ok(html.includes('Break-Even (Sust.)*'));
  assert.ok(html.includes('Sustained break-even'));
  assert.ok(html.includes('No option sustains a lead through Yr 30'));
  assert.ok(/Dips Yr \d+/.test(html));
  assert.ok(/Not sustained \(dips Yr \d+\)/.test(html));
});
