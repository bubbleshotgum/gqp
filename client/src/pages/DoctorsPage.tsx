import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { Doctor, Specialty } from '../types';

function buildSlots(): string[] {
  const slots: string[] = [];
  const now = new Date();
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
    for (const hour of [9, 10, 11, 13, 14, 15, 16, 17]) {
      const slot = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0);
      if (slot.getTime() > now.getTime()) {
        slots.push(slot.toISOString());
      }
    }
  }
  return slots;
}

export default function DoctorsPage() {
  const { user, refreshUser } = useAuth();
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [activeSpecialty, setActiveSpecialty] = useState<string>('');
  const [selected, setSelected] = useState<Doctor | null>(null);
  const [slots] = useState<string[]>(buildSlots);
  const [slot, setSlot] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [consultationRate, setConsultationRate] = useState(0);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const { specialties: loaded } = await api.specialties();
        setSpecialties(loaded);
        const { doctors: loadedDoctors } = await api.doctors();
        setDoctors(loadedDoctors);

        const { plans } = await api.plans();
        const base = plans[0];
        if (base) {
          setConsultationRate(
            (base.pricePerConsultation / base.consultationDurationMinutes) * 60,
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить справочник врачей');
      }
    };
    void load();
  }, []);

  const consultationCost = (minutes: number): number =>
    Math.round((consultationRate * minutes) / 60);

  const filtered = useMemo(
    () => (activeSpecialty ? doctors.filter((d) => d.specialty.code === activeSpecialty) : doctors),
    [doctors, activeSpecialty],
  );

  const openBooking = (doctor: Doctor) => {
    setSelected(doctor);
    setSlot(slots[0] ?? '');
    setDurationMinutes(30);
    setReason('');
    setError(null);
    setMessage(null);
  };

  const book = async () => {
    if (!selected) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.createAppointment({
        doctorId: selected.id,
        scheduledAt: slot,
        reason: reason.trim() || undefined,
        durationMinutes,
      });
      setMessage(
        `Запись к врачу ${selected.lastName} ${selected.firstName} создана на ${new Date(slot).toLocaleString('ru-RU')}`,
      );
      setSelected(null);
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать запись');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">Врачи</h1>
        <p className="mt-1 text-sm text-slate-600">
          Выберите профиль, чтобы отфильтровать список. Запись доступна при действующей подписке.
        </p>
      </div>

      {message && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>
      )}
      {error && !selected && (
        <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`badge cursor-pointer ${activeSpecialty === '' ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-700'}`}
          onClick={() => setActiveSpecialty('')}
        >
          Все профили
        </button>
        {specialties.map((specialty) => (
          <button
            key={specialty.code}
            type="button"
            className={`badge cursor-pointer ${
              activeSpecialty === specialty.code
                ? 'bg-brand-600 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}
            onClick={() => setActiveSpecialty(specialty.code)}
          >
            {specialty.name} ({specialty.doctorsCount})
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((doctor) => (
          <div key={doctor.id} className="card p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-base font-semibold text-slate-800">
                  {doctor.lastName} {doctor.firstName}
                </div>
                <div className="text-sm text-brand-700">{doctor.specialty.name}</div>
              </div>
              {doctor.rating !== null && (
                <div className="badge bg-amber-100 text-amber-800">
                  Рейтинг {doctor.rating} ({doctor.reviewsCount})
                </div>
              )}
            </div>

            <dl className="mt-3 space-y-1 text-sm text-slate-600">
              <div>
                <dt className="inline font-medium text-slate-700">Должность: </dt>
                <dd className="inline">{doctor.position}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-slate-700">Стаж: </dt>
                <dd className="inline">{doctor.experienceYears} лет</dd>
              </div>
            </dl>

            {doctor.about && <p className="mt-3 text-sm text-slate-600">{doctor.about}</p>}

            {user?.role === 'patient' && (
              <button type="button" className="btn-primary mt-4" onClick={() => openBooking(doctor)}>
                Записаться на прием
              </button>
            )}
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <p className="card p-6 text-center text-sm text-slate-500">
          По выбранному профилю врачи не найдены.
        </p>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="card w-full max-w-lg p-6">
            <h2 className="text-lg font-semibold text-slate-800">
              Запись: {selected.lastName} {selected.firstName}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{selected.specialty.name}</p>

            <div className="mt-4">
              <label className="label" htmlFor="slot">
                Дата и время приема
              </label>
              <select
                id="slot"
                className="input"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
              >
                {slots.map((value) => (
                  <option key={value} value={value}>
                    {new Date(value).toLocaleString('ru-RU', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="duration">
                Длительность консультации
              </label>
              <select
                id="duration"
                className="input"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              >
                {[30, 45, 60].map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} мин. - {consultationCost(minutes)} руб.
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="reason">
                Причина обращения
              </label>
              <textarea
                id="reason"
                className="input h-24"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Кратко опишите жалобы"
              />
            </div>

            {error && (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelected(null)}
                disabled={busy}
              >
                Отмена
              </button>
              <button type="button" className="btn-primary" onClick={() => void book()} disabled={busy}>
                {busy ? 'Создание записи...' : 'Подтвердить запись'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
