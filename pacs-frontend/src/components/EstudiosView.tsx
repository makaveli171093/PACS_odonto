import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pacsApi, resolveApiUrl } from '../api/pacsApi';
import type { StudyRecord } from '../types/pacs';
import {
  computeMatricula,
  formatDicomDateDisplay,
  formatDicomTimeDisplay,
  type SexoCode,
} from '../utils/matricula';

const PAGE_SIZE = 15;

interface EstudiosViewProps {
  doctors: string[];
  initialStudyId?: string | null;
}

export function EstudiosView({ doctors, initialStudyId }: EstudiosViewProps) {
  const [studies, setStudies] = useState<StudyRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [medicoFilter, setMedicoFilter] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [showDateFilters, setShowDateFilters] = useState(false);

  const [activeStudy, setActiveStudy] = useState<StudyRecord | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExpandedFallback, setIsExpandedFallback] = useState(false);
  const viewerPanelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(handle);
  }, [q]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === viewerPanelRef.current);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpandedFallback) {
        setIsExpandedFallback(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isExpandedFallback]);

  const toggleFullscreen = async () => {
    const panel = viewerPanelRef.current;
    if (!panel) return;

    if (document.fullscreenElement === panel) {
      await document.exitFullscreen().catch(() => undefined);
      setIsExpandedFallback(false);
      return;
    }

    if (isExpandedFallback) {
      setIsExpandedFallback(false);
      return;
    }

    if (typeof panel.requestFullscreen === 'function') {
      try {
        await panel.requestFullscreen();
        return;
      } catch {
        // Fallback a modo expandido CSS si el navegador bloquea Fullscreen API
      }
    }
    setIsExpandedFallback(true);
  };

  const viewerIsFull = isFullscreen || isExpandedFallback;

  // Modal para completar matrícula/datos de estudio histórico
  const completeDialogRef = useRef<HTMLDialogElement | null>(null);
  const [editingStudy, setEditingStudy] = useState<StudyRecord | null>(null);
  const [apellidoPaterno, setApellidoPaterno] = useState('');
  const [apellidoMaterno, setApellidoMaterno] = useState('');
  const [nombres, setNombres] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [sexo, setSexo] = useState<SexoCode>('M');
  const [medicoRemitente, setMedicoRemitente] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [savingComplete, setSavingComplete] = useState(false);

  const fetchStudies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await pacsApi.listStudies({
        q: debouncedQ,
        medico: medicoFilter,
        estado: estadoFilter,
        desde,
        hasta,
        page,
        limit: PAGE_SIZE,
      });
      setStudies(res.data);
      setTotal(res.total);

      if (initialStudyId) {
        const found = res.data.find((s) => s.id === initialStudyId);
        if (found) setActiveStudy(found);
      } else if (res.data.length > 0) {
        setActiveStudy((prev) =>
          prev && res.data.some((s) => s.id === prev.id) ? prev : prev ?? res.data[0],
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron consultar los estudios');
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, medicoFilter, estadoFilter, desde, hasta, page, initialStudyId]);

  useEffect(() => {
    void fetchStudies();
  }, [fetchStudies]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasActiveFilters = Boolean(q || medicoFilter || estadoFilter || desde || hasta);

  const clearFilters = () => {
    setQ('');
    setDebouncedQ('');
    setMedicoFilter('');
    setEstadoFilter('');
    setDesde('');
    setHasta('');
    setPage(1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQ(q.trim());
    setPage(1);
  };

  const openCompleteModal = (study: StudyRecord) => {
    setEditingStudy(study);
    setApellidoPaterno(study.patient.apellidoPaterno);
    setApellidoMaterno(study.patient.apellidoMaterno);
    setNombres(study.patient.nombres);
    setFechaNacimiento(study.patient.fechaNacimiento ?? '');
    setSexo(study.patient.sexo ?? 'M');
    setMedicoRemitente(study.medicoRemitente);
    setDescripcion(study.descripcion ?? '');
    completeDialogRef.current?.showModal();
  };

  const computedMatricula = useMemo(
    () =>
      computeMatricula({
        apellidoPaterno,
        apellidoMaterno,
        nombres,
        fechaNacimiento,
        sexo,
      }),
    [apellidoPaterno, apellidoMaterno, nombres, fechaNacimiento, sexo],
  );

  const handleSaveComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudy) return;
    setSavingComplete(true);
    setError(null);
    try {
      const updated = await pacsApi.completeStudy(editingStudy.id, {
        apellidoPaterno,
        apellidoMaterno,
        nombres,
        fechaNacimiento,
        sexo,
        matricula: computedMatricula || undefined,
        medicoRemitente,
        descripcion,
      });
      completeDialogRef.current?.close();
      setEditingStudy(null);
      setActiveStudy(updated);
      await fetchStudies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar el estudio');
    } finally {
      setSavingComplete(false);
    }
  };

  return (
    <div className="estudios-layout">
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className={`estudios-workspace ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}>
        {/* Panel izquierdo: Buscador + Filtros + Lista paginada */}
        {!sidebarCollapsed && (
          <aside className="panel studies-list-panel" aria-label="Búsqueda y lista de estudios">
            <search className="sidebar-filters">
              <form className="sidebar-search-form" onSubmit={handleSearchSubmit}>
                <div className="field">
                  <label htmlFor="estudios-q" className="sr-only">
                    Buscar paciente o matrícula
                  </label>
                  <div className="input-with-icon">
                    <Search size={15} strokeWidth={1.5} />
                    <input
                      id="estudios-q"
                      type="search"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Nombre o matrícula..."
                    />
                    {q && (
                      <button
                        type="button"
                        className="input-clear-btn"
                        onClick={() => {
                          setQ('');
                          setDebouncedQ('');
                          setPage(1);
                        }}
                        aria-label="Limpiar búsqueda"
                      >
                        <X size={14} strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="field-row-2">
                  <div className="field">
                    <label htmlFor="estudios-medico">Médico</label>
                    <select
                      id="estudios-medico"
                      value={medicoFilter}
                      onChange={(e) => {
                        setMedicoFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">Todos</option>
                      {doctors.map((doc) => (
                        <option key={doc} value={doc}>
                          {doc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="estudios-estado">Estado</label>
                    <select
                      id="estudios-estado"
                      value={estadoFilter}
                      onChange={(e) => {
                        setEstadoFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">Todos</option>
                      <option value="ASIGNADO">Completo</option>
                      <option value="HISTORICO">Histórico</option>
                    </select>
                  </div>
                </div>

                <div className="sidebar-filter-actions">
                  <button
                    type="button"
                    className={`btn btn-ghost btn-sm ${showDateFilters || desde || hasta ? 'is-active' : ''}`}
                    onClick={() => setShowDateFilters((v) => !v)}
                  >
                    <Calendar size={14} strokeWidth={1.5} />
                    <span>{showDateFilters ? 'Ocultar fechas' : 'Filtrar fechas'}</span>
                  </button>

                  {hasActiveFilters && (
                    <button type="button" className="btn-link" onClick={clearFilters}>
                      Limpiar filtros
                    </button>
                  )}

                  <span className="muted-caption meta-mono results-count">
                    {total} estudio{total === 1 ? '' : 's'}
                  </span>
                </div>

                {showDateFilters && (
                  <div className="field-row-2">
                    <div className="field">
                      <label htmlFor="estudios-desde">Desde</label>
                      <input
                        id="estudios-desde"
                        type="date"
                        value={desde}
                        onChange={(e) => {
                          setDesde(e.target.value);
                          setPage(1);
                        }}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="estudios-hasta">Hasta</label>
                      <input
                        id="estudios-hasta"
                        type="date"
                        value={hasta}
                        onChange={(e) => {
                          setHasta(e.target.value);
                          setPage(1);
                        }}
                      />
                    </div>
                  </div>
                )}
              </form>
            </search>

            <div className="studies-list-scroll">
              {loading && <div className="empty-state">Buscando estudios...</div>}
              {!loading && studies.length === 0 && (
                <div className="empty-state">No se encontraron estudios con los filtros actuales.</div>
              )}

              {!loading && studies.length > 0 && (
                <ul className="studies-list">
                  {studies.map((study) => {
                    const isSelected = activeStudy?.id === study.id;
                    return (
                      <li key={study.id}>
                        <button
                          type="button"
                          className={`study-row ${isSelected ? 'is-active' : ''}`}
                          onClick={() => setActiveStudy(study)}
                        >
                          <img
                            src={resolveApiUrl(study.previewUrl)}
                            alt={study.patient.nombreCompleto}
                            loading="lazy"
                            className="study-thumb"
                          />
                          <div className="study-row-body">
                            <div className="study-row-title">
                              <span className="study-patient-name">{study.patient.nombreCompleto}</span>
                              <span
                                className={`status-tag ${
                                  study.estado === 'HISTORICO' ? 'is-muted' : 'is-accent'
                                }`}
                              >
                                {study.estado === 'HISTORICO' ? 'Histórico' : 'Completo'}
                              </span>
                            </div>
                            <div className="study-row-meta meta-mono">
                              <span>{study.patient.matricula}</span>
                              <span>·</span>
                              <span>{formatDicomDateDisplay(study.studyDate)}</span>
                            </div>
                            <div className="study-row-sub">
                              <span>{study.medicoRemitente}</span>
                              <span className="meta-mono">{study.instanceCount} placa(s)</span>
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="pagination-bar">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Página anterior"
              >
                <ChevronLeft size={15} strokeWidth={1.5} />
                <span>Anterior</span>
              </button>

              <span className="meta-mono pagination-info">
                Pág {page} / {totalPages}
              </span>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Página siguiente"
              >
                <span>Siguiente</span>
                <ChevronRight size={15} strokeWidth={1.5} />
              </button>
            </div>
          </aside>
        )}

        {/* Área principal: Propiedades del estudio + Visor Stone Web Viewer */}
        <section
          ref={viewerPanelRef}
          className={`panel viewer-panel ${isExpandedFallback ? 'is-expanded' : ''}`}
          aria-label="Visor DICOM Stone Web Viewer"
        >
          {activeStudy ? (
            <>
              <div className="viewer-header">
                <div className="viewer-patient-summary">
                  <User size={18} strokeWidth={1.5} />
                  <div>
                    <h2>{activeStudy.patient.nombreCompleto}</h2>
                    <div className="study-props-strip meta-mono">
                      <span>Matrícula: {activeStudy.patient.matricula}</span>
                      <span>·</span>
                      <span>Médico: {activeStudy.medicoRemitente}</span>
                      <span>·</span>
                      <span>
                        Fecha: {formatDicomDateDisplay(activeStudy.studyDate)}{' '}
                        {formatDicomTimeDisplay(activeStudy.studyTime)}
                      </span>
                      <span>·</span>
                      <span>{activeStudy.instanceCount} placa(s)</span>
                      {activeStudy.tecnicoNombre && (
                        <>
                          <span>·</span>
                          <span>Técnico: {activeStudy.tecnicoNombre}</span>
                        </>
                      )}
                      {activeStudy.descripcion && (
                        <>
                          <span>·</span>
                          <span className="study-desc-chip" title={activeStudy.descripcion}>
                            {activeStudy.descripcion}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="viewer-actions">
                  {!viewerIsFull && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setSidebarCollapsed((c) => !c)}
                      title={
                        sidebarCollapsed
                          ? 'Mostrar búsqueda y lista de estudios'
                          : 'Ocultar lista para ampliar visor'
                      }
                    >
                      {sidebarCollapsed ? (
                        <PanelLeftOpen size={15} strokeWidth={1.5} />
                      ) : (
                        <PanelLeftClose size={15} strokeWidth={1.5} />
                      )}
                      <span>{sidebarCollapsed ? 'Mostrar lista' : 'Ocultar lista'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className={`btn btn-sm ${viewerIsFull ? 'btn-accent' : 'btn-ghost'}`}
                    onClick={() => void toggleFullscreen()}
                    title={viewerIsFull ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'}
                  >
                    {viewerIsFull ? (
                      <Minimize2 size={15} strokeWidth={1.5} />
                    ) : (
                      <Maximize2 size={15} strokeWidth={1.5} />
                    )}
                    <span>{viewerIsFull ? 'Salir pantalla completa' : 'Pantalla completa'}</span>
                  </button>

                  {activeStudy.estado === 'HISTORICO' && (
                    <button
                      type="button"
                      className="btn btn-accent btn-sm"
                      onClick={() => openCompleteModal(activeStudy)}
                    >
                      <Edit3 size={15} strokeWidth={1.5} />
                      <span>Completar matrícula</span>
                    </button>
                  )}
                  {activeStudy.estado === 'ASIGNADO' && (
                    <span className="verified-pill">
                      <CheckCircle2 size={15} strokeWidth={1.5} />
                      <span>Datos completos</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="stone-frame-wrap">
                <iframe
                  key={activeStudy.studyInstanceUid}
                  title={`Visor Stone Web Viewer - ${activeStudy.patient.nombreCompleto}`}
                  src={resolveApiUrl(activeStudy.viewerUrl)}
                  className="stone-iframe"
                  allowFullScreen
                />
              </div>
            </>
          ) : (
            <div className="empty-state viewer-empty">
              <Eye size={24} strokeWidth={1.5} />
              <p>Selecciona un estudio de la izquierda para verlo en Stone Web Viewer aquí.</p>
              {sidebarCollapsed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSidebarCollapsed(false)}
                >
                  Mostrar lista de estudios
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <dialog ref={completeDialogRef} aria-labelledby="complete-title" className="modal-wide">
        <h2 id="complete-title">Completar datos clínicos y matrícula</h2>
        <form className="clinical-form" onSubmit={handleSaveComplete}>
          <div className="field-row-2">
            <div className="field">
              <label htmlFor="cmp-paterno">Apellido paterno *</label>
              <input
                id="cmp-paterno"
                type="text"
                required
                value={apellidoPaterno}
                onChange={(e) => setApellidoPaterno(e.target.value)}
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="cmp-materno">Apellido materno</label>
              <input
                id="cmp-materno"
                type="text"
                value={apellidoMaterno}
                onChange={(e) => setApellidoMaterno(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="cmp-nombres">Nombres *</label>
            <input
              id="cmp-nombres"
              type="text"
              required
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
            />
          </div>

          <div className="field-row-2">
            <div className="field">
              <label htmlFor="cmp-nac">Fecha de nacimiento *</label>
              <input
                id="cmp-nac"
                type="date"
                required
                value={fechaNacimiento}
                onChange={(e) => setFechaNacimiento(e.target.value)}
              />
            </div>
            <fieldset className="sexo-fieldset">
              <legend>Sexo *</legend>
              <div className="radio-group">
                {(['M', 'F', 'O'] as const).map((opt) => (
                  <label key={opt} className="radio-option">
                    <input
                      type="radio"
                      name="cmp-sexo"
                      value={opt}
                      checked={sexo === opt}
                      onChange={() => setSexo(opt)}
                    />
                    <span>{opt === 'M' ? 'Masc' : opt === 'F' ? 'Fem' : 'Otro'}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="field">
            <label htmlFor="cmp-medico">Médico remitente *</label>
            <input
              id="cmp-medico"
              type="text"
              required
              value={medicoRemitente}
              onChange={(e) => setMedicoRemitente(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="cmp-desc">Descripción</label>
            <input
              id="cmp-desc"
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </div>

          <div className="matricula-preview-row">
            <span className="muted-caption">Matrícula resultante:</span>
            <strong className="matricula-badge meta-mono">{computedMatricula || '—'}</strong>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => completeDialogRef.current?.close()}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingComplete}>
              {savingComplete ? 'Actualizando Orthanc...' : 'Guardar y actualizar PACS'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
