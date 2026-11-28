import type {
  Appointment,
  AuthResponse,
  Doctor,
  MedicalRecord,
  Plan,
  Specialty,
  SubscriptionState,
  User,
} from '../types';

const ACCESS_TOKEN_KEY = 'telemed.accessToken';
const REFRESH_TOKEN_KEY = 'telemed.refreshToken';

export const tokenStore = {
  get access(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  set(access: string, refresh: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  clear(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const access = tokenStore.access;
  if (access) {
    headers.set('Authorization', `Bearer ${access}`);
  }

  const response = await fetch(`/api${path}`, { ...options, headers });

  if (response.status === 401 && retryOnUnauthorized) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request<T>(path, options, false);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      response.status,
      (payload as { error?: string }).error ?? 'Ошибка запроса',
      (payload as { details?: unknown }).details,
    );
  }

  return payload as T;
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = tokenStore.refresh;
  if (!refreshToken) {
    return false;
  }

  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) {
      tokenStore.clear();
      return false;
    }
    const data = (await response.json()) as AuthResponse;
    tokenStore.set(data.accessToken, data.refreshToken);
    return true;
  } catch {
    tokenStore.clear();
    return false;
  }
}

export const api = {
  register(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    passwordConfirm: string;
    role?: 'patient' | 'doctor';
    specialtyCode?: string;
    experienceYears?: number;
  }): Promise<AuthResponse> {
    return request('/auth/register', { method: 'POST', body: JSON.stringify(input) });
  },

  login(input: { email: string; password: string }): Promise<AuthResponse> {
    return request('/auth/login', { method: 'POST', body: JSON.stringify(input) });
  },

  logout(refreshToken: string): Promise<void> {
    return request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
  },

  me(): Promise<{ user: User }> {
    return request('/auth/me');
  },

  plans(): Promise<{ plans: Plan[] }> {
    return request('/subscriptions/plans');
  },

  purchase(planCode: string): Promise<{ subscription: unknown; payment: unknown; user: User }> {
    return request('/subscriptions/purchase', {
      method: 'POST',
      body: JSON.stringify({ planCode }),
    });
  },

  currentSubscription(): Promise<SubscriptionState> {
    return request('/subscriptions/current');
  },

  specialties(): Promise<{ specialties: Specialty[] }> {
    return request('/specialties');
  },

  doctors(specialtyCode?: string): Promise<{ doctors: Doctor[] }> {
    const query = specialtyCode ? `?specialty=${encodeURIComponent(specialtyCode)}` : '';
    return request(`/doctors${query}`);
  },

  doctor(id: number): Promise<{ doctor: Doctor; availableSlots: Array<{ scheduledAt: string }> }> {
    return request(`/doctors/${id}`);
  },

  appointments(): Promise<{ appointments: Appointment[] }> {
    return request('/appointments/mine');
  },

  createAppointment(input: {
    doctorId: number;
    scheduledAt: string;
    reason?: string;
    durationMinutes?: number;
  }): Promise<{
    appointment: {
      id: number;
      scheduledAt: string;
      durationMinutes: number;
      videoSessionId: string;
    };
    payment: { amount: number; currency: string; status: string };
  }> {
    return request('/appointments', { method: 'POST', body: JSON.stringify(input) });
  },

  cancelAppointment(id: number): Promise<{ id: number; status: string }> {
    return request(`/appointments/${id}/cancel`, { method: 'POST' });
  },

  setAppointmentStatus(
    id: number,
    status: 'in_progress' | 'completed' | 'cancelled' | 'no_show',
  ): Promise<{ id: number; status: string }> {
    return request(`/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  },

  patientRecords(): Promise<{ records: MedicalRecord[] }> {
    return request('/medical-records/patient');
  },

  recordByAppointment(
    appointmentId: number,
  ): Promise<{ record: MedicalRecord | null; entries: Array<Record<string, unknown>> }> {
    return request(`/medical-records/appointment/${appointmentId}`);
  },

  saveMedicalRecord(input: Partial<MedicalRecord> & { appointmentId: number }): Promise<{
    recordId: number;
  }> {
    return request('/medical-records', { method: 'POST', body: JSON.stringify(input) });
  },

  earnings(): Promise<{
    totalEarnings: number;
    payouts: Array<{
      amount: number;
      planCode: string;
      createdAt: string;
      patient: string;
      specialty: string;
    }>;
  }> {
    return request('/doctors/me/earnings');
  },
};
