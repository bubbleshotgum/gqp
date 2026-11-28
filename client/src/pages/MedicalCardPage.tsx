import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { MedicalRecord } from '../types';

interface FormState {
  complaints: string;
  anamnesis: string;
  objectiveExam: string;
  diagnosisCode: string;
  diagnosisName: string;
  treatmentPlan: string;
  recommendations: string;
  prescriptions: string;
}

const EMPTY_FORM: FormState = {
  complaints: '',
  anamnesis: '',
  objectiveExam: '',
  diagnosisCode: '',
  diagnosisName: '',
  treatmentPlan: '',
  recommendations: '',
  prescriptions: '',
};

function toForm(record: MedicalRecord | null): FormState {
  if (!record) {
    return EMPTY_FORM;
  }
  return {
    complaints: record.complaints ?? '',
    anamnesis: record.anamnesis ?? '',
    objectiveExam: record.objectiveExam ?? '',
    diagnosisCode: record.diagnosisCode ?? '',
    diagnosisName: record.diagnosisName ?? '',
    treatmentPlan: record.treatmentPlan ?? '',
    recommendations: record.recommendations ?? '',
    prescriptions: record.prescriptions ?? '',
  };
}

export default function MedicalCardPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const appointmentId = searchParams.get('appointment');

  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isDoctor = user?.role === 'doctor';

  const load = async () => {
    try {
      if (isDoctor) {
        const { appointments } = await api.appointments();
        const relevant = appointments.filter(
          (appointment) => appointment.status === 'in_progress' || appointment.status === 'completed',
        );
        const loaded: MedicalRecord[] = [];
        for (const appointment of relevant) {
          const { record } = await api.recordByAppointment(appointment.id);
          if (record) {
            loaded.push(record);
          }
        }
        setRecords(loaded);
        if (appointmentId) {
          const { record } = await api.recordByAppointment(Number(appointmentId));
          setForm(toForm(record));
        }
      } else {
        const { records: loaded } = await api.patientRecords();
        setRecords(loaded);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить медицинскую карту');
    }
  };

  useEffect(() => {
    void load();
  }, [appointmentId, isDoctor]);

  const update = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const save = async () => {
    if (!appointmentId) {
      setError('Для сохранения необходимо открыть карту из записи на прием.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.saveMedicalRecord({
        appointmentId: Number(appointmentId),
        ...form,
      });
      setMessage('Медицинская карта сохранена.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить карту');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">Медицинская карта</h1>
        <p className="mt-1 text-sm text-slate-600">
          {isDoctor
            ? 'Форма записи в ЕМК пациента заполняется по итогам консультации.'
            : 'Единая медицинская карта: жалобы, диагнозы, назначения и рекомендации врачей.'}
        </p>
      </div>

      {message && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>
      )}
      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {isDoctor && appointmentId && (
        <div className="card p-6">
          <h2 className="text-base font-semibold text-slate-800">
            Запись по обращению № {appointmentId}
          </h2>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="label" htmlFor="complaints">
                Жалобы пациента
              </label>
              <textarea
                id="complaints"
                className="input h-24"
                value={form.complaints}
                onChange={update('complaints')}
              />
            </div>
            <div>
              <label className="label" htmlFor="anamnesis">
                Анамнез
              </label>
              <textarea
                id="anamnesis"
                className="input h-24"
                value={form.anamnesis}
                onChange={update('anamnesis')}
              />
            </div>
            <div>
              <label className="label" htmlFor="objectiveExam">
                Объективный статус
              </label>
              <textarea
                id="objectiveExam"
                className="input h-24"
                value={form.objectiveExam}
                onChange={update('objectiveExam')}
              />
            </div>
            <div>
              <label className="label" htmlFor="treatmentPlan">
                План лечения
              </label>
              <textarea
                id="treatmentPlan"
                className="input h-24"
                value={form.treatmentPlan}
                onChange={update('treatmentPlan')}
              />
            </div>
            <div>
              <label className="label" htmlFor="diagnosisCode">
                Код диагноза по МКБ-10
              </label>
              <input
                id="diagnosisCode"
                className="input"
                value={form.diagnosisCode}
                onChange={update('diagnosisCode')}
                placeholder="J06.9"
              />
            </div>
            <div>
              <label className="label" htmlFor="diagnosisName">
                Наименование диагноза
              </label>
              <input
                id="diagnosisName"
                className="input"
                value={form.diagnosisName}
                onChange={update('diagnosisName')}
                placeholder="Острая инфекция верхних дыхательных путей неуточненная"
              />
            </div>
            <div>
              <label className="label" htmlFor="prescriptions">
                Назначения
              </label>
              <textarea
                id="prescriptions"
                className="input h-24"
                value={form.prescriptions}
                onChange={update('prescriptions')}
              />
            </div>
            <div>
              <label className="label" htmlFor="recommendations">
                Рекомендации пациенту
              </label>
              <textarea
                id="recommendations"
                className="input h-24"
                value={form.recommendations}
                onChange={update('recommendations')}
              />
            </div>
          </div>

          <button type="button" className="btn-primary mt-5" onClick={() => void save()} disabled={busy}>
            {busy ? 'Сохранение...' : 'Сохранить медицинскую карту'}
          </button>
        </div>
      )}

      <div className="space-y-3">
        {records.length === 0 && (
          <p className="card p-6 text-center text-sm text-slate-500">Записей пока нет.</p>
        )}
        {records.map((record) => (
          <div key={record.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-800">
                  {isDoctor ? `Пациент: ${record.patient}` : `Врач: ${record.doctor}`}
                </div>
                <div className="text-sm text-slate-500">{record.specialty}</div>
              </div>
              <div className="text-xs text-slate-400">
                Обновлено {new Date(record.updatedAt).toLocaleString('ru-RU')}
              </div>
            </div>

            <dl className="mt-3 space-y-2 text-sm">
              {record.complaints && (
                <div>
                  <dt className="font-medium text-slate-700">Жалобы</dt>
                  <dd className="text-slate-600">{record.complaints}</dd>
                </div>
              )}
              {record.anamnesis && (
                <div>
                  <dt className="font-medium text-slate-700">Анамнез</dt>
                  <dd className="text-slate-600">{record.anamnesis}</dd>
                </div>
              )}
              {record.objectiveExam && (
                <div>
                  <dt className="font-medium text-slate-700">Объективный статус</dt>
                  <dd className="text-slate-600">{record.objectiveExam}</dd>
                </div>
              )}
              {(record.diagnosisCode || record.diagnosisName) && (
                <div>
                  <dt className="font-medium text-slate-700">Диагноз</dt>
                  <dd className="text-slate-600">
                    {record.diagnosisCode ? `${record.diagnosisCode} ` : ''}
                    {record.diagnosisName}
                  </dd>
                </div>
              )}
              {record.treatmentPlan && (
                <div>
                  <dt className="font-medium text-slate-700">План лечения</dt>
                  <dd className="text-slate-600">{record.treatmentPlan}</dd>
                </div>
              )}
              {record.prescriptions && (
                <div>
                  <dt className="font-medium text-slate-700">Назначения</dt>
                  <dd className="text-slate-600">{record.prescriptions}</dd>
                </div>
              )}
              {record.recommendations && (
                <div>
                  <dt className="font-medium text-slate-700">Рекомендации</dt>
                  <dd className="text-slate-600">{record.recommendations}</dd>
                </div>
              )}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
