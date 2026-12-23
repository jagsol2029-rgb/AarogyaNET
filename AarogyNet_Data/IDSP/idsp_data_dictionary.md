# AarogyNet IDSP 2026 Data Dictionary (Weeks 1–13)

**Scope:** Official NCDC / IDSP Weekly Outbreak Reports, Weeks 1–13 of 2026 (29 Dec 2025 – 29 Mar 2026).  
**Total Structured Records:** 529 (302 from Weeks 1–8 + 227 from Weeks 9–13).  
**Isolation Note:** IDSP Week 26 Maharashtra pilot (`idsp-week26-mh-pilot.json`) is strictly separate and never pooled into this dataset.

## Primary Files in `AarogyNet_Data/IDSP/`
| File | Description |
|---|---|
| `source_manifest.json` | Authoritative register of source PDFs, page counts, and alert totals |
| `idsp_outbreak_records_2026.json` / `.csv` | All 529 structured outbreak alerts (current + late) |
| `idsp_weekly_summary_2026.json` / `.csv` | Weekly summary metrics, cover-page counts, and reconciliation flags |
| `idsp_disease_weekly_counts_2026.json` / `.csv` | Week × disease aggregated alerts, cases, deaths, and affected states/districts |
| `idsp_historical_comparison.json` | 2022–2026 cumulative vector-chart values (±1 rounding) + exact 2026 check |
| `idsp_reporting_status_2026.json` | Weekly States/UTs submitting, NIL report counts, and named reporting states |
| `idsp_late_reported_outbreaks_2026.json` | All 59 previous-week late-reported alerts (`reporting_date: null`) |
| `idsp_disease_aliases.json` | Orthographic alias rules and medically distinct diseases kept separate |
| `idsp_validation_report.json` | Full programmatic validation, anomalies, and deliverable status register |

## Key Fields (`idsp_outbreak_records_2026`)
- `unique_id`: Official IDSP identifier preserved verbatim (including source typos like `KL/K0T/2026/8/263`).
- `reporting_week`: Bulletin issue week (1–13). Does NOT always equal onset week.
- `reporting_period_start` / `reporting_period_end`: ISO-8601 week window (Mon–Sun).
- `state_ut` / `state_ut_raw`: Normalized state/UT name alongside verbatim PDF string.
- `district` / `district_raw`: Normalized district name alongside verbatim PDF string.
- `disease_illness` / `disease_illness_raw`: Orthographically cleaned label alongside verbatim PDF text.
- `cases` / `deaths`: Integer counts reported in PDF (`null` if omitted; never imputed to 0).
- `outbreak_start_date`: ISO-8601 onset date from PDF.
- `reporting_date`: ISO-8601 reporting date (`null` for all 59 late-reported rows where column is absent in PDF).
- `reporting_lag_days`: `reporting_date - outbreak_start_date` in days (`null` if either date missing; negative values preserved and flagged).
- `record_category`: `Current-week report` vs `Previous-week outbreak reported late`.
- `extraction_status`: `extracted_verified`, `extracted_visually_verified`, `extracted_with_source_anomaly`, or `needs_manual_review`.
