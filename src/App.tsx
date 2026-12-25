import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { AuthUser } from './lib/api';
import { auth, loadFirebaseProfile } from './lib/firebase';
import { resolveRoutePath, type RoutePath } from './lib/validation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandHeader } from './components/BrandHeader';
import { AuthFooter } from './components/AuthFooter';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { TermsOfServicePage } from './pages/TermsOfServicePage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { DashboardShell } from './pages/DashboardShell';

const PAGE_TITLES: Record<RoutePath, string> = {
  '/auth/login': 'Login — rulf.pro',
  '/auth/register': 'Create Account — rulf.pro',
  '/auth/forgot-password': 'Forgot Password — rulf.pro',
  '/auth/tos': 'Terms of Service — rulf.pro',
  '/auth/terms': 'Privacy Policy — rulf.pro',
  '/dashboard': 'Dashboard — rulf.pro',
  '/account': 'Account Management — rulf.pro',
};

export default function App() {
  const [route, setRoute] = useState<RoutePath>(() =>
    resolveRoutePath(window.location.pathname)
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const navigate = useCallback((nextPath: RoutePath) => {
    setRoute(nextPath);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (route === '/dashboard' || route === '/account') return;
    document.title = PAGE_TITLES[route];
  }, [route]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRoutePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      if (fbUser) {
        try {
          const profile = await loadFirebaseProfile(fbUser.uid);
          if (!active) return;
          if (profile) {
            setUser({
              id: profile.uid,
              username: profile.username,
              email: profile.email,
              createdAt: profile.createdAt,
              authSource: 'firebase',
              session: { rememberMe: true, expiresAt: '' },
            });
            setCheckingSession(false);
            const current = resolveRoutePath(window.location.pathname);
            if (current === '/auth/login' || current === '/auth/register') {
              navigate('/dashboard');
            }
            return;
          }
        } catch {
          // Profile documents may still be finishing atomic creation during sign-up
          setCheckingSession(false);
          return;
        }
      }

      setUser(null);
      setCheckingSession(false);

      const current = resolveRoutePath(window.location.pathname);
      if (current === '/account' || current === '/dashboard') {
        navigate('/auth/login');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [navigate]);

  const handleAuthenticated = useCallback(
    (authedUser: AuthUser) => {
      setUser(authedUser);
      navigate('/dashboard');
    },
    [navigate]
  );

  const handleSignedOut = useCallback(() => {
    setUser(null);
    navigate('/auth/login');
  }, [navigate]);

  const isProtectedRoute = route === '/dashboard' || route === '/account';

  if (isProtectedRoute && user) {
    return (
      <ErrorBoundary>
        <DashboardShell
          user={user}
          onUserUpdated={setUser}
          onSignedOut={handleSignedOut}
          onNavigateLegal={navigate}
        />
      </ErrorBoundary>
    );
  }

  const isLegalPage = route === '/auth/tos' || route === '/auth/terms';
  const showFooter = !isLegalPage;

  let content: React.ReactNode;
  if (checkingSession && isProtectedRoute) {
    content = (
      <main className="mx-auto flex w-full max-w-[390px] flex-1 flex-col items-center justify-center px-5">
        <p className="text-sm text-zinc-400">Checking session...</p>
      </main>
    );
  } else if (route === '/auth/register') {
    content = (
      <RegisterPage
        onNavigate={navigate}
        onAuthenticated={handleAuthenticated}
      />
    );
  } else if (route === '/auth/forgot-password') {
    content = <ForgotPasswordPage onNavigate={navigate} />;
  } else if (route === '/auth/tos') {
    content = <TermsOfServicePage onNavigate={navigate} />;
  } else if (route === '/auth/terms') {
    content = <PrivacyPolicyPage onNavigate={navigate} />;
  } else {
    content = (
      <LoginPage
        onNavigate={navigate}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <ErrorBoundary>
      <div className="relative min-h-screen w-full bg-[#08080a] text-zinc-100">
        <div className="relative z-10 flex min-h-screen flex-col">
          <BrandHeader
            onNavigate={navigate}
            targetPath={user ? '/dashboard' : '/auth/login'}
            compact={isLegalPage}
          />
          {content}
          {showFooter && <AuthFooter onNavigate={navigate} />}
        </div>
      </div>
    </ErrorBoundary>
  );
}
