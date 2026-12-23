# AarogyNet Data Dictionary & Source Provenance

## 1. Primary Surveillance Source
- **File:** `2026weekly data for arogyaNet .pdf` (workspace path: `/public/assets/aistudio/2026weekly_data_for_arogyaNet__8ee5f193.pdf`)
- **Publisher:** Integrated Disease Surveillance Programme (IDSP), National Centre for Disease Control (NCDC), Ministry of Health & Family Welfare, Government of India
- **Coverage:** Weeks 1–8 of 2026 (`29 December 2025` to `22 February 2026`)
- **Pages Inspected:** 176 pages (8 cover maps, 8 weekly chart pages, 160 landscape outbreak/summary table pages)
- **Records Extracted:** **302 unique outbreak records** (exact 1:1 match against weekly chart `N=` totals: Wk 1 = 29, Wk 2 = 26, Wk 3 = 27, Wk 4 = 40, Wk 5 = 40, Wk 6 = 40, Wk 7 = 42, Wk 8 = 58)
- **Aggregates Verified:** 10,089 reported cases · 10 reported deaths · 27 States/UTs · 174 State–District pairs · 29 canonical disease categories · 26 late-reported records

## 2. Processed Files (`src/data/processed/`)
- `outbreaks.json` — Complete 302-record structured dataset preserving raw and normalized fields, source PDF page range, and extraction flags.
- `weekly-summaries.json` — Per-week cover sheet reporting counts, NIL report counts, and chart validation checks.
- `extraction-audit.json` — Machine-readable completeness, missing-field counts, and limitations manifest.
- `district-centroids.json` — Real centroid coordinates computed from local district boundary GeoJSON (plus documented HQ coordinates for 6 districts carved after the 2011 census boundary set).

## 3. Geographic Boundary Data (`public/maps/`)
- `india-states.geojson` (501 KB, 37 features including Telangana, Jammu & Kashmir, and Ladakh)
  - Source: `datta07/INDIAN-SHAPEFILES` (`INDIA_STATES.geojson`, simplified to 0.015° tolerance for web performance)
  - Resolution: State / UT administrative polygons
- `india-districts.geojson` (498 KB, 760 features across all 36 States/UTs)
  - Source: `udit-001/india-maps-data` (`geojson/india.geojson`, simplified to 0.012° tolerance)
  - Resolution: District administrative polygons (base `2011_c` + reorganized states)
- **Reorganized District Mapping Notes:** Six districts reported in IDSP 2026 (`Sri Sathya Sai`, `Tirupati`, `Alluri Sitharama Raju`, `Mayiladuthurai`, `Noklak`, `South East Delhi`) and two Gujarat districts (`Arvalli`, `Chhota Udepur`) post-date the base polygon edition and are pinned to verified headquarters coordinates with explicit boundary annotations in the UI.
- **Base Map Tiles:** OpenStreetMap standard raster tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with required `© OpenStreetMap contributors` attribution.

## 4. Known Source Limitations
1. **Late-Reported Table Schema:** The PDF "Disease Outbreaks of Previous Weeks Reported Late" tables omit the `Date of Reporting` column. All 26 affected records keep `reportingDate: null` instead of fabricating dates.
2. **Missing Historical Tables:** The 2022–2025 comparison bar charts on page 2 of each weekly PDF are embedded chart graphics without numeric tables; AarogyNet does not fabricate historical numeric series from them.
3. **Unavailable Operational Denominators:** District populations, hospital admissions, ICU beds, isolation room stock, and diagnostic kit inventory are absent from the source PDF.
4. **Source PDF Typos Preserved:** Minor ID inconsistencies in the source PDF (`KL/ERN/2026/62`–`67` missing `/3/`, `KL/K0T/2026/8/263` zero-for-O) are preserved as-is with flags in `extractionFlags`.
5. **Missing Design File:** `Pasted text.txt` was not attached in this workspace; styling implements the Civic Maritime & Stone design system specified in the master execution prompt.
