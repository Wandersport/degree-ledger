import { useEffect, useMemo, useState } from 'react';
import type { AppState, ChecklistCategory, DegreeOption } from './model/types.ts';
import { clampExchangeRate, formatMoney, formatYears } from './model/currency.ts';
import {
  DISCLAIMER_TEXT,
  createBlankDegree,
  createDefaultState,
} from './model/defaults.ts';
import { compareDegrees } from './model/math.ts';
import { buildHtmlReport, buildJsonReport } from './model/report.ts';
import { loadAppState, saveAppState } from './model/storage.ts';
import { NetWorthChart } from './components/NetWorthChart.tsx';
import { CostBreakdownChart } from './components/CostBreakdownChart.tsx';
import { AssumptionsBar } from './components/AssumptionsBar.tsx';
import { DegreeCard } from './components/DegreeCard.tsx';
import { SummaryTable } from './components/SummaryTable.tsx';
import { ScheduleInspector } from './components/ScheduleInspector.tsx';
import { ChecklistPanel } from './components/ChecklistPanel.tsx';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DegreeLedgerView({
  state,
  savedOk,
  onChangeState,
}: {
  state: AppState;
  savedOk: boolean;
  onChangeState: (next: AppState) => void;
}) {
  const [fxDraft, setFxDraft] = useState(state.exchangeRate.toFixed(2));
  const [fxFocused, setFxFocused] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!fxFocused) {
      setFxDraft(String(state.exchangeRate));
    }
  }, [state.exchangeRate, fxFocused]);

  const comparison = useMemo(
    () => compareDegrees(state.degrees, state.assumptions, state.sensitivity),
    [state.degrees, state.assumptions, state.sensitivity],
  );

  const isReal = state.displayMode === 'real';
  const bestYr10Id = isReal ? comparison.bestYear10RealId : comparison.bestYear10NominalId;
  const bestYr10Proj =
    comparison.projections.find((p) => p.degree.id === bestYr10Id) ?? comparison.projections[0]!;
  const bestYr10Value = isReal ? bestYr10Proj.year10NetWorthReal : bestYr10Proj.year10NetWorthNominal;
  const bestYr10Adv = isReal ? bestYr10Proj.year10AdvantageReal : bestYr10Proj.year10AdvantageNominal;

  const fastestBeProj =
    comparison.projections.reduce<typeof bestYr10Proj | null>((best, curr) => {
      const val = isReal ? curr.breakEvenRealPostGrad : curr.breakEvenNominalPostGrad;
      if (val === null) return best;
      if (best === null) return curr;
      const bestVal = isReal ? best.breakEvenRealPostGrad : best.breakEvenNominalPostGrad;
      return bestVal === null || val < bestVal ? curr : best;
    }, null);

  const lowestUnfundedProj =
    comparison.projections.find((p) => p.degree.id === comparison.lowestUnfundedId) ??
    comparison.projections[0]!;
  const anyUnfunded = comparison.projections.some((p) => p.totalUnfundedCostNominal > 0.5);
  const doneCount = state.checklist.filter((item) => item.done).length;

  const handleUpdateDegree = (updated: DegreeOption) => {
    onChangeState({
      ...state,
      degrees: state.degrees.map((d) => (d.id === updated.id ? updated : d)),
    });
  };

  const handleAddDegree = () => {
    if (state.degrees.length >= 3) return;
    onChangeState({
      ...state,
      degrees: [...state.degrees, createBlankDegree(state.degrees.length + 1)],
    });
  };

  const handleRemoveDegree = (id: string) => {
    if (state.degrees.length <= 1) return;
    onChangeState({
      ...state,
      degrees: state.degrees.filter((d) => d.id !== id),
    });
  };

  const handleToggleCheck = (id: string) => {
    onChangeState({
      ...state,
      checklist: state.checklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    });
  };

  const handleAddCheck = (category: ChecklistCategory, title: string, timing: string) => {
    onChangeState({
      ...state,
      checklist: [
        ...state.checklist,
        {
          id: `custom-${Date.now().toString(36)}-${state.checklist.length}-${Math.random().toString(36).slice(2, 6)}`,
          category,
          title,
          detail: 'Custom student action item',
          timing,
          done: false,
          custom: true,
        },
      ],
    });
  };

  const handleRemoveCheck = (id: string) => {
    onChangeState({
      ...state,
      checklist: state.checklist.filter((item) => item.id !== id),
    });
  };

  const handleDownloadHtml = () => {
    const html = buildHtmlReport(state, comparison);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`degree-ledger-report-${stamp}.html`, html, 'text/html;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const json = buildJsonReport(state, comparison);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`degree-ledger-report-${stamp}.json`, json, 'application/json;charset=utf-8');
  };

  const handlePrint = () => {
    window.print();
  };

  const handleResetAll = () => {
    onChangeState(createDefaultState());
    setConfirmReset(false);
  };

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="masthead">
        <div className="masthead-top">
          <div className="brand-row">
            <svg
              className="brand-mark"
              viewBox="0 0 64 64"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="14" fill="#194d3e" />
              <rect x="11" y="12" width="42" height="40" rx="6" fill="#fffdf8" />
              <path
                d="M18 22h28M18 30h12M18 38h18M18 44h28"
                stroke="#c8beac"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M18 43 L28 36 L36 39 L46 25"
                fill="none"
                stroke="#194d3e"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="46" cy="25" r="3.4" fill="#9a6b25" />
            </svg>
            <div>
              <p className="eyebrow">College cost planner</p>
              <h1>DegreeLedger</h1>
              <p className="subtitle">
                Compare up to three degrees side by side. Check loan payments, funding gaps, break-even timing, and 10-year net worth right in your browser.
              </p>
            </div>
          </div>

          <div className="toolbar no-print" role="region" aria-label="Global display and export controls">
            <div className="control-group" role="group" aria-label="Currency selector">
              <button
                type="button"
                className="seg-btn"
                aria-pressed={state.currency === 'EUR'}
                onClick={() => onChangeState({ ...state, currency: 'EUR' })}
              >
                EUR
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={state.currency === 'USD'}
                onClick={() => onChangeState({ ...state, currency: 'USD' })}
              >
                USD
              </button>
            </div>

            <div className="fx-box">
              <label htmlFor="fx-rate-input">
                1 EUR =<span className="sr-only"> USD exchange rate</span>
              </label>
              <input
                id="fx-rate-input"
                className="fx-input"
                type="number"
                min={0.1}
                max={10}
                step={0.01}
                value={fxDraft}
                onFocus={() => {
                  setFxFocused(true);
                  setFxDraft(String(state.exchangeRate));
                }}
                onChange={(event) => {
                  const text = event.target.value;
                  setFxDraft(text);
                  if (text.trim() === '') return;
                  const val = Number(text);
                  if (Number.isFinite(val) && val >= 0.1 && val <= 10) {
                    onChangeState({ ...state, exchangeRate: clampExchangeRate(val) });
                  }
                }}
                onBlur={() => {
                  setFxFocused(false);
                  const val = Number(fxDraft);
                  if (fxDraft.trim() !== '' && Number.isFinite(val)) {
                    const clamped = clampExchangeRate(val);
                    onChangeState({ ...state, exchangeRate: clamped });
                    setFxDraft(String(clamped));
                  } else {
                    setFxDraft(String(state.exchangeRate));
                  }
                }}
              />
              <span>USD</span>
            </div>

            <div className="control-group" role="group" aria-label="Valuation basis">
              <button
                type="button"
                className="seg-btn"
                aria-pressed={state.displayMode === 'real'}
                onClick={() => onChangeState({ ...state, displayMode: 'real' })}
              >
                Real
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={state.displayMode === 'nominal'}
                onClick={() => onChangeState({ ...state, displayMode: 'nominal' })}
              >
                Nominal
              </button>
            </div>
          </div>
        </div>

        <div className="toolbar no-print" role="region" aria-label="Report exports and scenario reset">
          <button type="button" className="btn btn-primary" onClick={handleDownloadHtml}>
            Download HTML Report
          </button>
          <button type="button" className="btn" onClick={handleDownloadJson}>
            Download JSON
          </button>
          <button type="button" className="btn" onClick={handlePrint}>
            Print Report
          </button>
          {confirmReset ? (
            <span className="confirm-bar">
              <span>Reset edits?</span>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleResetAll}>
                Confirm
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirmReset(true)}>
              Reset Samples
            </button>
          )}
        </div>

        <nav className="section-nav no-print" aria-label="Page sections">
          <a className="section-nav-link" href="#overview">Overview</a>
          <a className="section-nav-link" href="#analytics">Net Worth &amp; Stress</a>
          <a className="section-nav-link" href="#funding">Funding Gaps</a>
          <a className="section-nav-link" href="#ledger">Decision Ledger</a>
          <a className="section-nav-link" href="#degrees">Edit Degrees</a>
          <a className="section-nav-link" href="#inspector">Amortization</a>
          <a className="section-nav-link" href="#checklist">Checklist</a>
        </nav>
      </header>

      <main id="main-content">
        <div className="notice-bar" role="note">
          <span>
            <strong>Planning notice:</strong> {DISCLAIMER_TEXT}
          </span>
          <span className="save-status" aria-live="polite">
            {savedOk ? 'Saved offline on this device' : 'Session memory only'}
          </span>
        </div>

        <section id="overview" className="kpi-grid" aria-label="Executive comparison highlights">
          <article className="kpi-card">
            <span className="kpi-label">Best Year 10 Net Worth ({isReal ? 'Real' : 'Nom.'})</span>
            <span className={`kpi-value ${bestYr10Value >= 0 ? 'pos' : 'neg'}`}>
              {formatMoney(bestYr10Value, state.currency, state.exchangeRate)}
            </span>
            <span className="kpi-meta">
              <strong>{bestYr10Proj.degree.name}</strong> ({formatMoney(bestYr10Adv, state.currency, state.exchangeRate, { signed: true })} vs baseline)
            </span>
          </article>

          <article className="kpi-card">
            <span className="kpi-label">Fastest Break-Even (Post-Grad)</span>
            <span className="kpi-value">
              {fastestBeProj
                ? formatYears(isReal ? fastestBeProj.breakEvenRealPostGrad : fastestBeProj.breakEvenNominalPostGrad)
                : '30+ yrs'}
            </span>
            <span className="kpi-meta">
              {fastestBeProj
                ? `${fastestBeProj.degree.name} (${formatYears(
                    isReal ? fastestBeProj.breakEvenRealFromStart : fastestBeProj.breakEvenNominalFromStart,
                  )} from start)`
                : 'No option beats working within 30 yrs'}
            </span>
          </article>

          <article className="kpi-card">
            <span className="kpi-label">Lowest Unfunded Cost</span>
            <span className={`kpi-value ${lowestUnfundedProj.totalUnfundedCostNominal > 0.5 ? 'neg' : 'pos'}`}>
              {formatMoney(lowestUnfundedProj.totalUnfundedCostNominal, state.currency, state.exchangeRate)}
            </span>
            <span className="kpi-meta">
              <strong>{lowestUnfundedProj.degree.name}</strong>
              {anyUnfunded ? ' | Check red gaps below' : ' | All options funded'}
            </span>
          </article>

          <article className="kpi-card">
            <span className="kpi-label">Aid &amp; Community Checklist</span>
            <span className="kpi-value">
              {doneCount} / {state.checklist.length}
            </span>
            <span className="kpi-meta">Action items completed offline</span>
            <a className="kpi-link no-print" href="#checklist">
              Open checklist
            </a>
          </article>
        </section>

        <div id="analytics" className="analytics-grid">
          <NetWorthChart
            projections={comparison.projections}
            currency={state.currency}
            exchangeRate={state.exchangeRate}
            displayMode={state.displayMode}
          />
          <AssumptionsBar
            currency={state.currency}
            exchangeRate={state.exchangeRate}
            assumptions={state.assumptions}
            sensitivity={state.sensitivity}
            onChangeAssumptions={(assumptions) => onChangeState({ ...state, assumptions })}
            onChangeSensitivity={(sensitivity) => onChangeState({ ...state, sensitivity })}
            onResetSensitivity={() =>
              onChangeState({
                ...state,
                sensitivity: { aprDelta: 0, salaryDeltaPct: 0, inflationRate: 2.5 },
              })
            }
          />
        </div>

        <CostBreakdownChart
          projections={comparison.projections}
          currency={state.currency}
          exchangeRate={state.exchangeRate}
        />

        <SummaryTable
          projections={comparison.projections}
          currency={state.currency}
          exchangeRate={state.exchangeRate}
          displayMode={state.displayMode}
        />

        <section id="degrees" className="section-block" aria-labelledby="degrees-heading">
          <div className="section-head">
            <div>
              <h2 id="degrees-heading">Compare Degree Scenarios ({state.degrees.length} of 3)</h2>
              <p className="panel-desc">
                Edit any cost, grant, scholarship, work, loan, APR, term, or salary value. Canonical inputs convert cleanly between EUR and USD without drift.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary no-print"
              onClick={handleAddDegree}
              disabled={state.degrees.length >= 3}
            >
              Add Degree ({state.degrees.length}/3)
            </button>
          </div>

          <div className={`degree-grid count-${state.degrees.length}`}>
            {comparison.projections.map((proj, idx) => (
              <DegreeCard
                key={proj.degree.id}
                projection={proj}
                index={idx}
                canRemove={state.degrees.length > 1}
                currency={state.currency}
                exchangeRate={state.exchangeRate}
                displayMode={state.displayMode}
                onUpdate={handleUpdateDegree}
                onRemove={handleRemoveDegree}
              />
            ))}
          </div>
        </section>

        <ScheduleInspector
          projections={comparison.projections}
          currency={state.currency}
          exchangeRate={state.exchangeRate}
          displayMode={state.displayMode}
        />

        <ChecklistPanel
          items={state.checklist}
          onToggle={handleToggleCheck}
          onAdd={handleAddCheck}
          onRemove={handleRemoveCheck}
        />
      </main>

      <footer className="site-footer">
        <p style={{ margin: 0 }}>
          <strong>DegreeLedger</strong> | MIT Licensed open-source college cost planner built for Cosmo Hacks College+ (not registered yet).
        </p>
        <p style={{ margin: 0 }}>
          All calculations run locally in your browser with no external requests, analytics, or account needed. {DISCLAIMER_TEXT}
        </p>
      </footer>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [savedOk, setSavedOk] = useState(true);

  useEffect(() => {
    setSavedOk(saveAppState(state));
  }, [state]);

  return <DegreeLedgerView state={state} savedOk={savedOk} onChangeState={setState} />;
}
