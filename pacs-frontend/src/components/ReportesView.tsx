import { Download, Printer, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { pacsApi } from '../api/pacsApi';
import type { ReportResponse, TechnicianOption } from '../types/pacs';
import { formatDicomDateDisplay, formatDicomTimeDisplay } from '../utils/matricula';

interface ReportesViewProps {
  doctors: string[];
}

export function ReportesView({ doctors }: ReportesViewProps) {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [medico, setMedico] = useState('');
  const [estado, setEstado] = useState('');

  const [techOptions, setTechOptions] = useState<TechnicianOption[]>([]);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rep, techs] = await Promise.all([
        pacsApi.getReport({ desde, hasta, technicianId, medico, estado }),
        pacsApi.listTechnicianOptions(),
      ]);
      setReport(rep);
      setTechOptions(techs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el reporte');
    } finally {
      setLoading(false);
    }
  }, [desde, hasta, technicianId, medico, estado]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadReport();
  };

  const exportCsv = () => {
    if (!report) return;
    const headers = [
      'Fecha',
      'Hora',
      'Matricula',
      'Paciente',
      'Medico Remitente',
      'Tecnico RX',
      'Placas',
      'Estado',
      'Descripcion',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = report.detalle.map((d) => [
      formatDicomDateDisplay(d.studyDate),
      formatDicomTimeDisplay(d.studyTime),
      d.matricula,
      d.patientName,
      d.medicoRemitente,
      d.tecnicoNombre,
      d.instanceCount,
      d.estado,
      d.descripcion,
    ]);
    const csv =
      '\uFEFF' +
      [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-rx-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="reportes-layout">
      <search className="panel search-bar-panel">
        <form className="search-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="rep-desde">Desde</label>
            <input
              id="rep-desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rep-hasta">Hasta</label>
            <input
              id="rep-hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="rep-tecnico">Técnico RX</label>
            <select
              id="rep-tecnico"
              value={technicianId}
              onChange={(e) => setTechnicianId(e.target.value)}
            >
              <option value="">Todos</option>
              {techOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombreCompleto}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="rep-medico">Médico remitente</label>
            <select id="rep-medico" value={medico} onChange={(e) => setMedico(e.target.value)}>
              <option value="">Todos</option>
              {doctors.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="rep-estado">Estado</label>
            <select id="rep-estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="ASIGNADO">Asignado</option>
              <option value="HISTORICO">Histórico</option>
            </select>
          </div>

          <div className="report-actions-inline">
            <button type="submit" className="btn btn-primary search-submit">
              <Search size={15} strokeWidth={1.5} />
              <span>Filtrar</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost search-submit"
              onClick={exportCsv}
              disabled={!report || report.detalle.length === 0}
            >
              <Download size={15} strokeWidth={1.5} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost search-submit"
              onClick={() => window.print()}
            >
              <Printer size={15} strokeWidth={1.5} />
              <span>Imprimir</span>
            </button>
          </div>
        </form>
      </search>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && <div className="panel empty-state">Generando reporte...</div>}

      {!loading && report && (
        <>
          <div className="kpi-grid">
            <div className="panel kpi-card">
              <span className="muted-caption">Total estudios</span>
              <strong className="kpi-value meta-mono">{report.resumen.totalEstudios}</strong>
            </div>
            <div className="panel kpi-card">
              <span className="muted-caption">Total placas tomadas</span>
              <strong className="kpi-value meta-mono">{report.resumen.totalPlacas}</strong>
            </div>
            <div className="panel kpi-card">
              <span className="muted-caption">Asignados en estación</span>
              <strong className="kpi-value meta-mono">{report.resumen.estudiosAsignados}</strong>
            </div>
            <div className="panel kpi-card">
              <span className="muted-caption">Migrados históricos</span>
              <strong className="kpi-value meta-mono">{report.resumen.estudiosHistoricos}</strong>
            </div>
          </div>

          <div className="report-summaries-grid">
            <section className="panel">
              <div className="panel-header">
                <h2>Producción por técnico RX</h2>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Técnico</th>
                      <th className="num-col">Estudios</th>
                      <th className="num-col">Placas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.porTecnico.map((row) => (
                      <tr key={row.technicianId ?? row.tecnicoNombre}>
                        <td>{row.tecnicoNombre}</td>
                        <td className="num-col meta-mono">{row.estudiosCount}</td>
                        <td className="num-col meta-mono">{row.placasCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2>Estudios por médico remitente</h2>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Médico remitente</th>
                      <th className="num-col">Estudios</th>
                      <th className="num-col">Placas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.porMedico.map((row) => (
                      <tr key={row.medicoRemitente}>
                        <td>{row.medicoRemitente}</td>
                        <td className="num-col meta-mono">{row.estudiosCount}</td>
                        <td className="num-col meta-mono">{row.placasCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <h2>Detalle de estudios ({report.detalle.length})</h2>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Matrícula</th>
                    <th>Paciente</th>
                    <th>Médico remitente</th>
                    <th>Técnico RX</th>
                    <th className="num-col">Placas</th>
                    <th>Estado</th>
                    <th>Descripción</th>
                  </tr>
                </thead>
                <tbody>
                  {report.detalle.map((d) => (
                    <tr key={d.id}>
                      <td className="meta-mono">
                        {formatDicomDateDisplay(d.studyDate)} {formatDicomTimeDisplay(d.studyTime)}
                      </td>
                      <td className="meta-mono">{d.matricula}</td>
                      <td>{d.patientName}</td>
                      <td>{d.medicoRemitente}</td>
                      <td>{d.tecnicoNombre}</td>
                      <td className="num-col meta-mono">{d.instanceCount}</td>
                      <td>
                        <span
                          className={`status-tag ${
                            d.estado === 'HISTORICO' ? 'is-muted' : 'is-accent'
                          }`}
                        >
                          {d.estado}
                        </span>
                      </td>
                      <td>{d.descripcion || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
