import type {
  AuthUser,
  HealthStatus,
  LoginResponse,
  PatientRecord,
  ReportResponse,
  StagingItem,
  StudiesListResponse,
  StudyRecord,
  TechnicianOption,
  TechnicianRecord,
} from '../types/pacs';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'rx_pacs_auth_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function resolveApiUrl(path: string): string {
  if (!path) return API_BASE;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function resolveAuthedUrl(path: string): string {
  const url = resolveApiUrl(path);
  const token = getAuthToken();
  if (!token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}token=${encodeURIComponent(token)}`;
}

export class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
  withAuth = false,
): Promise<T> {
  const headers = new Headers(init?.headers ?? {});
  if (withAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(resolveApiUrl(path), { ...init, headers });
  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(payload.message)) {
        detail = payload.message.join('. ');
      } else if (payload.message) {
        detail = payload.message;
      }
    } catch {
      // ignore non-json error body
    }
    if (response.status === 401) {
      throw new UnauthorizedError(detail);
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export const pacsApi = {
  getHealth: () => fetchJson<HealthStatus>('/api/health'),

  login: (username: string, password: string) =>
    fetchJson<LoginResponse>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
  me: () => fetchJson<AuthUser>('/api/auth/me', undefined, true),
  listTechnicianOptions: () =>
    fetchJson<TechnicianOption[]>('/api/tecnicos/opciones', undefined, true),
  listTechnicians: () => fetchJson<TechnicianRecord[]>('/api/tecnicos', undefined, true),
  createTechnician: (payload: {
    username: string;
    nombreCompleto: string;
    password: string;
    role: 'ADMIN' | 'TECNICO';
  }) =>
    fetchJson<TechnicianRecord>(
      '/api/tecnicos',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      true,
    ),
  updateTechnician: (
    id: string,
    payload: {
      nombreCompleto?: string;
      password?: string;
      role?: 'ADMIN' | 'TECNICO';
      activo?: boolean;
    },
  ) =>
    fetchJson<TechnicianRecord>(
      `/api/tecnicos/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      true,
    ),

  listBandeja: () => fetchJson<StagingItem[]>('/api/bandeja', undefined, true),
  discardBandejaItem: (id: string) =>
    fetchJson<{ deleted: true }>(`/api/bandeja/${id}`, { method: 'DELETE' }, true),
  publishBandeja: (payload: {
    items: Array<{ stagingId: string; editedImageBase64?: string; descripcion?: string }>;
    patientId?: string;
    apellidoPaterno: string;
    apellidoMaterno?: string;
    nombres: string;
    fechaNacimiento: string;
    sexo: 'M' | 'F' | 'O';
    matricula?: string;
    medicoRemitente: string;
    descripcionGeneral?: string;
  }) =>
    fetchJson<StudyRecord>(
      '/api/bandeja/publicar',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      true,
    ),

  getReport: (params: {
    desde?: string;
    hasta?: string;
    technicianId?: string;
    medico?: string;
    estado?: string;
  }) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) search.set(k, v);
    });
    return fetchJson<ReportResponse>(`/api/reportes?${search.toString()}`, undefined, true);
  },

  listStudies: (params: {
    q?: string;
    medico?: string;
    estado?: string;
    desde?: string;
    hasta?: string;
    page?: number;
    limit?: number;
  }) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== '') {
        search.set(key, String(val));
      }
    });
    return fetchJson<StudiesListResponse>(`/api/estudios?${search.toString()}`);
  },
  completeStudy: (
    id: string,
    payload: {
      apellidoPaterno: string;
      apellidoMaterno?: string;
      nombres: string;
      fechaNacimiento: string;
      sexo: 'M' | 'F' | 'O';
      matricula?: string;
      medicoRemitente: string;
      descripcion?: string;
    },
  ) =>
    fetchJson<StudyRecord>(`/api/estudios/${id}/completar`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  searchPatients: (q: string) =>
    fetchJson<PatientRecord[]>(`/api/pacientes?q=${encodeURIComponent(q)}`),
  listDoctors: () => fetchJson<string[]>('/api/medicos'),
};
