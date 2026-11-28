import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { Plan, SubscriptionState } from '../types';

export default function PricingPage() {
  const { user, refreshUser } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [state, setState] = useState<SubscriptionState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    try {
      const [{ plans: loadedPlans }, subscriptionState] = await Promise.all([
        api.plans(),
        api.currentSubscription(),
      ]);
      setPlans(loadedPlans);
      setState(subscriptionState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить тарифы');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const purchase = async (plan: Plan) => {
    setError(null);
    setMessage(null);
    setBusy(plan.code);
    try {
      await api.purchase(plan.code);
      await Promise.all([load(), refreshUser()]);
      setMessage(`Подписка «${plan.name}» оформлена. Оплата ${plan.price} руб. подтверждена.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось оформить подписку');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">Тарифные планы</h1>
        <p className="mt-1 text-sm text-slate-600">
          Доступ к врачам различных профилей открывается после оформления подписки. Оплата
          списывается единовременно за весь срок тарифа.
        </p>
      </div>

      {message && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>
      )}
      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {state?.subscription && (
        <div className="card border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
          Действующая подписка: <strong>{state.subscription.planName}</strong>, оплачено{' '}
          {state.subscription.amount} руб. Осталось консультаций:{' '}
          <strong>{state.remainingConsultations}</strong> из {state.subscription.consultationsQuota}.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <div key={plan.code} className="card flex flex-col p-5">
            <div className="text-sm font-medium text-slate-500">{plan.name}</div>
            <div className="mt-2 text-3xl font-bold text-slate-800">
              {plan.price}
              <span className="text-base font-medium text-slate-500"> руб.</span>
            </div>
            <ul className="mt-4 space-y-1 text-sm text-slate-600">
              <li>Срок действия: {plan.durationMonths} мес.</li>
              <li>Консультаций в тарифе: {plan.consultationsQuota}</li>
              <li>
                Стоимость консультации: {plan.pricePerConsultation} руб. за{' '}
                {plan.consultationDurationMinutes} мин.
              </li>
            </ul>
            <button
              type="button"
              className="btn-primary mt-5 w-full"
              disabled={busy === plan.code || !user}
              onClick={() => void purchase(plan)}
            >
              {busy === plan.code ? 'Обработка...' : 'Оформить'}
            </button>
          </div>
        ))}
      </div>

      <div className="card p-5 text-sm text-slate-600">
        <p className="font-medium text-slate-800">Условия предоставления услуги</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Оплата производится единовременно за полный срок выбранного тарифа.</li>
          <li>Количество консультаций ограничено лимитом тарифа.</li>
          <li>
            Стоимость одной консультации оплачивается отдельно при записи на прием.
          </li>
          <li>Видеоконсультация проводится в браузере, запись не ведется.</li>
          <li>Врач ведет медицинскую карту пациента по установленной форме.</li>
        </ul>
      </div>
    </div>
  );
}
