import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import {
  PLANS,
  STANDARD_CONSULTATION_MINUTES,
  consultationPriceFor,
  doctorPayoutFor,
  type PlanCode,
} from '../config/pricing';
import { HttpError, asyncHandler } from '../utils/http';
import { authenticate, requireRole, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

const createSchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  scheduledAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(2000).optional(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(15)
    .max(120)
    .optional()
    .default(STANDARD_CONSULTATION_MINUTES),
});

interface UsageRow extends RowDataPacket {
  used: number;
}

interface DoctorLookupRow extends RowDataPacket {
  id: number;
  specialty_id: number;
  user_id: number;
}

interface DoctorIdRow extends RowDataPacket {
  id: number;
}

interface CancelRow extends RowDataPacket {
  id: number;
  patient_id: number;
  status: string;
}

interface StatusRow extends RowDataPacket {
  id: number;
  doctor_id: number;
  patient_id: number;
  status: string;
  duration_minutes: number;
  plan_code: PlanCode;
}

interface AppointmentListRow extends RowDataPacket {
  id: number;
  scheduled_at: Date;
  status: string;
  reason: string | null;
  video_session_id: string | null;
  specialty_name: string;
  doctor_first_name: string;
  doctor_last_name: string;
  patient_first_name: string;
  patient_last_name: string;
}

interface ActiveSubscriptionRow extends RowDataPacket {
  id: number;
  plan_code: PlanCode;
  started_at: Date;
  expires_at: Date;
  consultations_quota: number;
}

/**
 * POST /api/appointments
 * Запись пациента на прием. Требуется действующая подписка
 * и неисчерпанный лимит консультаций по тарифу.
 */
router.post(
  '/',
  authenticate,
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = createSchema.parse(req.body);
    const userId = req.user!.sub;

    const [subscriptionRows] = await pool.query<ActiveSubscriptionRow[]>(
      `SELECT s.id, s.plan_code, s.started_at, s.expires_at, p.consultations_quota
       FROM subscriptions s
       JOIN subscription_plans p ON p.code = s.plan_code
       WHERE s.user_id = ? AND s.status = 'active' AND s.expires_at > NOW()
       ORDER BY s.expires_at DESC LIMIT 1`,
      [userId],
    );
    const subscription = subscriptionRows[0];

    if (!subscription) {
      throw new HttpError(402, 'Для записи на прием требуется действующая подписка');
    }

    const [usageRows] = await pool.query<UsageRow[]>(
      `SELECT COUNT(*) AS used FROM appointments
       WHERE subscription_id = ?
         AND status IN ('scheduled', 'in_progress', 'completed')`,
      [subscription.id],
    );
    const used = Number(usageRows[0].used);

    if (used >= subscription.consultations_quota) {
      throw new HttpError(
        409,
        `Лимит консультаций по тарифу исчерпан (${subscription.consultations_quota}). Требуется продление подписки`,
      );
    }

    const [doctorRows] = await pool.query<DoctorLookupRow[]>(
      'SELECT id, specialty_id, user_id FROM doctors WHERE id = ? LIMIT 1',
      [data.doctorId],
    );
    const doctor = doctorRows[0];
    if (!doctor) {
      throw new HttpError(404, 'Врач не найден');
    }

    const scheduledAt = new Date(data.scheduledAt);
    if (scheduledAt.getTime() < Date.now() - 60_000) {
      throw new HttpError(400, 'Дата приема должна находиться в будущем');
    }

    const videoSessionId = crypto.randomUUID();
    const durationMinutes = data.durationMinutes;
    const consultationPrice = consultationPriceFor(durationMinutes);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [appointmentResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO appointments
           (patient_id, subscription_id, doctor_id, specialty_id, scheduled_at,
            duration_minutes, reason, status, video_session_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`,
        [
          userId,
          subscription.id,
          doctor.id,
          doctor.specialty_id,
          scheduledAt,
          durationMinutes,
          data.reason ?? null,
          videoSessionId,
        ],
      );

      await connection.execute(
        `INSERT INTO video_sessions (id, appointment_id, doctor_id, patient_id, status)
         VALUES (?, ?, ?, ?, 'created')`,
        [videoSessionId, appointmentResult.insertId, doctor.id, userId],
      );

      // Оплата консультации. В MVP используется имитация платежного шлюза.
      await connection.execute(
        `INSERT INTO payments (user_id, appointment_id, amount, currency, provider, external_id, status, paid_at)
         VALUES (?, ?, ?, 'RUB', 'mock', ?, 'paid', NOW())`,
        [
          userId,
          appointmentResult.insertId,
          consultationPrice,
          `mock-appt-${crypto.randomUUID()}`,
        ],
      );

      await connection.commit();

      res.status(201).json({
        appointment: {
          id: appointmentResult.insertId,
          scheduledAt: scheduledAt.toISOString(),
          durationMinutes,
          status: 'scheduled',
          videoSessionId,
        },
        payment: { amount: consultationPrice, currency: 'RUB', provider: 'mock', status: 'paid' },
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }),
);

/**
 * GET /api/appointments/mine
 * Записи текущего пользователя.
 */
router.get(
  '/mine',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const isDoctor = req.user!.role === 'doctor';

    const [rows] = await pool.query<AppointmentListRow[]>(
      `SELECT a.id, a.scheduled_at, a.status, a.reason, a.video_session_id,
              s.name AS specialty_name,
              du.first_name AS doctor_first_name, du.last_name AS doctor_last_name,
              pu.first_name AS patient_first_name, pu.last_name AS patient_last_name
       FROM appointments a
       JOIN specialties s ON s.id = a.specialty_id
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN users pu ON pu.id = a.patient_id
       WHERE ${isDoctor ? 'a.doctor_id = (SELECT id FROM doctors WHERE user_id = ?)' : 'a.patient_id = ?'}
       ORDER BY a.scheduled_at DESC
       LIMIT 200`,
      [req.user!.sub],
    );

    res.json({
      appointments: rows.map((row) => ({
        id: row.id,
        scheduledAt: row.scheduled_at,
        status: row.status,
        reason: row.reason,
        videoSessionId: row.video_session_id,
        specialty: row.specialty_name,
        doctor: `${row.doctor_last_name} ${row.doctor_first_name}`,
        patient: `${row.patient_last_name} ${row.patient_first_name}`,
      })),
    });
  }),
);

/**
 * PATCH /api/appointments/:id/status
 * Смена статуса приема. Завершение приема начисляет гонорар врачу.
 */
router.patch(
  '/:id/status',
  authenticate,
  requireRole('doctor'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      status: z.enum(['in_progress', 'completed', 'cancelled', 'no_show']),
    });
    const { status } = schema.parse(req.body);
    const appointmentId = Number(req.params.id);

    const [rows] = await pool.query<StatusRow[]>(
      `SELECT a.id, a.doctor_id, a.patient_id, a.status, a.duration_minutes,
              COALESCE(
                (SELECT s.plan_code FROM subscriptions s
                 WHERE s.user_id = a.patient_id AND s.status = 'active' AND s.expires_at > NOW()
                 ORDER BY s.expires_at DESC LIMIT 1),
                'month'
              ) AS plan_code
       FROM appointments a
       WHERE a.id = ? LIMIT 1`,
      [appointmentId],
    );
    const appointment = rows[0];
    if (!appointment) {
      throw new HttpError(404, 'Запись на прием не найдена');
    }

    const [doctorRows] = await pool.query<DoctorIdRow[]>(
      'SELECT id FROM doctors WHERE user_id = ? LIMIT 1',
      [req.user!.sub],
    );
    if (doctorRows[0]?.id !== appointment.doctor_id) {
      throw new HttpError(403, 'Запись относится к другому врачу');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.execute('UPDATE appointments SET status = ? WHERE id = ?', [
        status,
        appointmentId,
      ]);

      if (status === 'completed') {
        const payoutAmount = doctorPayoutFor(appointment.duration_minutes);
        await connection.execute(
          `INSERT INTO doctor_payouts (doctor_id, appointment_id, amount, plan_code)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
          [appointment.doctor_id, appointmentId, payoutAmount, appointment.plan_code],
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    res.json({ id: appointmentId, status });
  }),
);

/**
 * POST /api/appointments/:id/cancel
 * Отмена записи пациентом.
 */
router.post(
  '/:id/cancel',
  authenticate,
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const appointmentId = Number(req.params.id);

    const [rows] = await pool.query<CancelRow[]>(
      'SELECT id, patient_id, status FROM appointments WHERE id = ? LIMIT 1',
      [appointmentId],
    );
    const appointment = rows[0];
    if (!appointment) {
      throw new HttpError(404, 'Запись на прием не найдена');
    }
    if (appointment.patient_id !== req.user!.sub) {
      throw new HttpError(403, 'Запись относится к другому пациенту');
    }
    if (appointment.status !== 'scheduled') {
      throw new HttpError(409, 'Отменить можно только запланированную запись');
    }

    await pool.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", [
      appointmentId,
    ]);

    res.json({ id: appointmentId, status: 'cancelled' });
  }),
);

export default router;
