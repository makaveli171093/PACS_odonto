import { KeyRound, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { pacsApi } from '../api/pacsApi';
import type { TechnicianRecord } from '../types/pacs';

export function TecnicosView() {
  const [list, setList] = useState<TechnicianRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'TECNICO' | 'ADMIN'>('TECNICO');
  const [creating, setCreating] = useState(false);

  const resetDialogRef = useRef<HTMLDialogElement | null>(null);
  const [targetTech, setTargetTech] = useState<TechnicianRecord | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await pacsApi.listTechnicians();
      setList(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo listar técnicos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setStatusMsg(null);
    try {
      const created = await pacsApi.createTechnician({
        username,
        nombreCompleto,
        password,
        role,
      });
      setStatusMsg(`Técnico "${created.username}" creado.`);
      setUsername('');
      setNombreCompleto('');
      setPassword('');
      setRole('TECNICO');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el técnico');
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (tech: TechnicianRecord) => {
    setError(null);
    try {
      await pacsApi.updateTechnician(tech.id, { activo: !tech.activo });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el estado');
    }
  };

  const openResetDialog = (tech: TechnicianRecord) => {
    setTargetTech(tech);
    setNewPassword('');
    resetDialogRef.current?.showModal();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTech) return;
    setError(null);
    try {
      await pacsApi.updateTechnician(targetTech.id, { password: newPassword });
      setStatusMsg(`Contraseña actualizada para "${targetTech.username}".`);
      resetDialogRef.current?.close();
      setTargetTech(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña');
    }
  };

  return (
    <div className="tecnicos-grid">
      <section className="panel">
        <div className="panel-header">
          <h2>Registrar técnico RX</h2>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="alert alert-success" role="status">
            {statusMsg}
          </div>
        )}

        <form className="clinical-form" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="tech-username">Usuario *</label>
            <input
              id="tech-username"
              type="text"
              required
              minLength={3}
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ej. jared.rx"
            />
          </div>

          <div className="field">
            <label htmlFor="tech-nombre">Nombre completo *</label>
            <input
              id="tech-nombre"
              type="text"
              required
              value={nombreCompleto}
              onChange={(e) => setNombreCompleto(e.target.value)}
              placeholder="Ej. Jared Linares"
            />
          </div>

          <div className="field">
            <label htmlFor="tech-pass">Contraseña inicial *</label>
            <input
              id="tech-pass"
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <fieldset className="sexo-fieldset">
            <legend>Rol</legend>
            <div className="radio-group">
              {(['TECNICO', 'ADMIN'] as const).map((r) => (
                <label key={r} className="radio-option">
                  <input
                    type="radio"
                    name="tech-role"
                    value={r}
                    checked={role === r}
                    onChange={() => setRole(r)}
                  />
                  <span>{r === 'ADMIN' ? 'Administrador' : 'Técnico RX'}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button type="submit" className="btn btn-primary btn-submit" disabled={creating}>
            <UserPlus size={16} strokeWidth={1.5} />
            <span>{creating ? 'Guardando...' : 'Crear usuario'}</span>
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>Técnicos registrados ({list.length})</h2>
        </div>

        {loading ? (
          <div className="empty-state">Cargando usuarios...</div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Nombre completo</th>
                  <th>Rol</th>
                  <th className="num-col">Estudios</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {list.map((tech) => (
                  <tr key={tech.id}>
                    <td className="meta-mono">{tech.username}</td>
                    <td>{tech.nombreCompleto}</td>
                    <td>{tech.role}</td>
                    <td className="num-col meta-mono">{tech._count?.studies ?? 0}</td>
                    <td>
                      <span className={`status-tag ${tech.activo ? 'is-accent' : 'is-muted'}`}>
                        {tech.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openResetDialog(tech)}
                        >
                          <KeyRound size={13} strokeWidth={1.5} />
                          <span>Clave</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void toggleActive(tech)}
                        >
                          {tech.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <dialog ref={resetDialogRef} aria-labelledby="reset-pass-title">
        <h2 id="reset-pass-title">Cambiar contraseña ({targetTech?.username})</h2>
        <form className="clinical-form" onSubmit={handleResetPassword}>
          <div className="field">
            <label htmlFor="new-tech-pass">Nueva contraseña *</label>
            <input
              id="new-tech-pass"
              type="password"
              required
              minLength={4}
              autoFocus
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => resetDialogRef.current?.close()}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary">
              Actualizar contraseña
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
