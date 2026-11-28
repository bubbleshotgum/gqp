import { Router } from 'express';
import { pool } from '../config/database';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/http';

interface SpecialtyRow extends RowDataPacket {
  id: number;
  code: string;
  name: string;
  profile: string;
  description: string | null;
}

const router = Router();

/**
 * GET /api/specialties
 * Номенклатура специальностей врачей (аналог справочника ЕМИАС).
 */
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [rows] = await pool.query<SpecialtyRow[]>(
      `SELECT s.id, s.code, s.name, s.profile, s.description,
              (SELECT COUNT(*) FROM doctors d WHERE d.specialty_id = s.id) AS doctors_count
       FROM specialties s
       ORDER BY s.name`,
    );

    res.json({
      specialties: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        profile: row.profile,
        description: row.description,
        doctorsCount: Number(row.doctors_count),
      })),
    });
  }),
);

export default router;
