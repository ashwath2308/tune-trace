import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { WelcomePage } from './pages/WelcomePage';
import { WorkspacePage } from './pages/WorkspacePage';
import { CheckPage } from './pages/CheckPage';
import { ResultPage } from './pages/ResultPage';
import { HistoryPage } from './pages/HistoryPage';
import { BuildLibraryPage } from './pages/BuildLibraryPage';
import { MathAnalysisPage } from './pages/MathAnalysisPage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { AudioFeatureProvider } from './context/AudioFeatureContext';

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname, hash]);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AudioFeatureProvider>
        <AppLayout>
          <Routes>
            <Route path="/" element={<WelcomePage />} />
            <Route
              path="/workspace"
              element={
                <DashboardLayout>
                  <WorkspacePage />
                </DashboardLayout>
              }
            />
            <Route
              path="/check"
              element={
                <DashboardLayout>
                  <CheckPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/result"
              element={
                <DashboardLayout>
                  <ResultPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/history"
              element={
                <DashboardLayout>
                  <HistoryPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/build-library"
              element={
                <DashboardLayout>
                  <BuildLibraryPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/math"
              element={
                <DashboardLayout>
                  <MathAnalysisPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/settings"
              element={
                <DashboardLayout>
                  <SettingsPage />
                </DashboardLayout>
              }
            />
            <Route
              path="/about"
              element={
                <DashboardLayout>
                  <AboutPage />
                </DashboardLayout>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </AudioFeatureProvider>
    </BrowserRouter>
  );
}

export default App;
