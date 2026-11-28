import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import StatusBadge from '../components/StatusBadge';
import type { Appointment } from '../types';

export default function AppointmentsPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const { appointments: loaded } = await api.appointments();
      setAppointments(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить записи');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const cancel = async (id: number) => {
    try {
      await api.cancelAppointment(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отменить запись');
    }
  };

  const start = async (id: number) => {
    try {
      await api.setAppointmentStatus(id, 'in_progress');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось начать прием');
    }
  };

  const finish = async (id: number) => {
    try {
      await api.setAppointmentStatus(id, 'completed');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось завершить прием');
    }
  };

  const isDoctor = user?.role === 'doctor';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">
          {isDoctor ? 'Мои приемы' : 'Мои записи'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isDoctor
            ? 'Записи пациентов на прием. После завершения приема заполните медицинскую карту.'
            : 'Записи на консультации. Подключиться к видеоконсультации можно из карточки записи.'}
        </p>
      </div>

      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {appointments.length === 0 && (
        <p className="card p-6 text-center text-sm text-slate-500">
          Записей пока нет.{' '}
          <Link to="/doctors" className="font-medium text-brand-700 hover:underline">
            Выбрать врача
          </Link>
        </p>
      )}

      <div className="space-y-3">
        {appointments.map((appointment) => (
          <div key={appointment.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-800">
                  {isDoctor ? `Пациент: ${appointment.patient}` : `Врач: ${appointment.doctor}`}
                </div>
                <div className="mt-0.5 text-sm text-slate-600">{appointment.specialty}</div>
                <div className="mt-0.5 text-sm text-slate-500">
                  {new Date(appointment.scheduledAt).toLocaleString('ru-RU')}
                </div>
                {appointment.reason && (
                  <div className="mt-2 text-sm text-slate-600">Причина: {appointment.reason}</div>
                )}
              </div>

              <div className="flex flex-col items-end gap-2">
                <StatusBadge status={appointment.status} />

                <div className="flex flex-wrap justify-end gap-2">
                  {appointment.videoSessionId && appointment.status !== 'cancelled' && (
                    <Link
                      to={`/video/${appointment.videoSessionId}?appointment=${appointment.id}`}
                      className="btn-primary"
                    >
                      Видеоконсультация
                    </Link>
                  )}

                  {!isDoctor && appointment.status === 'scheduled' && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => void cancel(appointment.id)}
                    >
                      Отменить
                    </button>
                  )}

                  {isDoctor && appointment.status === 'scheduled' && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => void start(appointment.id)}
                    >
                      Начать прием
                    </button>
                  )}

                  {isDoctor && appointment.status === 'in_progress' && (
                    <>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void finish(appointment.id)}
                      >
                        Завершить прием
                      </button>
                      <Link
                        to={`/medcard?appointment=${appointment.id}`}
                        className="btn-secondary"
                      >
                        Медкарта
                      </Link>
                    </>
                  )}

                  {appointment.status === 'completed' && (
                    <Link
                      to={`/medcard?appointment=${appointment.id}`}
                      className="btn-secondary"
                    >
                      Медкарта
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
