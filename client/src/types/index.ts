export type UserRole = 'patient' | 'doctor' | 'admin';

export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  subscriptionExpiresAt: string | null;
  hasActiveSubscription: boolean;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface Plan {
  code: 'month' | 'quarter' | 'half' | 'year';
  name: string;
  price: number;
  durationMonths: number;
  durationDays: number;
  consultationsQuota: number;
  pricePerConsultation: number;
  consultationDurationMinutes: number;
}

export interface Specialty {
  id: number;
  code: string;
  name: string;
  profile: string;
  description: string | null;
  doctorsCount: number;
}

export interface Doctor {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  specialty: { code: string; name: string; profile: string };
  position: string;
  experienceYears: number;
  education: string;
  licenseNumber: string;
  about: string | null;
  rating: number | null;
  reviewsCount: number;
}

export interface Appointment {
  id: number;
  scheduledAt: string;
  durationMinutes?: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
  reason: string | null;
  videoSessionId: string | null;
  specialty: string;
  doctor: string;
  patient: string;
}

export interface MedicalRecord {
  id: number;
  appointmentId: number;
  patientId: number;
  doctorId: number;
  patient: string;
  doctor: string;
  specialty: string;
  complaints: string | null;
  anamnesis: string | null;
  objectiveExam: string | null;
  diagnosisCode: string | null;
  diagnosisName: string | null;
  treatmentPlan: string | null;
  recommendations: string | null;
  prescriptions: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionState {
  subscription: {
    id: number;
    planCode: string;
    planName: string;
    amount: number;
    startedAt: string;
    expiresAt: string;
    consultationsQuota: number;
  } | null;
  usedConsultations: number;
  remainingConsultations: number;
}
