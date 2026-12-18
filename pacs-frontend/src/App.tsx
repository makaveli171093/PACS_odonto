import { BarChart3, FolderOpen, Inbox, LogOut, ScanLine, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getAuthToken, pacsApi, setAuthToken } from './api/pacsApi';
import { BandejaView } from './components/BandejaView';
import { EstudiosView } from './components/EstudiosView';
import { LoginView } from './components/LoginView';
import { ReportesView } from './components/ReportesView';
import { TecnicosView } from './components/TecnicosView';
import type { AuthUser, HealthStatus, StudyRecord } from './types/pacs';

type AppRoute = '/RX' | '/PACS';
type RxTab = 'bandeja' | 'reportes' | 'tecnicos';

function resolveRouteFromPathname(pathname: string): AppRoute {
  const normalized = pathname.toLowerCase();
  if (normalized.startsWith('/rx')) return '/RX';
  return '/PACS';
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveRouteFromPathname(window.location.pathname),
  );
  const [rxTab, setRxTab] = useState<RxTab>('bandeja');
  const [pendingCount, setPendingCount] = useState(0);
  const [doctors, setDoctors] = useState<string[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [focusStudyId, setFocusStudyId] = useState<string | null>(null);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getAuthToken()));

  const navigateTo = useCallback((nextRoute: AppRoute) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    // Normalizamos `/` hacia `/PACS` o `/rx` hacia `/RX`
    const resolved = resolveRouteFromPathname(window.location.pathname);
    if (window.location.pathname !== resolved) {
      window.history.replaceState({}, '', resolved);
    }

    const onPopState = () => {
      setRoute(resolveRouteFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    void pacsApi
      .me()
      .then((user) => setAuthUser(user))
      .catch(() => {
        setAuthToken(null);
        setAuthUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const loadMeta = useCallback(async () => {
    const [h, docs] = await Promise.all([
      pacsApi.getHealth().catch(() => null),
      pacsApi.listDoctors().catch(() => []),
    ]);
    setHealth(h);
    setDoctors(docs);
  }, []);

  useEffect(() => {
    void loadMeta();
    const timer = setInterval(() => void loadMeta(), 30000);
    return () => clearInterval(timer);
  }, [loadMeta]);

  const handlePublished = (study: StudyRecord) => {
    setFocusStudyId(study.id);
    void loadMeta();
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAuthUser(null);
    setRxTab('bandeja');
  };

  return (
    <div className={`app-shell ${route === '/PACS' ? 'app-shell-locked' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <ScanLine size={20} strokeWidth={1.5} className="brand-icon" />
          <div>
            <h1>{route === '/RX' ? 'Estación Técnico RX' : 'RX Dental PACS'}</h1>
          </div>
        </div>

        {route === '/RX' && authUser ? (
          <nav className="main-nav" aria-label="Navegación técnico RX">
            <button
              type="button"
              className={`nav-tab ${rxTab === 'bandeja' ? 'is-active' : ''}`}
              onClick={() => setRxTab('bandeja')}
            >
              <Inbox size={16} strokeWidth={1.5} />
              <span>Bandeja RX</span>
              {pendingCount > 0 && <span className="nav-count meta-mono">{pendingCount}</span>}
            </button>

            <button
              type="button"
              className={`nav-tab ${rxTab === 'reportes' ? 'is-active' : ''}`}
              onClick={() => setRxTab('reportes')}
            >
              <BarChart3 size={16} strokeWidth={1.5} />
              <span>Reportes</span>
            </button>

            {authUser.role === 'ADMIN' && (
              <button
                type="button"
                className={`nav-tab ${rxTab === 'tecnicos' ? 'is-active' : ''}`}
                onClick={() => setRxTab('tecnicos')}
              >
                <Users size={16} strokeWidth={1.5} />
                <span>Técnicos</span>
              </button>
            )}

            <button
              type="button"
              className="nav-tab"
              onClick={() => navigateTo('/PACS')}
              title="Ir al visor público de Estudios PACS"
            >
              <FolderOpen size={16} strokeWidth={1.5} />
              <span>Ver /PACS</span>
            </button>
          </nav>
        ) : (
          <nav className="main-nav" aria-label="Consulta clínica libre">
            <button
              type="button"
              className={`nav-tab ${route === '/PACS' ? 'is-active' : ''}`}
              onClick={() => navigateTo('/PACS')}
            >
              <FolderOpen size={16} strokeWidth={1.5} />
              <span>Estudios PACS</span>
            </button>
            <button
              type="button"
              className={`nav-tab ${route === '/RX' ? 'is-active' : ''}`}
              onClick={() => navigateTo('/RX')}
            >
              <Inbox size={16} strokeWidth={1.5} />
              <span>Acceso Técnico (/RX)</span>
            </button>
          </nav>
        )}

        <div className="topbar-right">
          <div className="system-status" aria-live="polite">
            <span
              className={`status-dot ${health?.status === 'ok' ? 'is-online' : 'is-degraded'}`}
            />
            <span className="meta-mono">
              {health
                ? health.status === 'ok'
                  ? `Orthanc ${health.orthanc.version ?? ''} · BD OK`
                  : `BD: ${health.database} · Orthanc: ${health.orthanc.status}`
                : 'Verificando conexión...'}
            </span>
          </div>

          {route === '/RX' && authUser && (
            <div className="user-pill">
              <span className="user-name">{authUser.nombreCompleto}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleLogout}
                title="Cerrar sesión"
              >
                <LogOut size={14} strokeWidth={1.5} />
                <span>Salir</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="main-content">
        {route === '/PACS' ? (
          <EstudiosView doctors={doctors} initialStudyId={focusStudyId} />
        ) : authChecking ? (
          <div className="panel empty-state">Verificando sesión de técnico...</div>
        ) : !authUser ? (
          <LoginView
            onSuccess={(user) => {
              setAuthUser(user);
              setRxTab('bandeja');
            }}
            onGoToPacs={() => navigateTo('/PACS')}
          />
        ) : rxTab === 'bandeja' ? (
          <BandejaView
            doctors={doctors}
            onPublished={handlePublished}
            onCountChange={setPendingCount}
          />
        ) : rxTab === 'reportes' ? (
          <ReportesView doctors={doctors} />
        ) : (
          <TecnicosView />
        )}
      </main>
    </div>
  );
}

export default App;
