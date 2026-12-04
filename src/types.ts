export type RecordType =
  | 'Illness'
  | 'Consultation'
  | 'Lab Result'
  | 'Vaccination'
  | 'Medication';

export type RecordStatus = 'Active' | 'Resolved' | 'Ongoing';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  twoFactorEnabled: boolean;
}

export interface FamilyWorkspace {
  id: string;
  name: string;
}

export interface FamilyMember {
  id: string;
  family_id: string;
  name: string;
  relationship: string | null;
  birth_date: string | null;
  blood_type: string | null;
  allergies: string | null;
  notes: string | null;
  avatar_color: string;
  created_at: string;
  updated_at: string;
}

export interface RecordAttachment {
  id: string;
  record_id: string;
  resource_type: string;
  format: string | null;
  caption: string | null;
  uploaded_at: string;
}

export interface HealthRecord {
  id: string;
  member_id: string;
  member_name: string;
  member_avatar_color: string;
  condition_or_title: string;
  record_type: RecordType;
  consultation_date: string;
  follow_up_date: string | null;
  doctor_name: string | null;
  clinic_or_hospital: string | null;
  symptoms: string | null;
  diagnosis_and_notes: string | null;
  medications: string | null;
  status: RecordStatus;
  attachments: RecordAttachment[];
  created_at: string;
  updated_at: string;
}

export interface ImportRowInput {
  condition_or_title: string;
  record_type: RecordType;
  consultation_date: string;
  follow_up_date?: string | null;
  doctor_name?: string | null;
  clinic_or_hospital?: string | null;
  symptoms?: string | null;
  diagnosis_and_notes?: string | null;
  medications?: string | null;
  status?: RecordStatus;
}
