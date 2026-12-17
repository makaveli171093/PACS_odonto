import { Lock, LogIn } from 'lucide-react';
import { useState } from 'react';
import { pacsApi, setAuthToken } from '../api/pacsApi';
import type { AuthUser } from '../types/pacs';

interface LoginViewProps {
  onSuccess: (user: AuthUser) => void;
  onGoToPacs: () => void;
}

export function LoginView({ onSuccess, onGoToPacs }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await pacsApi.login(username, password);
      setAuthToken(res.accessToken);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-stage">
      <section className="panel login-card" aria-labelledby="rx-login-title">
        <div className="login-header">
          <Lock size={20} strokeWidth={1.5} className="brand-icon" />
          <div>
            <h2 id="rx-login-title">Estación Técnico RX</h2>
            <p className="muted-caption">
              Inicia sesión para retocar placas, publicar al PACS y generar reportes
            </p>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form className="clinical-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-username">Usuario técnico *</label>
            <input
              id="login-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ej. jared"
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Contraseña *</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-submit" disabled={submitting}>
            <LogIn size={16} strokeWidth={1.5} />
            <span>{submitting ? 'Verificando...' : 'Ingresar a Bandeja RX'}</span>
          </button>
        </form>

        <div className="login-footer">
          <button type="button" className="btn-link" onClick={onGoToPacs}>
            Ir a consulta libre de Estudios PACS (/PACS)
          </button>
        </div>
      </section>
    </div>
  );
}
