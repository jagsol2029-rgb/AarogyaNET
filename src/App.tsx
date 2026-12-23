/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AnalystProvider } from './hooks/useAnalystState';
import { ThemeProvider } from './theme/ThemeProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteLoadingFallback } from './components/EditorialPrimitives';
import { AppShell } from './layouts/AppShell';
import { OverviewPage } from './pages/OverviewPage';

const RiskMapPage = lazy(() => import('./pages/RiskMapPage').then(m => ({ default: m.RiskMapPage })));
const TimelineExplorerPage = lazy(() =>
  import('./pages/TimelineExplorerPage').then(m => ({ default: m.TimelineExplorerPage }))
);
const ClusterGraphPage = lazy(() =>
  import('./pages/ClusterGraphPage').then(m => ({ default: m.ClusterGraphPage }))
);
const ForecastPage = lazy(() => import('./pages/ForecastPage').then(m => ({ default: m.ForecastPage })));
const ScenariosPage = lazy(() => import('./pages/ScenariosPage').then(m => ({ default: m.ScenariosPage })));
const DataQualityPage = lazy(() =>
  import('./pages/DataQualityPage').then(m => ({ default: m.DataQualityPage }))
);
const EnvironmentalIntelPage = lazy(() =>
  import('./pages/EnvironmentalIntelPage').then(m => ({ default: m.EnvironmentalIntelPage }))
);
const InvestigationBriefPage = lazy(() =>
  import('./pages/InvestigationBriefPage').then(m => ({ default: m.InvestigationBriefPage }))
);
const PrintableBriefPage = lazy(() =>
  import('./pages/PrintableBriefPage').then(m => ({ default: m.PrintableBriefPage }))
);
const PresentationModePage = lazy(() =>
  import('./pages/PresentationModePage').then(m => ({ default: m.PresentationModePage }))
);
const VisualReportsPage = lazy(() =>
  import('./pages/VisualReportsPage').then(m => ({ default: m.VisualReportsPage }))
);
const EvidenceSolutionsPage = lazy(() =>
  import('./pages/EvidenceSolutionsPage').then(m => ({ default: m.EvidenceSolutionsPage }))
);
const HistoricalIntelligencePage = lazy(() =>
  import('./pages/HistoricalIntelligencePage').then(m => ({ default: m.HistoricalIntelligencePage }))
);
const PaletteExplorerPage = lazy(() =>
  import('./pages/PaletteExplorerPage').then(m => ({ default: m.PaletteExplorerPage }))
);
const EarlySignalsPage = lazy(() =>
  import('./pages/EarlySignalsPage').then(m => ({ default: m.EarlySignalsPage }))
);

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <ThemeProvider>
          <AnalystProvider>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/presentation" element={<PresentationModePage />} />
                <Route
                  path="*"
                  element={
                    <AppShell>
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <Routes>
                          <Route path="/" element={<OverviewPage />} />
                          <Route path="/signals" element={<EarlySignalsPage />} />
                          <Route path="/signals/:signalId" element={<EarlySignalsPage />} />
                          <Route path="/map" element={<RiskMapPage />} />
                          <Route path="/atlas" element={<RiskMapPage />} />
                          <Route path="/timeline" element={<TimelineExplorerPage />} />
                          <Route path="/graph" element={<ClusterGraphPage />} />
                          <Route path="/forecast" element={<ForecastPage />} />
                          <Route path="/scenarios" element={<ScenariosPage />} />
                          <Route path="/environment" element={<EnvironmentalIntelPage />} />
                          <Route path="/history" element={<HistoricalIntelligencePage />} />
                          <Route path="/reports" element={<VisualReportsPage />} />
                          <Route path="/stories" element={<VisualReportsPage />} />
                          <Route path="/evidence" element={<EvidenceSolutionsPage />} />
                          <Route path="/palette" element={<PaletteExplorerPage />} />
                          <Route path="/data-quality" element={<DataQualityPage />} />
                          <Route path="/investigation" element={<InvestigationBriefPage />} />
                          <Route path="/investigation/:id" element={<InvestigationBriefPage />} />
                          <Route path="/print-brief" element={<PrintableBriefPage />} />
                          <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                      </Suspense>
                    </AppShell>
                  }
                />
              </Routes>
            </Suspense>
          </AnalystProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
