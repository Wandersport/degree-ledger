# DegreeLedger

DegreeLedger is an MIT-licensed college cost planner built for Cosmo Hacks College+ (not registered yet). It runs locally in your browser to help students compare one to three degree scenarios side by side with clear assumptions, bounded loan amortization, explicit unfunded cost gaps, break-even timing against opportunity cost, and 10-year cumulative net worth trajectories.

> **Disclaimer:** All preloaded figures are illustrative editable samples for educational planning only. DegreeLedger does not provide financial, tax, legal, or admissions advice. Verify official tuition, grant eligibility, living costs, and loan terms directly with each institution and lender.

## Key Features

- **1 to 3 Degree Comparison:** Add, remove, and edit up to three degree tracks with individual duration (1 to 6 years), annual tuition, housing, living expenses, grants, scholarships, net part-time work, annual loan borrowing, APR, repayment term (1 to 30 years), and expected starting salary.
- **Explicit Unfunded Cost Tracking:** Shows Year 1 funding shortfalls and catches later-year inflation-induced unfunded gaps directly instead of hiding them inside debt or cash assumptions.
- **True Bounded Monthly Amortization:** Handles zero borrowing, zero APR loans, subsidized vs unsubsidized monthly in-school interest compounding, and exact final-month balance clearing to zero. Inspect either annual rollups or full monthly schedules with verified totals rows.
- **Opportunity Cost and Break-Even Analysis:** Compares each degree track against working immediately at an editable alternative salary with shared tax, wage growth, and baseline living assumptions. Shows break-even years post-graduation and cumulative 10-year net worth in real (today's purchasing power) or nominal terms.
- **Sensitivity Stress Tests:** Interactive keyboard-accessible sliders for APR shift (-3.00 to +5.00 percentage points), starting salary shift (-30% to +30%), and annual inflation (0.00% to 8.00%).
- **Consistent EUR / USD Conversion:** Canonical inputs remain stored in EUR and convert cleanly to USD (and back) at an editable exchange rate without cumulative rounding drift.
- **Community and Scholarship Checklist:** Actionable offline checklist covering aid verification, subsidized vs unsubsidized loan terms, scholarships, peer outreach, and campus work, with status filters and custom task creation.
- **Self-Contained Decision Reports:** Download printable, standalone HTML reports (with inline SVG chart, tables, checklist status, and strict Content Security Policy) and structured JSON exports reflecting live edits, or print directly with the tuned print stylesheet.
- **Local Offline Persistence:** Stores state in `localStorage` under `degreeledger.state.v1` and registers a build-generated service worker precaching the compiled JS/CSS shell for offline reloads with zero external network requests.
- **Accessible Interface:** High-contrast typography, custom accessible SVG visualizations with titles and descriptions, skip link, roving-focus keyboard tabs, explicit form labels, reduced-motion support, and responsive layouts down to 390px mobile screens.

## Economic Model and Formulas

### 1. Study Funding and Unfunded Gap (Year `y` from `1` to `years`)

With inflation rate `i`, the cost index for study year `y` is `c(y) = (1 + i)^(y - 1)`.

- `studyCost(y) = (tuition + housing + living) * c(y)`
- `nonLoanFunding(y) = (grants + scholarships + partTimeWork) * c(y)`
- `loanDisbursed(y) = loanBorrowing` (nominal annual disbursement)
- If `studyCost(y) > nonLoanFunding(y) + loanDisbursed(y)`, the difference is recorded explicitly as `unfundedCost(y)` and deducted from cash assets.
- If funding exceeds cost, the excess is recorded as `surplusCash(y)` and added to cash assets.

### 2. In-School Interest and Bounded Amortization

With effective annual rate `effectiveApr = clamp(apr + aprDelta, 0, 35)`, monthly rate `r = effectiveApr / 100 / 12`, and repayment term `n = repaymentYears * 12`:

- At the start of each study year, `loanBorrowing` is added to the study balance. When **Accrue interest during study** is enabled, balance compounds monthly for 12 months (`balance = balance * (1 + r)`).
- At graduation, if `balanceAtGraduation` is positive:
  - When `r = 0`, `monthlyPayment = balanceAtGraduation / n`.
  - When `r > 0`, `monthlyPayment = P * (r * (1 + r)^n) / ((1 + r)^n - 1)`.
- Each month computes interest on remaining balance, caps principal to remaining balance, and forces the final month (`month = n`) to clear `endingBalance` exactly to `0`.

### 3. Opportunity Cost and Real Discounting

- Baseline working path accumulates `netIncome - baselineLiving` each year from Year 1 through Year 30, growing wages by `annualSalaryGrowth` and living costs by inflation `i`.
- Annual real opportunity cost during study equals `(baselineNetIncome + studyCost - nonLoanFunding - baselineLiving) / (1 + i)^y`.
- Real net worth equals `nominalNetWorth / (1 + i)^y`, where `nominalNetWorth = cashAssets - debtBalance`.

### 4. Break-Even Timing

Break-even is computed over a 30-year internal horizon (`PROJECTION_HORIZON_YEARS = 30`) so programs paying off after Year 10 still resolve accurately. If a degree is ahead of the baseline at graduation and remains ahead, post-graduation break-even is `0` (`At grad`). Otherwise, the model finds the first post-graduation linear interpolation crossing where `degreeNetWorth - baselineNetWorth` transitions from negative to non-negative.

## Privacy and Offline Architecture

- Zero external runtime requests, fonts, CDNs, analytics, or user accounts.
- Strict Content Security Policy in `index.html` and in every exported HTML report.
- Service worker (`public/sw.js`) receives an exact build-time asset precache manifest from `vite.config.ts` so a single production load enables full offline reload under `/ws100-tools/degree-ledger/`.
- All data remains strictly on the user's device.

## Development, Testing, and Build

Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run build
npm run preview
```

Production assets are built with `base: '/ws100-tools/degree-ledger/'`. GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm test`, and `npm run build` on Node 22.

The test suite covers math and amortization invariants, break-even edge cases, unfunded gap tracking, EUR/USD conversion, persistence recovery, HTML/JSON report accuracy and XSS escaping, and SSR-rendered UI accessibility checks using Node's built-in test runner.

## Project Structure

- `src/model/types.ts`: Domain interfaces and calculation types
- `src/model/math.ts`: Pure financial engine, bounded amortization, break-even, and sensitivity logic
- `src/model/currency.ts`: Canonical EUR/USD conversion and formatting helpers
- `src/model/defaults.ts`: Illustrative Economics degree samples, checklist, and disclaimer
- `src/model/storage.ts`: Validated `localStorage` persistence and fallback parsing
- `src/model/report.ts`: Self-contained HTML and JSON report generators with inline SVG
- `src/components/`: Accessible UI components (`NetWorthChart`, `CostBreakdownChart`, `AssumptionsBar`, `DegreeCard`, `SummaryTable`, `ScheduleInspector`, `ChecklistPanel`, `MoneyInput`, `NumberDraftInput`)
- `src/App.tsx`: Top-level state, exports, toolbar, and layout
- `src/styles.css`: Responsive personal finance stylesheet with print and reduced-motion rules
- `public/`: App icon, web manifest, and service worker template

## Credits and License

- Built for Cosmo Hacks College+ (not registered yet).
- Built with React 19, TypeScript 5, and Vite 7 (no third-party charting, UI, or CSS libraries).
- Custom icons, typography palette, financial engine, and SVG visualizations authored specifically for DegreeLedger.
- Licensed under the [MIT License](LICENSE).
