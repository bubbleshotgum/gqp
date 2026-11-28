import { Router } from 'express';
import { pool } from '../config/database';
import type { RowDataPacket } from 'mysql2';
import { HttpError, asyncHandler } from '../utils/http';
import { authenticate, requireRole, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

interface DoctorIdRow extends RowDataPacket {
  id: number;
}

interface SlotRow extends RowDataPacket {
  scheduled_at: Date;
  status: string;
}

interface EarningsRow extends RowDataPacket {
  amount: number;
  plan_code: string;
  created_at: Date;
  patient_last_name: string;
  patient_first_name: string;
  specialty_name: string;
}

interface DoctorRow extends RowDataPacket {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  email: string;
  specialty_id: number;
  specialty_code: string;
  specialty_name: string;
  profile: string;
  position: string;
  experience_years: number;
  education: string;
  license_number: string;
  about: string | null;
  rating: number | null;
  reviews_count: number;
}

/**
 * GET /api/doctors
 * Справочник врачей с фильтрацией по специальности.
 */
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const specialtyCode = typeof req.query.specialty === 'string' ? req.query.specialty : undefined;

    const params: unknown[] = [];
    let where = '';
    if (specialtyCode) {
      where = 'WHERE s.code = ?';
      params.push(specialtyCode);
    }

    const [rows] = await pool.query<DoctorRow[]>(
      `SELECT d.id, d.user_id, u.first_name, u.last_name, u.email,
              d.specialty_id, s.code AS specialty_code, s.name AS specialty_name, s.profile,
              d.position, d.experience_years, d.education, d.license_number, d.about,
              ROUND(AVG(r.rating), 2) AS rating, COUNT(DISTINCT r.id) AS reviews_count
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN specialties s ON s.id = d.specialty_id
       LEFT JOIN reviews r ON r.doctor_id = d.id
       ${where}
       GROUP BY d.id, u.id, s.id
       ORDER BY s.name, u.last_name, u.first_name`,
      params,
    );

    res.json({
      doctors: rows.map((row) => ({
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        specialty: {
          code: row.specialty_code,
          name: row.specialty_name,
          profile: row.profile,
        },
        position: row.position,
        experienceYears: row.experience_years,
        education: row.education,
        licenseNumber: row.license_number,
        about: row.about,
        rating: row.rating,
        reviewsCount: Number(row.reviews_count),
      })),
    });
  }),
);

/**
 * GET /api/doctors/:id
 * Карточка врача.
 */
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      throw new HttpError(400, 'Некорректный идентификатор врача');
    }

    const [rows] = await pool.query<DoctorRow[]>(
      `SELECT d.id, d.user_id, u.first_name, u.last_name, u.email,
              d.specialty_id, s.code AS specialty_code, s.name AS specialty_name, s.profile,
              d.position, d.experience_years, d.education, d.license_number, d.about,
              ROUND(AVG(r.rating), 2) AS rating, COUNT(DISTINCT r.id) AS reviews_count
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       JOIN specialties s ON s.id = d.specialty_id
       LEFT JOIN reviews r ON r.doctor_id = d.id
       WHERE d.id = ?
       GROUP BY d.id, u.id, s.id`,
      [id],
    );

    const row = rows[0];
    if (!row) {
      throw new HttpError(404, 'Врач не найден');
    }

    const [slots] = await pool.query<SlotRow[]>(
      `SELECT scheduled_at, status FROM appointments
       WHERE doctor_id = ? AND scheduled_at >= NOW() AND status = 'scheduled'
       ORDER BY scheduled_at LIMIT 40`,
      [id],
    );

    res.json({
      doctor: {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        specialty: { code: row.specialty_code, name: row.specialty_name, profile: row.profile },
        position: row.position,
        experienceYears: row.experience_years,
        education: row.education,
        licenseNumber: row.license_number,
        about: row.about,
        rating: row.rating,
        reviewsCount: Number(row.reviews_count),
      },
      availableSlots: slots.map((slot) => ({
        scheduledAt: slot.scheduled_at,
        status: slot.status,
      })),
    });
  }),
);

/**
 * GET /api/doctors/me/earnings
 * Начисления врача за проведенные консультации.
 */
router.get(
  '/me/earnings',
  authenticate,
  requireRole('doctor'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const [doctorRows] = await pool.query<DoctorIdRow[]>(
      'SELECT id FROM doctors WHERE user_id = ? LIMIT 1',
      [req.user!.sub],
    );
    const doctor = doctorRows[0];
    if (!doctor) {
      throw new HttpError(404, 'Профиль врача не найден');
    }

    const [rows] = await pool.query<EarningsRow[]>(
      `SELECT p.amount, p.plan_code, p.created_at,
              u.last_name AS patient_last_name, u.first_name AS patient_first_name,
              s.name AS specialty_name
       FROM doctor_payouts p
       JOIN appointments a ON a.id = p.appointment_id
       JOIN users u ON u.id = a.patient_id
       JOIN specialties s ON s.id = a.specialty_id
       WHERE p.doctor_id = ?
       ORDER BY p.created_at DESC
       LIMIT 200`,
      [doctor.id],
    );

    const total = rows.reduce((sum, row) => sum + Number(row.amount), 0);

    res.json({
      totalEarnings: Number(total.toFixed(2)),
      payouts: rows.map((row) => ({
        amount: Number(row.amount),
        planCode: row.plan_code,
        createdAt: row.created_at,
        patient: `${row.patient_last_name} ${row.patient_first_name}`,
        specialty: row.specialty_name,
      })),
    });
  }),
);

export default router;
