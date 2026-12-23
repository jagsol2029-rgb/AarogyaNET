# AarogyNet — Modern Scientific Intelligence

Public-health outbreak intelligence and visual reporting frontend built on **React 19 + TypeScript + Vite + Tailwind CSS v4**, grounded in the 2026 IDSP Weekly Outbreak Reports (Weeks 1–8, 29 December 2025 – 22 February 2026; 176 source PDF pages, **302 verified outbreak records**).

Design system: **Modern Scientific Intelligence** with `Manrope` (licensed fallback for Google Sans), `Source Sans 3`, `IBM Plex Mono`, `Nunito Sans` (Simple Edition prose), `Noto Sans Devanagari` fallback, WCAG 2.2 `#FFEB3B` focus rings, Okabe-Ito categorical palette, and **5 switchable presentation themes** (*Civic Maritime*, *Nature & Prevention*, *Scientific Atlas*, *Warm Human Health*, *Monsoon Intelligence*).

## Prerequisites & Local Run

- Node.js 18+ and npm

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Run unit tests for analytics, explainable intelligence, research validation, visual report compilation, and evidence engine logic:

```bash
npx tsx --test src/utils/analytics.test.ts src/utils/intelligence.test.ts src/utils/researchValidation.test.ts src/utils/reportBuilder.test.ts src/utils/evidenceEngine.test.ts
```

## Generate Your First AarogyNet PDF Report

1. Start the app (`npm run dev`) and open **Reports** (`/reports`) in the top navigation bar.
2. In the left sidebar, keep the default **India — IDSP 2026 (Weeks 1–8)** scope or filter by State, District, Disease, or switch to the isolated **Maharashtra Week 26 Pilot**.
3. Choose a reading edition (**Simple**, **Student**, or **Research** — numerical KPIs stay strictly identical across all three), select any of the 5 presentation themes, pick page orientation (**Portrait + Landscape Wide Tables** recommended), and toggle optional sections.
4. Inspect the live multipage A4 web preview on the right, then click **Download PDF Report** to generate a real multipage vector PDF (`jspdf` + `jspdf-autotable` + 3× DPI Canvas charts, clickable HTTPS references, and `Page X of Y` running footers). You can also use **Print A4** or **Export JSON**.

## Screens & Capabilities

1. **Overview & Signal Triage (`/`)**: KPI strip separating observed, derived, and unavailable metrics; interactive weekly trend bar chart; reactive **Explainable Intelligence Summary** panel; collapsible filter sidebar with saved presets (`localStorage`); searchable, sortable, paginated triage queue; and Maharashtra Pilot & Reference Registry strip.
2. **India Interactive Risk Map (`/map`)**: Direct Leaflet map with simplified India State/UT (37 features) and District (760 features) GeoJSON boundaries (`public/maps/`), OpenStreetMap base tiles with offline fallback notice, `Focus Maharashtra` action, geographic search autocomplete, `India → State → District` drill-down breadcrumb, `?state=&district=&focus=` deep links, hatched zero-report regions, crisp centroid markers, and MH Census 2011/LGD + Week 26 pilot context.
3. **Outbreak Timeline Explorer (`/timeline`)**: Week 1–8 scrubber with Prev/Next and calm playback (`1800ms`), custom onset date-range filtering, regular vs. late-reported stacked volume chart, week-over-week KPI deltas, explainable insights, top diseases/states, unlinked repeat district–disease co-occurrences, and source table.
4. **Cluster Identification & Knowledge Graph (`/graph`)**: Deterministic `d3-force` SVG network distinguishing confirmed source edges (solid), derived repeat district–disease associations (dashed), and unconfirmed same-state ≤10-day hypotheses (dotted).
5. **Forecast & Demand (`/forecast`)**: Observed weekly series vs damped linear trend projection (φ=0.75) with 80% residual interval, rolling 1-step backtest metrics, honest suppression when sparse, clearly labeled illustrative resource ratios, and institutional 5-year modelling prerequisite note.
6. **What-if Scenarios (`/scenarios`)**: Four named presets (`Current Baseline`, `Rapid Containment`, `Expanded Testing`, `Delayed Response`), six counterfactual response sliders anchored to Week 8, and a shaded ±20% sensitivity/uncertainty band.
7. **Maharashtra Pilot & Environmental Intelligence (`/environment`)**: Five tabs covering Maharashtra Pilot (separately scoped Wk 1–8 vs Wk 26 6-record extract w/ `43 vs 58` & `ID 1042` hazard flags + Census 2011/LGD crosswalk), Vector-Borne & Mortality Audit, Weather & Air Quality (on-demand public NASA POWER fetcher with `-999 → null`), WASH & Water Quality, and Healthcare Infrastructure.
8. **Historical Intelligence (`/history`)**: Dedicated side-by-side non-aggregable cohort view (W1–W8 vs MH Week 26 pilot), NCVBDC JE 2018–2026 trend preserving blank `null` gaps (`connectNulls={false}`), Dengue benchmarks & 2023 NCVBDC vs MCCD mortality audit, weekly reporting lag trend, and recurring district reporting.
9. **Visual Intelligence Reports (`/reports`)**: Configurable A4 report builder with 3 reading editions, 5 themes, orientation options, live multipage preview, true multipage vector PDF download, Print A4, and JSON export.
10. **Evidence & Solutions (`/evidence`)**: Four tabs covering Government Guidance (9 verified official HTTPS portals), Scientific Research (zero-fabrication policy + optional user-triggered live NCBI PubMed E-utilities search), Historical Intelligence linked to real IDSP W1–W8 records, and Tiered Response Options, paired with a `localStorage`-persisted 6-state human-review workflow.
11. **Brand Palette Explorer (`/palette`)**: Preview and switch all 5 presentation themes live across cards, cover, chart series, risk-map ramp, and typography; copy hex tokens; restore default; and export active theme tokens as JSON or CSS.
12. **Data Quality & Trust Centre (`/data-quality`)**: Provenance Taxonomy Legend (`Observed`, `Derived`, `Estimated`, `Forecast`, `Simulated`, `Missing`), `Completeness & Audit`, searchable `Source Registry (14)`, searchable `Data Dictionary`, `Methodology & Formulas`, and `Future Backend Blueprint`.
13. **Investigation Brief (`/investigation` & `/investigation/:id`)**: 3-column brief with source record identity, reporting timeline (IST), mini Leaflet map, related alerts, verbatim official comments, severity drivers, analyst review actions, local notes, and Markdown export.
14. **Printable PDF Brief (`/print-brief`) & Presentation Mode (`/presentation`)**: Lightweight browser-print brief and 8-slide competition deck with keyboard navigation (`ArrowLeft`/`ArrowRight`/`Escape`).

## Standardized Research Data Layer (`src/data/standardized/` & `src/data/metadata/`)

- `dataset-registry.json` — 14 audited government datasets & portals with explicit verification status, periods, and quality notes
- `evidence-guidance.json` — 9 verified official government guidance entries, 4 tiered response options, and zero-fabrication PubMed policy
- `idsp-week26-mh-pilot.json` — 6 exact Maharashtra Week 26, 2026 alerts (strictly separated from Weeks 1–8) + 8 dual-URL indexed 2026 bulletins
- `ncvbdc-je-2018-2026.json` — NCVBDC Japanese Encephalitis (2018–Jul 2026 provisional; blank WB 2020–2026 preserved as `null`)
- `dengue-mortality-audit.json` — Jan–Jun 2026 provisional dengue, 2025/2023 benchmarks, and 2023 NCVBDC vs MCCD mortality audit
- `maharashtra-population-lgd.json` — Maharashtra Census 2011 baseline, LGD entity counts (73,625), and district crosswalk (renamed/split/merged caveats)
- `health-infrastructure.json` — HMIS 2.0, Health Dynamics 2022–23 staffing, NHA 2023–24, and ABDM Dec 2026 registry counts
- `wash-water-quality.json` — JJM WQMIS FY 2026–27 (as of 21 Dec 2026) and CGWB 2024 vs 2025 chemical groundwater exceedances
- `environmental-sources.json` — IMD Pune gridded specs, NASA POWER daily centroids, and CPCB/MPCB 10-city registry

## Data Integrity & Provenance

- **Source file**: `2026weekly data for arogyaNet .pdf` (176 pages, Weeks 1–8)
- **Extraction audit**: `src/data/processed/extraction-audit.json` (302/302 extracted, 0 anomalies, 0 duplicate IDs, 10,089 cases, **10 deaths**, 27 States/UTs, 174 districts, 29 diseases, 26 late-reported records preserving `reportingDate: null`)
- **PDF typography note**: Google Sans cannot be legally bundled inside generated PDFs; the web app uses `Manrope` (heading fallback), `Source Sans 3`, `IBM Plex Mono`, `Nunito Sans`, and `Noto Sans Devanagari`, while generated PDFs use standard Type-1 Helvetica & Courier families with 3× DPI rasterized charts for universal offline viewing.
- **Validation guardrails (`src/utils/researchValidation.ts`)**: Sentinel masking (`-999 → null`), safe CFR without null-to-zero coercion, blocked incompatible 2026 ÷ 2011 incidence rates, sequence gap detection (`ID 1042`), headline vs chart sum reconciliation (`43 vs 58`), and Maharashtra district crosswalk.
- **No fabricated claims**: District centroids never represent patient addresses; hatched map regions denote zero reported alerts rather than "low risk"; chemical groundwater exceedances are never conflated with bacterial outbreaks; ABDM registry counts are never treated as hospital beds; PubMed search runs only when explicitly triggered by the user.
- **No backend infrastructure**: Theme selection, analyst dispositions, evidence review statuses, notes, saved filters, and activity history persist strictly in browser `localStorage` and **never modify** official government-reported statuses.

## Future Backend Integration

Replace the static JSON imports inside `src/services/surveillanceApi.ts` and `src/services/researchDataService.ts` with authenticated REST calls while keeping TypeScript interfaces unchanged. Role-based access control, immutable analyst audit logs, server-side PDF rendering, PubMed proxy caching, and automated IDSP/IHIP ingestion pipelines are detailed under `/data-quality` → `Future Backend Blueprint`.

