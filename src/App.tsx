import React, { Suspense, lazy, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer, type LegalDocType } from './components/Footer';
import { LegalModal } from './components/LegalModal';
import { Navbar, type AppRoute } from './components/Navbar';
import { TaskDetailModal } from './components/TaskDetailModal';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { HomePage } from './pages/HomePage';

const BrowseTasksPage = lazy(() =>
  import('./pages/BrowseTasksPage').then((m) => ({ default: m.BrowseTasksPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const AboutContactPage = lazy(() =>
  import('./pages/AboutContactPage').then((m) => ({ default: m.AboutContactPage }))
);
const WorkerDashboard = lazy(() =>
  import('./dashboards/worker/WorkerDashboard').then((m) => ({ default: m.WorkerDashboard }))
);
const ClientDashboard = lazy(() =>
  import('./dashboards/client/ClientDashboard').then((m) => ({ default: m.ClientDashboard }))
);
const OwnerDashboard = lazy(() =>
  import('./dashboards/owner/OwnerDashboard').then((m) => ({ default: m.OwnerDashboard }))
);

function AppRouter() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [route, setRoute] = useState<AppRoute>('home');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'owner'>('login');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const navigate = (nextRoute: AppRoute, mode?: 'login' | 'register' | 'owner') => {
    if (nextRoute === 'auth' && mode) {
      setAuthMode(mode);
    }
    if (nextRoute === 'dashboard' && !user) {
      setAuthMode('login');
      setRoute('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (category: string) => {
    setSelectedCategory(category);
    setRoute('tasks');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Dedicated full-screen dashboard shell when logged in and viewing dashboard
  if (route === 'dashboard' && user) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
            {t.common.loadingWorkspace}
          </div>
        }
      >
        {user.role === 'worker' && (
          <WorkerDashboard
            onGoHome={() => navigate('home')}
            onSelectTask={(id) => setActiveTaskId(id)}
            refreshSignal={refreshSignal}
          />
        )}
        {user.role === 'client' && <ClientDashboard onGoHome={() => navigate('home')} />}
        {(user.role === 'owner' || user.role === 'admin') && (
          <OwnerDashboard onGoHome={() => navigate('home')} />
        )}

        <TaskDetailModal
          taskId={activeTaskId}
          onClose={() => setActiveTaskId(null)}
          onRequireAuth={() => {
            setActiveTaskId(null);
            navigate('auth', 'login');
          }}
          onApplied={() => setRefreshSignal((s) => s + 1)}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar activeRoute={route} onNavigate={navigate} />

      <main className="flex-1">
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-6 py-16 text-sm text-slate-500">
              {t.common.loadingPage}
            </div>
          }
        >
          {route === 'home' && (
            <HomePage
              onNavigate={navigate}
              onSelectCategory={handleSelectCategory}
              onSelectTask={(id) => setActiveTaskId(id)}
            />
          )}
          {route === 'tasks' && (
            <BrowseTasksPage
              initialCategory={selectedCategory}
              onSelectTask={(id) => setActiveTaskId(id)}
            />
          )}
          {route === 'how-it-works' && <AboutContactPage mode="how" />}
          {route === 'leaderboard' && <LeaderboardPage />}
          {route === 'about' && <AboutContactPage mode="about" />}
          {route === 'auth' && (
            <AuthPage
              initialMode={authMode}
              onAuthenticated={() => {
                setRoute('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </Suspense>
      </main>

      <Footer onNavigate={navigate} onOpenLegal={setLegalDoc} />

      <TaskDetailModal
        taskId={activeTaskId}
        onClose={() => setActiveTaskId(null)}
        onRequireAuth={() => {
          setActiveTaskId(null);
          navigate('auth', 'login');
        }}
        onApplied={() => setRefreshSignal((s) => s + 1)}
      />

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <AppRouter />
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
