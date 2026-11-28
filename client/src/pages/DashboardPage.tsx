import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { SubscriptionState } from '../types';

export default function DashboardPage() {
  const { user, refreshUser } = useAuth();
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setSubscription(await api.currentSubscription());
      } catch {
        setSubscription(null);
      }
    };
    void load();
  }, []);

  if (!user) {
    return (
      <div className="card p-8 text-center">
        <h1 className="text-xl font-semibold text-slate-800">Сервис телемедицины</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
          Онлайн-консультации с врачами различных профилей, ведение медицинской карты и
          видеоконсультации в браузере. Войдите или зарегистрируйтесь, чтобы начать.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/login" className="btn-primary">
            Войти
          </Link>
          <Link to="/register" className="btn-secondary">
            Регистрация
          </Link>
        </div>
      </div>
    );
  }

  const hasSubscription = subscription !== null && subscription.subscription !== null;

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <h1 className="text-xl font-semibold text-slate-800">
          Здравствуйте, {user.firstName} {user.lastName}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {user.role === 'doctor'
            ? 'Режим врача: приемы, медицинские карты пациентов и начисления.'
            : 'Режим пациента: подписка, запись на прием и видеоконсультации.'}
        </p>
      </div>

      {user.role === 'patient' && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card p-5">
            <div className="text-sm text-slate-500">Подписка</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">
              {hasSubscription ? subscription!.subscription!.planName : 'Не оформлена'}
            </div>
            {hasSubscription && (
              <div className="mt-1 text-xs text-slate-500">
                Действует до {new Date(subscription!.subscription!.expiresAt).toLocaleDateString('ru-RU')}
              </div>
            )}
            <Link to="/pricing" className="btn-secondary mt-4 w-full">
              {hasSubscription ? 'Продлить' : 'Оформить подписку'}
            </Link>
          </div>

          <div className="card p-5">
            <div className="text-sm text-slate-500">Остаток консультаций</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">
              {hasSubscription ? subscription!.remainingConsultations : 0}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {hasSubscription
                ? `Использовано ${subscription!.usedConsultations} из ${subscription!.subscription!.consultationsQuota}`
                : 'Требуется действующая подписка'}
            </div>
            <Link to="/doctors" className="btn-secondary mt-4 w-full">
              Выбрать врача
            </Link>
          </div>

          <div className="card p-5">
            <div className="text-sm text-slate-500">Медицинская карта</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">ЕМК</div>
            <div className="mt-1 text-xs text-slate-500">
              Все обращения и записи врачей собраны в единой карте.
            </div>
            <Link to="/medcard" className="btn-secondary mt-4 w-full">
              Открыть карту
            </Link>
          </div>
        </div>
      )}

      {user.role === 'doctor' && (
        <div className="grid gap-4 md:grid-cols-3">
          <Link to="/appointments" className="card p-5 transition-shadow hover:shadow-md">
            <div className="text-sm text-slate-500">Приемы</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">Расписание приемов</div>
            <div className="mt-1 text-xs text-slate-500">
              Начать прием, заполнить медицинскую карту.
            </div>
          </Link>
          <Link to="/medcard" className="card p-5 transition-shadow hover:shadow-md">
            <div className="text-sm text-slate-500">Медкарты</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">Карты пациентов</div>
            <div className="mt-1 text-xs text-slate-500">
              Жалобы, анамнез, диагноз по МКБ-10, назначения.
            </div>
          </Link>
          <Link to="/earnings" className="card p-5 transition-shadow hover:shadow-md">
            <div className="text-sm text-slate-500">Доход</div>
            <div className="mt-1 text-lg font-semibold text-slate-800">Начисления</div>
            <div className="mt-1 text-xs text-slate-500">Гонорар за проведенные консультации.</div>
          </Link>
        </div>
      )}

      <button type="button" className="text-xs text-slate-400 hover:text-slate-600" onClick={() => void refreshUser()}>
        Обновить данные профиля
      </button>
    </div>
  );
}
