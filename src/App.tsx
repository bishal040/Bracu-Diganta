import { useState, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { SmoothScroll } from './components/SmoothScroll';
import { Navbar } from './components/Navbar';
import { SeoHead } from './components/SeoHead';
import { HomePage } from './components/pages/HomePage';
import { CansatPage } from './components/pages/CansatPage';
import { Footer } from './components/sections/Footer';
import { LoadingPage, NotFoundPage, TeamPage, MissionsPage, ProjectDetailPage, ComingSoonPage, NewsCansat2026Page, CareersPage, NewsTeknofest2026Page, TimelinePage, BlogPage, BlogDetailPage } from './components/pages';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider } from './context/AuthContext';
import { FreeTimePage } from './features/svr/FreeTimePage';
import { MemberRegisterPage } from './components/pages/MemberRegisterPage';

function AppLayout() {
  const location = useLocation();
  const isPortalRoute = location.pathname.startsWith('/portal');

  return (
    <div className={`min-h-screen font-aeonik ${isPortalRoute ? 'bg-slate-50' : 'bg-[#eef2f5]'}`}>
      {!isPortalRoute && <Navbar />}
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/news/cansat-2026" element={<NewsCansat2026Page />} />
          <Route path="/news/teknofest-2026" element={<NewsTeknofest2026Page />} />
          <Route path="/project/cansat-2024" element={<CansatPage />} />
          <Route path="/coming-soon" element={<ComingSoonPage />} />
          <Route path="/project/:slug" element={<ProjectDetailPage />} />
          <Route path="/missions" element={<MissionsPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/blog/:slug" element={<BlogDetailPage />} />
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/member-register" element={<MemberRegisterPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/portal" element={<FreeTimePage />} />
          <Route path="/free-time" element={<Navigate to="/portal" replace />} />
          <Route path="/admin/login" element={<Navigate to="/portal" replace />} />
          <Route path="/admin/dashboard" element={<Navigate to="/portal?tab=applications" replace />} />
          <Route path="/admin/blogs" element={<Navigate to="/portal?tab=blogs" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      {!isPortalRoute && <Footer />}
    </div>
  );
}

function App() {
  const [isLoading, setIsLoading] = useState(true);

  const handleLoadingComplete = useCallback(() => {
    setIsLoading(false);
  }, []);

  return (
    <AuthProvider>
      <ToastProvider>
        <Router>
          <SeoHead />
          {isLoading && <LoadingPage onComplete={handleLoadingComplete} />}

          <div className={`transition-opacity duration-500 ${isLoading ? 'opacity-0' : 'opacity-100'}`}>
            <SmoothScroll>
              <AppLayout />
            </SmoothScroll>
          </div>
        </Router>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
