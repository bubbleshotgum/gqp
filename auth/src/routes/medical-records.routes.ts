import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { HttpError, asyncHandler } from '../utils/http';
import { authenticate, requireRole, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

const medicalRecordSchema = z.object({
  appointmentId: z.coerce.number().int().positive(),
  complaints: z.string().trim().max(4000).nullable().optional(),
  anamnesis: z.string().trim().max(4000).nullable().optional(),
  objectiveExam: z.string().trim().max(4000).nullable().optional(),
  diagnosisCode: z.string().trim().max(16).nullable().optional(),
  diagnosisName: z.string().trim().max(255).nullable().optional(),
  treatmentPlan: z.string().trim().max(4000).nullable().optional(),
  recommendations: z.string().trim().max(4000).nullable().optional(),
  prescriptions: z.string().trim().max(4000).nullable().optional(),
  entryType: z.enum(['admission', 'consultation', 'procedure', 'observation']).optional(),
});

interface RecordRow extends RowDataPacket {
  id: number;
  appointment_id: number;
  patient_id: number;
  doctor_id: number;
  complaints: string | null;
  anamnesis: string | null;
  objective_exam: string | null;
  diagnosis_code: string | null;
  diagnosis_name: string | null;
  treatment_plan: string | null;
  recommendations: string | null;
  prescriptions: string | null;
  created_at: Date;
  updated_at: Date;
  patient_first_name: string;
  patient_last_name: string;
  doctor_first_name: string;
  doctor_last_name: string;
  specialty_name: string;
}

interface DoctorIdRow extends RowDataPacket {
  id: number;
}

interface AppointmentOwnerRow extends RowDataPacket {
  id: number;
  doctor_id: number;
  patient_id: number;
}

interface RecordOwnerRow extends RowDataPacket {
  doctor_id: number;
}

interface EntryRow extends RowDataPacket {
  id: number;
  entry_type: string;
  content: string;
  created_at: Date;
  author: string;
}

function mapRecord(row: RecordRow) {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    patient: `${row.patient_last_name} ${row.patient_first_name}`,
    doctor: `${row.doctor_last_name} ${row.doctor_first_name}`,
    specialty: row.specialty_name,
    complaints: row.complaints,
    anamnesis: row.anamnesis,
    objectiveExam: row.objective_exam,
    diagnosisCode: row.diagnosis_code,
    diagnosisName: row.diagnosis_name,
    treatmentPlan: row.treatment_plan,
    recommendations: row.recommendations,
    prescriptions: row.prescriptions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_RECORD = `
  SELECT mr.*, pu.first_name AS patient_first_name, pu.last_name AS patient_last_name,
         du.first_name AS doctor_first_name, du.last_name AS doctor_last_name,
         s.name AS specialty_name
  FROM medical_records mr
  JOIN users pu ON pu.id = mr.patient_id
  JOIN doctors d ON d.id = mr.doctor_id
  JOIN users du ON du.id = d.user_id
  JOIN specialties s ON s.id = d.specialty_id
`;

/**
 * GET /api/medical-records/patient
 * Медицинская карта пациента: перечень записей по всем обращениям.
 */
router.get(
  '/patient',
  authenticate,
  requireRole('patient'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const [rows] = await pool.query<RecordRow[]>(
      `${SELECT_RECORD} WHERE mr.patient_id = ? ORDER BY mr.updated_at DESC LIMIT 200`,
      [req.user!.sub],
    );

    res.json({ records: rows.map(mapRecord) });
  }),
);

/**
 * GET /api/medical-records/appointment/:appointmentId
 * Медицинская карта по конкретному обращению.
 */
router.get(
  '/appointment/:appointmentId',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const appointmentId = Number(req.params.appointmentId);

    const [rows] = await pool.query<RecordRow[]>(
      `${SELECT_RECORD} WHERE mr.appointment_id = ? LIMIT 1`,
      [appointmentId],
    );
    const record = rows[0];
    if (!record) {
      res.json({ record: null });
      return;
    }

    const [doctorRows] = await pool.query<DoctorIdRow[]>(
      'SELECT id FROM doctors WHERE user_id = ? LIMIT 1',
      [req.user!.sub],
    );
    const isDoctorOwner = doctorRows[0]?.id === record.doctor_id;
    if (!isDoctorOwner && record.patient_id !== req.user!.sub) {
      throw new HttpError(403, 'Нет доступа к медицинской карте');
    }

    const [entries] = await pool.query<EntryRow[]>(
      `SELECT e.id, e.entry_type, e.content, e.created_at,
              CONCAT(u.last_name, ' ', u.first_name) AS author
       FROM medical_record_entries e
       JOIN users u ON u.id = e.author_id
       WHERE e.medical_record_id = ?
       ORDER BY e.created_at`,
      [record.id],
    );

    res.json({
      record: mapRecord(record),
      entries: entries.map((entry) => ({
        id: entry.id,
        entryType: entry.entry_type,
        content: entry.content,
        createdAt: entry.created_at,
        author: entry.author,
      })),
    });
  }),
);

/**
 * POST /api/medical-records
 * Заполнение врачом медицинской карты пациента.
 */
router.post(
  '/',
  authenticate,
  requireRole('doctor'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = medicalRecordSchema.parse(req.body);

    const [doctorRows] = await pool.query<DoctorIdRow[]>(
      'SELECT id FROM doctors WHERE user_id = ? LIMIT 1',
      [req.user!.sub],
    );
    const doctor = doctorRows[0];
    if (!doctor) {
      throw new HttpError(404, 'Профиль врача не найден');
    }

    const [appointmentRows] = await pool.query<AppointmentOwnerRow[]>(
      'SELECT id, doctor_id, patient_id FROM appointments WHERE id = ? LIMIT 1',
      [data.appointmentId],
    );
    const appointment = appointmentRows[0];
    if (!appointment) {
      throw new HttpError(404, 'Запись на прием не найдена');
    }
    if (appointment.doctor_id !== doctor.id) {
      throw new HttpError(403, 'Медицинскую карту может заполнить только лечащий врач');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO medical_records
           (appointment_id, patient_id, doctor_id, complaints, anamnesis, objective_exam,
            diagnosis_code, diagnosis_name, treatment_plan, recommendations, prescriptions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           complaints = VALUES(complaints),
           anamnesis = VALUES(anamnesis),
           objective_exam = VALUES(objective_exam),
           diagnosis_code = VALUES(diagnosis_code),
           diagnosis_name = VALUES(diagnosis_name),
           treatment_plan = VALUES(treatment_plan),
           recommendations = VALUES(recommendations),
           prescriptions = VALUES(prescriptions)`,
        [
          data.appointmentId,
          appointment.patient_id,
          doctor.id,
          data.complaints ?? null,
          data.anamnesis ?? null,
          data.objectiveExam ?? null,
          data.diagnosisCode ?? null,
          data.diagnosisName ?? null,
          data.treatmentPlan ?? null,
          data.recommendations ?? null,
          data.prescriptions ?? null,
        ],
      );

      const recordId = result.insertId || data.appointmentId;

      await connection.execute(
        `INSERT INTO medical_record_entries
           (medical_record_id, appointment_id, entry_type, content, author_id)
         VALUES (?, ?, ?, ?, ?)`,
        [
          recordId,
          data.appointmentId,
          data.entryType ?? 'consultation',
          data.diagnosisName ?? 'Запись врача в медицинскую карту',
          req.user!.sub,
        ],
      );

      await connection.commit();

      res.status(201).json({ recordId });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }),
);

/**
 * PUT /api/medical-records/:id
 * Корректировка врачом ранее заполненной медицинской карты.
 */
router.put(
  '/:id',
  authenticate,
  requireRole('doctor'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const recordId = Number(req.params.id);
    const data = medicalRecordSchema.omit({ appointmentId: true }).parse(req.body);

    const [doctorRows] = await pool.query<DoctorIdRow[]>(
      'SELECT id FROM doctors WHERE user_id = ? LIMIT 1',
      [req.user!.sub],
    );
    const doctor = doctorRows[0];

    const [rows] = await pool.query<RecordOwnerRow[]>(
      'SELECT doctor_id FROM medical_records WHERE id = ? LIMIT 1',
      [recordId],
    );
    const record = rows[0];
    if (!record) {
      throw new HttpError(404, 'Медицинская карта не найдена');
    }
    if (!doctor || record.doctor_id !== doctor.id) {
      throw new HttpError(403, 'Медицинскую карту может корректировать только лечащий врач');
    }

    await pool.execute(
      `UPDATE medical_records SET
         complaints = ?, anamnesis = ?, objective_exam = ?, diagnosis_code = ?,
         diagnosis_name = ?, treatment_plan = ?, recommendations = ?, prescriptions = ?
       WHERE id = ?`,
      [
        data.complaints ?? null,
        data.anamnesis ?? null,
        data.objectiveExam ?? null,
        data.diagnosisCode ?? null,
        data.diagnosisName ?? null,
        data.treatmentPlan ?? null,
        data.recommendations ?? null,
        data.prescriptions ?? null,
        recordId,
      ],
    );

    res.json({ id: recordId, updated: true });
  }),
);

export default router;
