export interface AuthUser {
  id: string;
  username: string;
  nombreCompleto: string;
  role: 'ADMIN' | 'TECNICO';
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface TechnicianOption {
  id: string;
  username: string;
  nombreCompleto: string;
  activo: boolean;
}

export interface TechnicianRecord extends TechnicianOption {
  role: 'ADMIN' | 'TECNICO';
  createdAt: string;
  _count?: { studies: number };
}

export interface ReportResponse {
  resumen: {
    totalEstudios: number;
    totalPlacas: number;
    estudiosAsignados: number;
    estudiosHistoricos: number;
  };
  porTecnico: Array<{
    technicianId: string | null;
    tecnicoNombre: string;
    estudiosCount: number;
    placasCount: number;
  }>;
  porMedico: Array<{
    medicoRemitente: string;
    estudiosCount: number;
    placasCount: number;
  }>;
  detalle: Array<{
    id: string;
    studyDate: string;
    studyTime: string;
    createdAt: string;
    patientName: string;
    matricula: string;
    medicoRemitente: string;
    tecnicoNombre: string;
    instanceCount: number;
    estado: 'ASIGNADO' | 'HISTORICO';
    source: string;
    descripcion: string;
  }>;
}

export interface PatientRecord {
  id: string;
  matricula: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombres: string;
  nombreCompleto: string;
  fechaNacimiento: string | null;
  sexo: 'M' | 'F' | 'O' | null;
  isHistoricalTemp?: boolean;
}

export interface StagingItem {
  id: string;
  originalFilename: string;
  extractedName: string | null;
  extractedTooth: string | null;
  suggestedNameParts: {
    apellidoPaterno: string;
    apellidoMaterno: string;
    nombres: string;
    nombreCompleto: string;
  } | null;
  capturedAt: string;
  width: number;
  height: number;
  previewUrl: string;
  originalUrl: string;
  matchingPatients: PatientRecord[];
}

export interface StudyRecord {
  id: string;
  orthancStudyId: string;
  studyInstanceUid: string;
  medicoRemitente: string;
  tecnicoNombre: string | null;
  descripcion: string | null;
  modality: string;
  studyDate: string;
  studyTime: string;
  instanceCount: number;
  estado: 'ASIGNADO' | 'HISTORICO';
  source: 'NEW_IDA' | 'HISTORICO' | 'MANUAL';
  createdAt: string;
  previewUrl: string;
  viewerUrl: string;
  patient: PatientRecord;
}

export interface StudiesListResponse {
  total: number;
  page: number;
  limit: number;
  data: StudyRecord[];
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: 'ok' | 'error';
  orthanc: {
    status: 'ok' | 'error';
    url: string;
    version: string | null;
    error: string | null;
  };
}

export interface PlateEditDraft {
  editedImageBase64?: string;
  descripcion?: string;
  isEdited: boolean;
}
