import { Check, CheckSquare, RefreshCw, Send, Square, Trash2, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pacsApi, resolveAuthedUrl } from '../api/pacsApi';
import type { PatientRecord, PlateEditDraft, StagingItem, StudyRecord } from '../types/pacs';
import { computeMatricula, type SexoCode } from '../utils/matricula';
import { ImageEditorCanvas } from './ImageEditorCanvas';

interface BandejaViewProps {
  doctors: string[];
  onPublished: (study: StudyRecord) => void;
  onCountChange: (count: number) => void;
}

export function BandejaView({ doctors, onPublished, onCountChange }: BandejaViewProps) {
  const [items, setItems] = useState<StagingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, PlateEditDraft>>({});

  // Formulario del paciente/visita
  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(undefined);
  const [apellidoPaterno, setApellidoPaterno] = useState('');
  const [apellidoMaterno, setApellidoMaterno] = useState('');
  const [nombres, setNombres] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [sexo, setSexo] = useState<SexoCode>('M');
  const [manualMatricula, setManualMatricula] = useState(false);
  const [matriculaOverride, setMatriculaOverride] = useState('');
  const [medicoRemitente, setMedicoRemitente] = useState('');
  const [descripcionGeneral, setDescripcionGeneral] = useState('');

  // Autocompletado de pacientes existentes en PostgreSQL
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PatientRecord[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [pendingDiscardId, setPendingDiscardId] = useState<string | null>(null);
  const discardDialogRef = useRef<HTMLDialogElement | null>(null);

  const loadBandeja = useCallback(async () => {
    try {
      setError(null);
      const data = await pacsApi.listBandeja();
      setItems(data);
      onCountChange(data.length);

      if (data.length > 0) {
        setActiveId((prev) => (prev && data.some((d) => d.id === prev) ? prev : data[0].id));
      } else {
        setActiveId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la bandeja');
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadBandeja();
    const timer = setInterval(() => void loadBandeja(), 15000);
    return () => clearInterval(timer);
  }, [loadBandeja]);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId],
  );

  // Cuando cambia la placa activa y aún no se eligió un paciente distinto manualmente, pre-llenamos desde New IDA
  const prefillFromItem = useCallback((item: StagingItem) => {
    setSelectedPatientId(undefined);
    if (item.suggestedNameParts) {
      setApellidoPaterno(item.suggestedNameParts.apellidoPaterno);
      setApellidoMaterno(item.suggestedNameParts.apellidoMaterno);
      setNombres(item.suggestedNameParts.nombres);
    }
    if (item.extractedTooth) {
      setDescripcionGeneral(item.extractedTooth);
    }
    if (item.matchingPatients.length === 1 && !item.matchingPatients[0].isHistoricalTemp) {
      const p = item.matchingPatients[0];
      setSelectedPatientId(p.id);
      setApellidoPaterno(p.apellidoPaterno);
      setApellidoMaterno(p.apellidoMaterno);
      setNombres(p.nombres);
      setFechaNacimiento(p.fechaNacimiento ?? '');
      setSexo(p.sexo ?? 'M');
    }
  }, []);

  useEffect(() => {
    if (activeItem) {
      setSelectedIds((prev) => (prev.size === 0 ? new Set([activeItem.id]) : prev));
      if (!apellidoPaterno && !nombres) {
        prefillFromItem(activeItem);
      }
    }
  }, [activeItem, apellidoPaterno, nombres, prefillFromItem]);

  useEffect(() => {
    const q = patientQuery.trim();
    if (q.length < 2) {
      setPatientResults([]);
      return;
    }
    const handle = setTimeout(() => {
      void pacsApi
        .searchPatients(q)
        .then(setPatientResults)
        .catch(() => setPatientResults([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [patientQuery]);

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

  const effectiveMatricula = manualMatricula ? matriculaOverride.toUpperCase() : computedMatricula;

  const handleImageChange = useCallback((stagingId: string, editedBase64: string | undefined) => {
    setDrafts((prev) => ({
      ...prev,
      [stagingId]: {
        ...prev[stagingId],
        editedImageBase64: editedBase64,
        isEdited: Boolean(editedBase64),
      },
    }));
  }, []);

  const applyPatient = (p: PatientRecord) => {
    setSelectedPatientId(p.id);
    setApellidoPaterno(p.apellidoPaterno);
    setApellidoMaterno(p.apellidoMaterno);
    setNombres(p.nombres);
    if (p.fechaNacimiento) setFechaNacimiento(p.fechaNacimiento);
    if (p.sexo) setSexo(p.sexo);
    if (p.matricula && !p.isHistoricalTemp) {
      setManualMatricula(false);
      setMatriculaOverride(p.matricula);
    }
    setPatientQuery('');
    setPatientResults([]);
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectSamePatientPlates = (item: StagingItem) => {
    if (!item.extractedName) {
      setSelectedIds(new Set([item.id]));
      return;
    }
    const matching = items
      .filter((other) => other.extractedName === item.extractedName)
      .map((other) => other.id);
    setSelectedIds(new Set(matching));
  };

  const openDiscardDialog = (id: string) => {
    setPendingDiscardId(id);
    discardDialogRef.current?.showModal();
  };

  const confirmDiscard = async () => {
    if (!pendingDiscardId) return;
    try {
      await pacsApi.discardBandejaItem(pendingDiscardId);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(pendingDiscardId);
        return next;
      });
      setPendingDiscardId(null);
      discardDialogRef.current?.close();
      await loadBandeja();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descartar la placa');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : activeItem ? [activeItem.id] : [];
    if (targetIds.length === 0) {
      setError('Selecciona al menos una placa para enviar al PACS.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const study = await pacsApi.publishBandeja({
        items: targetIds.map((id) => ({
          stagingId: id,
          editedImageBase64: drafts[id]?.editedImageBase64,
          descripcion: drafts[id]?.descripcion,
        })),
        patientId: selectedPatientId,
        apellidoPaterno,
        apellidoMaterno,
        nombres,
        fechaNacimiento,
        sexo,
        matricula: effectiveMatricula || undefined,
        medicoRemitente,
        descripcionGeneral: descripcionGeneral || undefined,
      });

      setStatusMessage(
        `Estudio enviado a Orthanc (${study.instanceCount} placa(s)) para ${study.patient.nombreCompleto}.`,
      );
      setSelectedIds(new Set());
      setSelectedPatientId(undefined);
      setApellidoPaterno('');
      setApellidoMaterno('');
      setNombres('');
      setFechaNacimiento('');
      setManualMatricula(false);
      setMatriculaOverride('');
      setDescripcionGeneral('');

      await loadBandeja();
      onPublished(study);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar estudio a Orthanc');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCount = selectedIds.size > 0 ? selectedIds.size : activeItem ? 1 : 0;

  return (
    <div className="bandeja-grid">
      {/* Columna izquierda: placas capturadas desde New IDA */}
      <aside className="panel tray-column" aria-label="Placas pendientes desde New IDA">
        <div className="panel-header">
          <div>
            <h2>Bandeja New IDA</h2>
            <p className="muted-caption">Modo no destructivo: las placas permanecen en la laptop</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void loadBandeja()}
            title="Actualizar bandeja"
          >
            <RefreshCw size={16} strokeWidth={1.5} />
          </button>
        </div>

        {loading && <div className="empty-state">Cargando bandeja...</div>}
        {!loading && items.length === 0 && (
          <div className="empty-state">
            No hay placas pendientes. Cuando New IDA guarde una toma nueva aparecerá aquí automáticamente.
          </div>
        )}

        <ul className="tray-list">
          {items.map((item) => {
            const isActive = item.id === activeId;
            const isChecked = selectedIds.has(item.id);
            const isEdited = Boolean(drafts[item.id]?.isEdited);

            return (
              <li key={item.id} className={`tray-card ${isActive ? 'is-active' : ''}`}>
                <div className="tray-card-top">
                  <button
                    type="button"
                    className="check-btn"
                    onClick={() => toggleSelection(item.id)}
                    aria-label={`Seleccionar placa ${item.originalFilename}`}
                  >
                    {isChecked ? (
                      <CheckSquare size={18} strokeWidth={1.5} />
                    ) : (
                      <Square size={18} strokeWidth={1.5} />
                    )}
                  </button>

                  <button
                    type="button"
                    className="tray-select-main"
                    onClick={() => {
                      setActiveId(item.id);
                      prefillFromItem(item);
                    }}
                  >
                    <img
                      src={resolveAuthedUrl(item.previewUrl)}
                      alt={item.extractedName ?? item.originalFilename}
                      className="tray-thumb"
                    />
                    <div className="tray-info">
                      <span className="tray-name">
                        {item.extractedName ?? 'Paciente sin nombre en archivo'}
                      </span>
                      <span className="tray-meta meta-mono">
                        {new Date(item.capturedAt).toLocaleString('es-BO', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <div className="tray-tags">
                        <span className="tag-quiet meta-mono">
                          {item.width}×{item.height}
                        </span>
                        {item.extractedTooth && <span className="tag-quiet">{item.extractedTooth}</span>}
                        {isEdited && <span className="tag-accent">Retocada</span>}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="tray-card-actions">
                  {item.extractedName && (
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => {
                        setActiveId(item.id);
                        prefillFromItem(item);
                        selectSamePatientPlates(item);
                      }}
                    >
                      Agrupar placas del mismo nombre
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-link is-danger"
                    onClick={() => openDiscardDialog(item.id)}
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                    <span>Descartar</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Centro: Retoque de la placa activa */}
      <section className="panel editor-column" aria-label="Retoque de imagen radiográfica">
        {activeItem ? (
          <>
            <div className="panel-header">
              <div>
                <h2>Retoque previo al envío</h2>
                <p className="muted-caption">
                  {activeItem.originalFilename}
                  {selectedCount > 1 ? ` · ${selectedCount} placas seleccionadas para esta visita` : ''}
                </p>
              </div>
              <div className="field-inline-sm">
                <label htmlFor="plate-note" className="sr-only">
                  Nota o pieza de esta placa
                </label>
                <input
                  id="plate-note"
                  type="text"
                  placeholder="Pieza / nota de esta placa (ej. pza 47)"
                  value={drafts[activeItem.id]?.descripcion ?? activeItem.extractedTooth ?? ''}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [activeItem.id]: {
                        ...prev[activeItem.id],
                        descripcion: e.target.value,
                        isEdited: Boolean(prev[activeItem.id]?.editedImageBase64),
                      },
                    }))
                  }
                />
              </div>
            </div>

            <ImageEditorCanvas
              stagingId={activeItem.id}
              originalUrl={activeItem.originalUrl}
              onImageChange={handleImageChange}
            />
          </>
        ) : (
          <div className="empty-state">
            Selecciona una placa de la bandeja izquierda para ajustar recorte, contraste o escala.
          </div>
        )}
      </section>

      {/* Columna derecha: Datos del paciente, matrícula y envío final a Orthanc */}
      <aside className="panel form-column" aria-label="Datos clínicos y envío al PACS">
        <div className="panel-header">
          <div>
            <h2>Datos del estudio</h2>
            <p className="muted-caption">Se enviará a Orthanc con matrícula y médico remitente</p>
          </div>
          {effectiveMatricula && (
            <span className="matricula-badge meta-mono">{effectiveMatricula}</span>
          )}
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="alert alert-success" role="status">
            {statusMessage}
          </div>
        )}

        <div className="patient-lookup">
          <label htmlFor="patient-search">Buscar paciente registrado</label>
          <input
            id="patient-search"
            type="search"
            placeholder="Nombre o matrícula existente"
            autoComplete="off"
            value={patientQuery}
            onChange={(e) => setPatientQuery(e.target.value)}
          />
          {patientResults.length > 0 && (
            <ul className="lookup-results">
              {patientResults.map((p) => (
                <li key={p.id}>
                  <button type="button" className="lookup-item" onClick={() => applyPatient(p)}>
                    <UserCheck size={15} strokeWidth={1.5} />
                    <span>{p.nombreCompleto}</span>
                    <span className="meta-mono">{p.matricula}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {activeItem && activeItem.matchingPatients.length > 0 && !selectedPatientId && (
            <div className="suggested-matches">
              <span className="muted-caption">Coincidencia sugerida:</span>
              {activeItem.matchingPatients.slice(0, 2).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applyPatient(p)}
                >
                  <Check size={14} strokeWidth={1.5} />
                  <span>
                    {p.nombreCompleto} ({p.matricula})
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <form className="clinical-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Identificación del paciente</legend>

            <div className="field-row-2">
              <div className="field">
                <label htmlFor="apellidoPaterno">Apellido paterno *</label>
                <input
                  id="apellidoPaterno"
                  name="apellidoPaterno"
                  type="text"
                  required
                  value={apellidoPaterno}
                  onChange={(e) => setApellidoPaterno(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="apellidoMaterno">Apellido materno</label>
                <input
                  id="apellidoMaterno"
                  name="apellidoMaterno"
                  type="text"
                  value={apellidoMaterno}
                  onChange={(e) => setApellidoMaterno(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="nombres">Nombres *</label>
              <input
                id="nombres"
                name="nombres"
                type="text"
                required
                value={nombres}
                onChange={(e) => setNombres(e.target.value)}
              />
            </div>

            <div className="field-row-2">
              <div className="field">
                <label htmlFor="fechaNacimiento">Fecha de nacimiento *</label>
                <input
                  id="fechaNacimiento"
                  name="fechaNacimiento"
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
                        name="sexo"
                        value={opt}
                        checked={sexo === opt}
                        onChange={() => setSexo(opt)}
                      />
                      <span>{opt === 'M' ? 'Masc' : opt === 'F' ? 'Fem (+50)' : 'Otro'}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="field">
              <div className="label-between">
                <label htmlFor="matricula">Matrícula *</label>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    if (!manualMatricula) setMatriculaOverride(computedMatricula);
                    setManualMatricula((m) => !m);
                  }}
                >
                  {manualMatricula ? 'Usar cálculo automático' : 'Editar manualmente'}
                </button>
              </div>
              <input
                id="matricula"
                name="matricula"
                type="text"
                className="meta-mono"
                required
                readOnly={!manualMatricula}
                value={effectiveMatricula}
                onChange={(e) => setMatriculaOverride(e.target.value)}
                placeholder="Se calcula al completar nacimiento y sexo"
              />
            </div>
          </fieldset>

          <fieldset>
            <legend>Solicitud clínica</legend>

            <div className="field">
              <label htmlFor="medicoRemitente">Médico remitente *</label>
              <input
                id="medicoRemitente"
                name="medicoRemitente"
                type="text"
                list="medicos-datalist"
                required
                value={medicoRemitente}
                onChange={(e) => setMedicoRemitente(e.target.value)}
                placeholder="Nombre del odontólogo solicitante"
              />
              <datalist id="medicos-datalist">
                {doctors.map((doc) => (
                  <option key={doc} value={doc} />
                ))}
              </datalist>
            </div>

            <div className="field">
              <label htmlFor="descripcionGeneral">Pieza dental / descripción</label>
              <input
                id="descripcionGeneral"
                name="descripcionGeneral"
                type="text"
                value={descripcionGeneral}
                onChange={(e) => setDescripcionGeneral(e.target.value)}
                placeholder="Ej. pza 47, periapical"
              />
            </div>
          </fieldset>

          <button
            type="submit"
            className="btn btn-primary btn-submit"
            disabled={submitting || !activeItem}
          >
            <Send size={16} strokeWidth={1.5} />
            <span>
              {submitting
                ? 'Enviando a Orthanc...'
                : `Enviar al PACS (${selectedCount} placa${selectedCount === 1 ? '' : 's'})`}
            </span>
          </button>
        </form>
      </aside>

      <dialog ref={discardDialogRef} aria-labelledby="discard-title">
        <h2 id="discard-title">Descartar placa de la bandeja</h2>
        <p className="muted-caption">
          La placa dejará de mostrarse en la bandeja de pendientes, pero el archivo original de New IDA en la laptop permanece intacto.
        </p>
        <div className="dialog-actions">
          <form method="dialog">
            <button type="submit" value="cancel" className="btn btn-ghost" autoFocus>
              Cancelar
            </button>
          </form>
          <button type="button" className="btn btn-danger" onClick={() => void confirmDiscard()}>
            Descartar placa
          </button>
        </div>
      </dialog>
    </div>
  );
}
