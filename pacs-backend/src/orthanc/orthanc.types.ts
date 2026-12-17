export interface OrthancSystemInfo {
  ApiVersion?: number;
  DatabaseVersion?: number;
  Name?: string;
  Version?: string;
}

export interface OrthancCreateDicomResponse {
  ID: string;
  ParentPatient: string;
  ParentSeries: string;
  ParentStudy: string;
  Path: string;
  Status?: string;
}

export interface OrthancStudyDetails {
  ID: string;
  Instances?: string[];
  IsStable?: boolean;
  MainDicomTags: {
    AccessionNumber?: string;
    ReferringPhysicianName?: string;
    StudyDate?: string;
    StudyDescription?: string;
    StudyID?: string;
    StudyInstanceUID: string;
    StudyTime?: string;
  };
  PatientMainDicomTags: {
    PatientBirthDate?: string;
    PatientID?: string;
    PatientName?: string;
    PatientSex?: string;
  };
  Series: string[];
  Type: string;
}

export interface OrthancModifyResponse {
  ID: string;
  Path?: string;
  Type?: string;
}

export interface CreateDicomInput {
  pngBuffer: Buffer;
  tags: Record<string, string>;
  parentStudyId?: string;
}
