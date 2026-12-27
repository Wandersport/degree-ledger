import { useState } from 'react';
import type { CurrencyCode, DegreeProjection, DisplayMode } from '../model/types.ts';
import { displayToEur, eurToDisplay, formatMoney, formatYears } from '../model/currency.ts';
import { displayDegreeName } from '../model/defaults.ts';
import { computeNiceAxisTicks } from '../model/math.ts';
import { SERIES_COLORS } from '../model/report.ts';

interface NetWorthChartProps {
  projections: DegreeProjection[];
  currency: CurrencyCode;
  exchangeRate: number;
  displayMode: DisplayMode;
}

export function NetWorthChart({
  projections,
  currency,
  exchangeRate,
  displayMode,
}: NetWorthChartProps) {
  const [selectedYear, setSelectedYear] = useState(10);

  const width = 680;
  const height = 296;
  const pad = { top: 22, right: 20, bottom: 42, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const isReal = displayMode === 'real';
  const allValues: number[] = [0];
  for (const proj of projections) {
    for (const row of proj.series10) {
      allValues.push(isReal ? row.netWorthReal : row.netWorthNominal);
      allValues.push(isReal ? row.baselineNetWorthReal : row.baselineNetWorthNominal);
    }
  }

  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const niceDisplay = computeNiceAxisTicks(
    eurToDisplay(rawMin, currency, exchangeRate),
    eurToDisplay(rawMax, currency, exchangeRate),
    5,
  );
  const yMin = displayToEur(niceDisplay.yMin, currency, exchangeRate);
  const yMax = displayToEur(niceDisplay.yMax, currency, exchangeRate);
  const ticks = niceDisplay.ticks.map((t) => displayToEur(t, currency, exchangeRate));

  const xScale = (yr: number) => pad.left + (yr / 10) * plotW;
  const yScale = (val: number) => pad.top + ((yMax - val) / Math.max(1, yMax - yMin)) * plotH;

  const baselineSeries = projections[0]?.series10 ?? [];
  const baselinePath = baselineSeries
    .map(
      (row, idx) =>
        `${idx === 0 ? 'M' : 'L'}${xScale(row.year).toFixed(1)},${yScale(
          isReal ? row.baselineNetWorthReal : row.baselineNetWorthNominal,
        ).toFixed(1)}`,
    )
    .join(' ');

  const zeroY = yScale(0);
  const showZero = zeroY >= pad.top && zeroY <= height - pad.bottom;
  const focusX = xScale(selectedYear);

  const titleText = `10-year cumulative net worth (${isReal ? 'real today money' : 'nominal'})`;
  const descText = projections
    .map((proj, idx) => {
      const yr10 = isReal ? proj.year10NetWorthReal : proj.year10NetWorthNominal;
      const be = isReal ? proj.breakEvenRealPostGrad : proj.breakEvenNominalPostGrad;
      return `${displayDegreeName(proj.degree, idx)}: Year 10 ${formatMoney(yr10, currency, exchangeRate)}, break-even ${formatYears(be)} post-graduation`;
    })
    .join('; ');

  const activeBaseline = baselineSeries[selectedYear];
  const activeBaseVal = activeBaseline
    ? isReal
      ? activeBaseline.baselineNetWorthReal
      : activeBaseline.baselineNetWorthNominal
    : 0;

  return (
    <section className="panel" aria-labelledby="nw-chart-title">
      <div className="panel-header">
        <div>
          <h2 id="nw-chart-title">10-Year Cumulative Net Worth</h2>
          <p className="panel-desc">
            Degree cash minus loan debt compared against working immediately (dashed baseline).{' '}
            {isReal ? 'Adjusted to Year 0 purchasing power.' : 'Shown in nominal future currency.'}
          </p>
        </div>
      </div>

      <div className="chart-wrap">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby="nw-svg-title nw-svg-desc"
        >
          <title id="nw-svg-title">{titleText}</title>
          <desc id="nw-svg-desc">{descText}</desc>

          {ticks.map((val, idx) => {
            const y = yScale(val);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#e1d9ca"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12.5"
                  fill="#525a63"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatMoney(val, currency, exchangeRate, { compact: true })}
                </text>
              </g>
            );
          })}

          {showZero && (
            <line
              x1={pad.left}
              y1={zeroY}
              x2={width - pad.right}
              y2={zeroY}
              stroke="#7f7666"
              strokeWidth="1.25"
            />
          )}

          {/* Selected year guide */}
          <line
            x1={focusX}
            y1={pad.top}
            x2={focusX}
            y2={height - pad.bottom}
            stroke="#c5bba8"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          {/* Baseline curve */}
          {baselinePath && (
            <path
              d={baselinePath}
              fill="none"
              stroke="#525d69"
              strokeWidth="2"
              strokeDasharray="6 5"
              strokeLinecap="round"
            />
          )}

          {/* Degree curves */}
          {projections.map((proj, idx) => {
            const color = SERIES_COLORS[idx % SERIES_COLORS.length]!;
            const pathData = proj.series10
              .map(
                (row, i) =>
                  `${i === 0 ? 'M' : 'L'}${xScale(row.year).toFixed(1)},${yScale(
                    isReal ? row.netWorthReal : row.netWorthNominal,
                  ).toFixed(1)}`,
              )
              .join(' ');
            const beStart = isReal ? proj.breakEvenRealFromStart : proj.breakEvenNominalFromStart;
            const showBeMarker = beStart !== null && beStart <= 10;
            const beX = showBeMarker ? xScale(beStart) : 0;
            const beLowIdx = showBeMarker ? Math.floor(beStart) : 0;
            const beHighIdx = Math.min(10, beLowIdx + 1);
            const frac = showBeMarker ? beStart - beLowIdx : 0;
            const lowRow = proj.series10[beLowIdx];
            const highRow = proj.series10[beHighIdx];
            const lowVal = lowRow ? (isReal ? lowRow.netWorthReal : lowRow.netWorthNominal) : 0;
            const highVal = highRow ? (isReal ? highRow.netWorthReal : highRow.netWorthNominal) : lowVal;
            const beY = yScale(lowVal + (highVal - lowVal) * frac);

            const selRow = proj.series10[selectedYear];
            const selVal = selRow ? (isReal ? selRow.netWorthReal : selRow.netWorthNominal) : 0;

            return (
              <g key={proj.degree.id}>
                <path
                  d={pathData}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {showBeMarker && (
                  <g>
                    <circle cx={beX} cy={beY} r="5.5" fill="#fffdf8" stroke={color} strokeWidth="2.2" />
                    <circle cx={beX} cy={beY} r="2" fill={color} />
                  </g>
                )}
                <circle
                  cx={focusX}
                  cy={yScale(selVal)}
                  r="4.5"
                  fill={color}
                  stroke="#fffdf8"
                  strokeWidth="1.8"
                />
              </g>
            );
          })}

          {/* Baseline active dot */}
          <circle
            cx={focusX}
            cy={yScale(activeBaseVal)}
            r="3.8"
            fill="#525d69"
            stroke="#fffdf8"
            strokeWidth="1.5"
          />

          {/* X-axis ticks */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((yr) => (
            <text
              key={yr}
              x={xScale(yr)}
              y={height - 15}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight={yr === selectedYear ? 700 : 400}
              fill={yr === selectedYear ? '#171c20' : '#525a63'}
            >
              {yr === 0 ? 'Start' : `Y${yr}`}
            </text>
          ))}
        </svg>
      </div>

      <div className="chart-legend">
        <span className="legend-item">
          <span className="swatch-baseline" aria-hidden="true" />
          No-degree baseline
        </span>
        {projections.map((proj, idx) => (
          <span className="legend-item" key={proj.degree.id}>
            <span
              className="swatch"
              style={{ background: SERIES_COLORS[idx % SERIES_COLORS.length] }}
              aria-hidden="true"
            />
            {displayDegreeName(proj.degree, idx)}
          </span>
        ))}
        <span className="legend-item">
          <span
            aria-hidden="true"
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              border: '2px solid #194d3e',
              display: 'inline-block',
            }}
          />
          Break-even marker
        </span>
      </div>

      <div className="scrubber-bar">
        <div className="scrubber-top">
          <label htmlFor="year-scrubber">
            <strong>Inspect Year {selectedYear}</strong> ({selectedYear === 0 ? 'Enrollment' : `${selectedYear} yr${selectedYear === 1 ? '' : 's'} from start`})
          </label>
          <span style={{ color: '#525a63', fontVariantNumeric: 'tabular-nums' }}>
            Baseline: <strong>{formatMoney(activeBaseVal, currency, exchangeRate)}</strong>
          </span>
        </div>
        <input
          id="year-scrubber"
          type="range"
          min={0}
          max={10}
          step={1}
          value={selectedYear}
          onChange={(event) => setSelectedYear(Number(event.target.value))}
        />
        <div className="scrubber-pills">
          {projections.map((proj, idx) => {
            const snap = proj.series10[selectedYear];
            const val = snap ? (isReal ? snap.netWorthReal : snap.netWorthNominal) : 0;
            const delta = snap
              ? isReal
                ? snap.deltaVsBaselineReal
                : snap.deltaVsBaselineNominal
              : 0;
            return (
              <span className="scrubber-pill" key={proj.degree.id}>
                <span
                  className="dot"
                  style={{ background: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                  aria-hidden="true"
                />
                <strong>{displayDegreeName(proj.degree, idx)}:</strong>{' '}
                {formatMoney(val, currency, exchangeRate)}{' '}
                <span className={delta >= 0 ? 'pos-text' : 'neg-text'}>
                  ({formatMoney(delta, currency, exchangeRate, { signed: true })})
                </span>
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
