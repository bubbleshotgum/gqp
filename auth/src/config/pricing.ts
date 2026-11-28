/**
 * Тарифная политика и экономика сервиса телемедицины.
 *
 * ОБОЗНАЧЕНИЯ (по заданию на ВКР):
 *   M99  - цена месячного тарифа;
 *   K99  - цена тарифа на 3 месяца;
 *   P99  - цена тарифа на 6 месяцев;
 *   T99  - цена годового тарифа;
 *   M, K, P, T - длительности тарифов в месяцах,
 *                1 <= M <= K <= P <= T;
 *   N - часовая ставка вознаграждения врача.
 *
 * ЦЕНООБРАЗОВАНИЕ. Цена месячного тарифа линейно зависит от целого
 * параметра M:
 *
 *   M99 = 100 * M + 99,    M99(1) = 199,  M99(2) = 299.
 *
 * Цены остальных тарифов вычисляются цепочкой: каждый следующий тариф
 * кратен предыдущему по длительности, а скидка за срок растет.
 *
 *   K99 = 3 * (M99 + 1) - 101
 *   P99 = 2 * (K99 + 1) - 201
 *   T99 = 2 * (P99 + 1) - 301
 *
 * При M = 1 (длительности 1, 3, 6, 12 месяцев) получается лестница:
 *
 *   1 мес  =  199 руб.  ->  199,00 руб./мес.
 *   3 мес  =  499 руб.  ->  166,33 руб./мес.
 *   6 мес  =  799 руб.  ->  133,17 руб./мес.
 *   12 мес = 1299 руб.  ->  108,25 руб./мес.
 *
 * Цена за месяц строго убывает, что мотивирует переход на longer
 * тарифы, и одновременно удовлетворяет ограничению M < 5.
 *
 * МОДЕЛЬ ВЫРУЧКИ. Выручка платформы складывается из двух компонентов:
 *
 *   1) подписка пациента (S) - доступ к платформе, запись на прием,
 *      единая медицинская карта, чат консультации;
 *   2) плата за консультацию - оплачивается пациентом при записи на
 *      прием к врачу.
 *
 * Такая модель необходима: даже при минимальной квоте в одну консультацию
 * выручка подписки на одну консультацию не превышает 199 руб., поэтому
 * выплату N >= 500 руб./час невозможно профинансировать только
 * подписочной выручкой.
 *
 * ВОЗНАГРАЖДЕНИЕ ВРАЧА. N задается как часовая ставка, а не как плата
 * за консультацию: фактический гонорар пропорционален фактической
 * длительности приема.
 *
 *   N = 2000 руб./час, стандартная длительность консультации 30 мин,
 *   гонорар за одну консультацию = N * 30 / 60 = 1000 руб.
 *
 * Плата пациента за консультацию также нормирована по времени:
 * 3000 руб./час, что при стандартных 30 минутах составляет 1500 руб.
 * Комиссия платформы составляет 1/3 оборота (500 руб. на консультацию
 * стандартной длительности) и сохраняется при любой длительности приема.
 */

export type PlanCode = 'month' | 'quarter' | 'half' | 'year';

export interface SubscriptionPlan {
  code: PlanCode;
  name: string;
  price: number;
  durationMonths: number;
  durationDays: number;
  consultationsQuota: number;
}

/** Параметр M: длительность и ценовой уровень месячного тарифа. */
export const M = 1;
export const K = 3;
export const P = 6;
export const T = 12;

export const M99 = 100 * M + 99;
export const K99 = 3 * (M99 + 1) - 101;
export const P99 = 2 * (K99 + 1) - 201;
export const T99 = 2 * (P99 + 1) - 301;

/** Часовая ставка вознаграждения врача N, руб./час. */
export const DOCTOR_HOURLY_RATE = 2000;

/** Часовая ставка консультации для пациента, руб./час. */
export const PATIENT_CONSULTATION_RATE = 3000;

/** Стандартная длительность консультации, мин. */
export const STANDARD_CONSULTATION_MINUTES = 30;

/** Плата пациента за одну консультацию стандартной длительности, руб. */
export const CONSULTATION_PRICE = Math.round(
  (PATIENT_CONSULTATION_RATE * STANDARD_CONSULTATION_MINUTES) / 60,
);

/** Гонорар врача за одну консультацию стандартной длительности, руб. */
export const DOCTOR_PAYOUT_PER_CONSULTATION = Math.round(
  (DOCTOR_HOURLY_RATE * STANDARD_CONSULTATION_MINUTES) / 60,
);

/** Комиссия платформы с одной консультации стандартной длительности, руб. */
export const PLATFORM_COMMISSION = CONSULTATION_PRICE - DOCTOR_PAYOUT_PER_CONSULTATION;

export const PLANS: Record<PlanCode, SubscriptionPlan> = {
  month: {
    code: 'month',
    name: 'Подписка на 1 месяц',
    price: M99,
    durationMonths: M,
    durationDays: 30,
    consultationsQuota: 2,
  },
  quarter: {
    code: 'quarter',
    name: 'Подписка на 3 месяца',
    price: K99,
    durationMonths: K,
    durationDays: 90,
    consultationsQuota: 6,
  },
  half: {
    code: 'half',
    name: 'Подписка на 6 месяцев',
    price: P99,
    durationMonths: P,
    durationDays: 180,
    consultationsQuota: 12,
  },
  year: {
    code: 'year',
    name: 'Годовая подписка',
    price: T99,
    durationMonths: T,
    durationDays: 365,
    consultationsQuota: 24,
  },
};

export const PLAN_LIST: SubscriptionPlan[] = Object.values(PLANS);

/** Выручка подписки, приходящаяся на один месяц обслуживания. */
export function subscriptionRevenuePerMonth(plan: SubscriptionPlan): number {
  return plan.price / plan.durationMonths;
}

/** Плата пациента за консультацию заданной длительности, руб. */
export function consultationPriceFor(durationMinutes: number): number {
  return Math.round((PATIENT_CONSULTATION_RATE * durationMinutes) / 60);
}

/** Гонорар врача за консультацию заданной длительности, руб. */
export function doctorPayoutFor(durationMinutes: number): number {
  return Math.round((DOCTOR_HOURLY_RATE * durationMinutes) / 60);
}

/**
 * ПАРАМЕТРЫ ЭКОНОМИЧЕСКОЙ МОДЕЛИ.
 * Используются в аналитической главе и в расчетных модулях.
 */

/** Ожидаемое распределение тарифов: преобладают тарифы 1 и 3 месяца. */
export const EXPECTED_PLAN_MIX: Record<PlanCode, number> = {
  month: 0.45,
  quarter: 0.4,
  half: 0.1,
  year: 0.05,
};

/** Доля фактически используемых консультаций от предоставленного лимита. */
export const UTILIZATION_RATE = 0.6;

/** Средняя комиссия платежного шлюза. */
export const ACQUIRING_RATE = 0.028;

/** Постоянные ежемесячные затраты платформы, руб. */
export const FIXED_MONTHLY_COSTS = 142_000;

/** Средняя ежемесячная выручка от подписок на одного подписчика, руб. */
export const ARPU_SUBSCRIPTION_MONTHLY = PLAN_LIST.reduce(
  (sum, plan) => sum + EXPECTED_PLAN_MIX[plan.code] * subscriptionRevenuePerMonth(plan),
  0,
);

/** Число консультаций стандартной длительности на одного подписчика в месяц. */
export const CONSULTATIONS_PER_MONTH = PLANS.month.consultationsQuota * UTILIZATION_RATE;

/** Средняя ежемесячная выручка на одного подписчика, руб. */
export const ARPU_TOTAL_MONTHLY =
  ARPU_SUBSCRIPTION_MONTHLY + CONSULTATIONS_PER_MONTH * CONSULTATION_PRICE;

/** Вклад платформы на одного подписчика в месяц после выплат врачам. */
export const CONTRIBUTION_PER_SUBSCRIBER =
  ARPU_TOTAL_MONTHLY -
  CONSULTATIONS_PER_MONTH * DOCTOR_PAYOUT_PER_CONSULTATION -
  ACQUIRING_RATE * ARPU_TOTAL_MONTHLY;

/** Точка равновесия по числу платящих подписчиков. */
export const BREAK_EVEN_SUBSCRIBERS = Math.ceil(
  FIXED_MONTHLY_COSTS / CONTRIBUTION_PER_SUBSCRIBER,
);

/**
 * Расчет точки равновесия при произвольных значениях параметров.
 * Используется при построении графиков чувствительности.
 */
export function computeBreakEven(options: {
  mix?: Partial<Record<PlanCode, number>>;
  utilization?: number;
  hourlyRate?: number;
  consultationPrice?: number;
  fixedCosts?: number;
}): {
  arpuSubscription: number;
  consultations: number;
  revenue: number;
  payout: number;
  acquiring: number;
  contribution: number;
  breakEven: number;
} {
  const mix = { ...EXPECTED_PLAN_MIX, ...(options.mix ?? {}) };
  const utilization = options.utilization ?? UTILIZATION_RATE;
  const hourlyRate = options.hourlyRate ?? DOCTOR_HOURLY_RATE;
  const consultationPrice = options.consultationPrice ?? CONSULTATION_PRICE;
  const fixedCosts = options.fixedCosts ?? FIXED_MONTHLY_COSTS;

  const arpuSubscription = PLAN_LIST.reduce(
    (sum, plan) => sum + (mix[plan.code] ?? 0) * subscriptionRevenuePerMonth(plan),
    0,
  );
  const consultations = PLANS.month.consultationsQuota * utilization;
  const revenue = arpuSubscription + consultations * consultationPrice;
  const payoutTotal = consultations * ((hourlyRate * STANDARD_CONSULTATION_MINUTES) / 60);
  const acquiring = ACQUIRING_RATE * revenue;
  const contribution = revenue - payoutTotal - acquiring;

  return {
    arpuSubscription,
    consultations,
    revenue,
    payout: payoutTotal,
    acquiring,
    contribution,
    breakEven: Math.ceil(fixedCosts / contribution),
  };
}
