import type {
  AuthUser,
  FamilyMember,
  FamilyWorkspace,
  HealthRecord,
  ImportRowInput,
  RecordAttachment,
  RecordStatus,
  RecordType,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export const api = {
  getMe: () => request<{ user: AuthUser; family: FamilyWorkspace }>('/api/me'),

  // Members
  listMembers: () => request<{ members: FamilyMember[] }>('/api/members'),
  createMember: (payload: Partial<FamilyMember> & { name: string }) =>
    request<{ member: FamilyMember }>('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMember: (id: string, payload: Partial<FamilyMember>) =>
    request<{ member: FamilyMember }>(`/api/members/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMember: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/members/${id}`, {
      method: 'DELETE',
    }),

  // Records
  listRecords: (params?: {
    member_id?: string;
    record_type?: RecordType;
    status?: RecordStatus;
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.member_id) qs.set('member_id', params.member_id);
    if (params?.record_type) qs.set('record_type', params.record_type);
    if (params?.status) qs.set('status', params.status);
    if (params?.q) qs.set('q', params.q);
    const query = qs.toString();
    return request<{ records: HealthRecord[] }>(
      `/api/records${query ? `?${query}` : ''}`
    );
  },

  createRecord: (payload: {
    member_id: string;
    condition_or_title: string;
    record_type: RecordType;
    consultation_date: string;
    follow_up_date?: string | null;
    doctor_name?: string | null;
    clinic_or_hospital?: string | null;
    symptoms?: string | null;
    diagnosis_and_notes?: string | null;
    medications?: string | null;
    status: RecordStatus;
  }) =>
    request<{ record: HealthRecord }>('/api/records', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRecord: (
    id: string,
    payload: Partial<{
      member_id: string;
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
    }>
  ) =>
    request<{ record: HealthRecord }>(`/api/records/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRecord: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/records/${id}`, {
      method: 'DELETE',
    }),

  // Cloudinary private pipeline
  signCloudinaryUpload: (payload: {
    record_id: string;
    mime_type: string;
    file_size: number;
    caption?: string | null;
  }) =>
    request<{
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      publicId: string;
      type: 'authenticated';
      uploadUrl: string;
    }>('/api/cloudinary/sign', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmCloudinaryUpload: (payload: {
    record_id: string;
    cloudinary_public_id: string;
    format?: string;
    caption?: string | null;
  }) =>
    request<{ attachment: RecordAttachment }>('/api/cloudinary/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSignedImageUrl: (attachment_id: string) =>
    request<{ url: string; expiresAt: string }>('/api/cloudinary/url', {
      method: 'POST',
      body: JSON.stringify({ attachment_id }),
    }),

  deleteAttachment: (attachment_id: string) =>
    request<{ deleted: boolean; id: string }>('/api/cloudinary/delete', {
      method: 'DELETE',
      body: JSON.stringify({ attachment_id }),
    }),

  // Import
  importRecords: (member_id: string, records: ImportRowInput[]) =>
    request<{
      imported: number;
      skippedDuplicates: number;
      totalSubmitted: number;
    }>('/api/import', {
      method: 'POST',
      body: JSON.stringify({ member_id, records }),
    }),
};
