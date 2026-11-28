import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import {
  PLANS,
  PLAN_LIST,
  CONSULTATION_PRICE,
  STANDARD_CONSULTATION_MINUTES,
  type PlanCode,
} from '../config/pricing';
import { findUserById, extendSubscription, toPublicUser } from '../repositories/user.repository';
import { HttpError, asyncHandler } from '../utils/http';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';

const router = Router();

interface SubscriptionRow extends RowDataPacket {
  id: number;
  user_id: number;
  plan_code: PlanCode;
  amount: number;
  started_at: Date;
  expires_at: Date;
  status: 'active' | 'expired' | 'cancelled';
}

interface UsageRow extends RowDataPacket {
  used: number;
}

const purchaseSchema = z.object({
  planCode: z.enum(['month', 'quarter', 'half', 'year']),
});

/**
 * GET /api/subscriptions/plans
 * Перечень тарифных планов с расчетом стоимости консультации.
 * Параметры вознаграждения врача в ответ не выводятся: они являются
 * внутренней экономикой платформы, а не публичным ценовым атрибутом.
 */
router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    res.json({
      plans: PLAN_LIST.map((plan) => ({
        code: plan.code,
        name: plan.name,
        price: plan.price,
        durationMonths: plan.durationMonths,
        durationDays: plan.durationDays,
        consultationsQuota: plan.consultationsQuota,
        pricePerConsultation: CONSULTATION_PRICE,
        consultationDurationMinutes: STANDARD_CONSULTATION_MINUTES,
      })),
    });
  }),
);

/**
 * POST /api/subscriptions/purchase
 * Оформление подписки. В MVP используется имитация платежного шлюза:
 * платеж создается в статусе pending и сразу подтверждается.
 */
router.post(
  '/purchase',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { planCode } = purchaseSchema.parse(req.body);
    const plan = PLANS[planCode];

    const user = await findUserById(req.user!.sub);
    if (!user) {
      throw new HttpError(404, 'Пользователь не найден');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const now = new Date();
      const startedAt = new Date(
        user.subscription_expires_at && new Date(user.subscription_expires_at) > now
          ? new Date(user.subscription_expires_at)
          : now,
      );
      const expiresAt = new Date(startedAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

      const [subscriptionResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO subscriptions (user_id, plan_code, amount, started_at, expires_at, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
        [user.id, plan.code, plan.price, startedAt, expiresAt],
      );

      const externalId = `mock-${crypto.randomUUID()}`;
      await connection.execute(
        `INSERT INTO payments (user_id, subscription_id, amount, currency, provider, external_id, status, paid_at)
         VALUES (?, ?, ?, 'RUB', 'mock', ?, 'paid', NOW())`,
        [user.id, subscriptionResult.insertId, plan.price, externalId],
      );

      await connection.execute(
        'UPDATE users SET subscription_expires_at = ? WHERE id = ?',
        [expiresAt, user.id],
      );

      await connection.commit();

      const updated = await findUserById(user.id);
      res.status(201).json({
        subscription: {
          id: subscriptionResult.insertId,
          planCode: plan.code,
          planName: plan.name,
          amount: plan.price,
          startedAt: startedAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          consultationsQuota: plan.consultationsQuota,
        },
        payment: { externalId, provider: 'mock', status: 'paid', amount: plan.price },
        user: updated ? toPublicUser(updated) : undefined,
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
 * GET /api/subscriptions/current
 * Текущее состояние подписки и остаток лимита консультаций.
 */
router.get(
  '/current',
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const [rows] = await pool.query<SubscriptionRow[]>(
      `SELECT * FROM subscriptions
       WHERE user_id = ? AND status = 'active' AND expires_at > NOW()
       ORDER BY expires_at DESC LIMIT 1`,
      [req.user!.sub],
    );
    const subscription = rows[0];

    if (!subscription) {
      res.json({ subscription: null, usedConsultations: 0, remainingConsultations: 0 });
      return;
    }

    const plan = PLANS[subscription.plan_code];

    const [usageRows] = await pool.query<Array<UsageRow>>(
      `SELECT COUNT(*) AS used FROM appointments
       WHERE subscription_id = ?
         AND status IN ('scheduled', 'in_progress', 'completed')`,
      [subscription.id],
    );

    const used = Number(usageRows[0].used);

    res.json({
      subscription: {
        id: subscription.id,
        planCode: subscription.plan_code,
        planName: plan.name,
        amount: Number(subscription.amount),
        startedAt: subscription.started_at,
        expiresAt: subscription.expires_at,
        consultationsQuota: plan.consultationsQuota,
      },
      usedConsultations: used,
      remainingConsultations: Math.max(0, plan.consultationsQuota - used),
    });
  }),
);

export default router;
