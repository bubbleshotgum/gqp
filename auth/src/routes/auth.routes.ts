import { Router } from 'express';
import { z } from 'zod';
import {
  extendSubscription,
  findUserByEmail,
  findUserById,
  insertUser,
  toPublicUser,
} from '../repositories/user.repository';
import { generateSalt, hashPassword, hashToken, isStrongPassword, verifyPassword } from '../utils/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../services/token.service';
import { HttpError, asyncHandler } from '../utils/http';
import { pool } from '../config/database';
import type { RowDataPacket } from 'mysql2';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

const registerSchema = z
  .object({
    firstName: z.string().trim().min(2).max(64),
    lastName: z.string().trim().min(2).max(64),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(72),
    passwordConfirm: z.string().min(1),
    role: z.enum(['patient', 'doctor']).default('patient'),
    specialtyCode: z.string().trim().max(16).optional(),
    experienceYears: z.coerce.number().int().min(0).max(70).optional(),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: 'Пароли не совпадают',
    path: ['passwordConfirm'],
  })
  .refine((data) => data.role !== 'doctor' || Boolean(data.specialtyCode), {
    message: 'Для регистрации врача необходимо указать профиль специализации',
    path: ['specialtyCode'],
  })
  .refine((data) => data.role !== 'doctor' || data.experienceYears !== undefined, {
    message: 'Для регистрации врача необходимо указать стаж работы',
    path: ['experienceYears'],
  });

interface SpecialtyLookupRow extends RowDataPacket {
  id: number;
  name: string;
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72),
});

interface RefreshTokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  expires_at: Date;
  revoked_at: Date | null;
}

/**
 * POST /api/auth/register
 * Регистрация пациента: имя, фамилия, адрес электронной почты,
 * пароль и подтверждение пароля.
 */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);

    if (!isStrongPassword(data.password)) {
      throw new HttpError(
        400,
        'Пароль должен содержать не менее 8 символов, строчные и прописные буквы, цифры',
      );
    }

    const existing = await findUserByEmail(data.email);
    if (existing) {
      throw new HttpError(409, 'Пользователь с таким адресом электронной почты уже зарегистрирован');
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(data.password, salt);

    const result = await insertUser({
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      passwordSalt: salt,
      passwordHash,
      role: data.role,
    });

    // Для врача создается профиль специалиста с указанием профиля и стажа.
    if (data.role === 'doctor' && data.specialtyCode) {
      const [specialtyRows] = await pool.query<SpecialtyLookupRow[]>(
        'SELECT id, name FROM specialties WHERE code = ? LIMIT 1',
        [data.specialtyCode],
      );
      const specialty = specialtyRows[0];
      if (!specialty) {
        throw new HttpError(400, 'Указан некорректный профиль специализации');
      }

      await pool.execute(
        `INSERT INTO doctors
           (user_id, specialty_id, position, experience_years, education, license_number, about)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          result.insertId,
          specialty.id,
          `Врач: ${specialty.name}`,
          data.experienceYears ?? 0,
          // образование и номер лицензии не устанавливаются при самостоятельной
          // регистрации, поэтому сохраняются пустыми
          '',
          '',
          null,
        ],
      );
    }

    const user = await findUserById(result.insertId);
    if (!user) {
      throw new HttpError(500, 'Не удалось создать пользователя');
    }

    const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refreshToken = signRefreshToken({ sub: user.id, email: user.email, role: user.role });

    await pool.execute(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))`,
      [user.id, hashToken(refreshToken)],
    );

    res.status(201).json({
      user: toPublicUser(user),
      accessToken,
      refreshToken,
    });
  }),
);

/**
 * POST /api/auth/login
 * Вход: адрес электронной почты и пароль.
 */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);

    const user = await findUserByEmail(data.email);
    if (!user || !verifyPassword(data.password, user.password_salt, user.password_hash)) {
      throw new HttpError(401, 'Неверный адрес электронной почты или пароль');
    }

    const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refreshToken = signRefreshToken({ sub: user.id, email: user.email, role: user.role });

    await pool.execute(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))`,
      [user.id, hashToken(refreshToken)],
    );

    res.json({ user: toPublicUser(user), accessToken, refreshToken });
  }),
);

/**
 * POST /api/auth/refresh
 * Обновление сессии по refresh-токену.
 */
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const schema = z.object({ refreshToken: z.string().min(10) });
    const { refreshToken } = schema.parse(req.body);

    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);

    const [rows] = await pool.query<RefreshTokenRow[]>(
      'SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ? LIMIT 1',
      [tokenHash],
    );
    const stored = rows[0];

    if (!stored || stored.revoked_at !== null || new Date(stored.expires_at) < new Date()) {
      throw new HttpError(401, 'Сессия истекла, требуется повторный вход');
    }

    const user = await findUserById(payload.sub);
    if (!user) {
      throw new HttpError(401, 'Пользователь не найден');
    }

    await pool.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [stored.id]);

    const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });
    const newRefreshToken = signRefreshToken({ sub: user.id, email: user.email, role: user.role });

    await pool.execute(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))`,
      [user.id, hashToken(newRefreshToken)],
    );

    res.json({ user: toPublicUser(user), accessToken, refreshToken: newRefreshToken });
  }),
);

/**
 * POST /api/auth/logout
 * Завершение сессии.
 */
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const schema = z.object({ refreshToken: z.string().min(10) });
    const parsed = schema.safeParse(req.body);

    if (parsed.success) {
      await pool.execute(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?',
        [hashToken(parsed.data.refreshToken)],
      );
    }

    res.status(204).send();
  }),
);

/**
 * GET /api/auth/me
 * Текущий пользователь.
 */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await findUserById(req.user!.sub);
    if (!user) {
      throw new HttpError(404, 'Пользователь не найден');
    }
    res.json({ user: toPublicUser(user) });
  }),
);

export default router;
