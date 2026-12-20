import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const App = lazy(() => import('./App.tsx'));
const LandingPage = lazy(() => import('./pages/LandingPage.tsx'));
const LegalPage = lazy(() => import('./pages/LegalPage.tsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.tsx'));

function resolvePage() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path.startsWith('/admin/')) return <AdminPage />;
  if (path === '/app' || path.startsWith('/app/') || path === '/onboarding') return <App />;
  if (path === '/privacy') return <LegalPage kind="privacy" />;
  if (path === '/terms') return <LegalPage kind="terms" />;
  return <LandingPage />;
}

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>{resolvePage()}</Suspense>,
);
