import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { Specialty } from '../types';

type Role = 'patient' | 'doctor';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [role, setRole] = useState<Role>('patient');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    passwordConfirm: '',
    specialtyCode: '',
    experienceYears: '0',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const { specialties: loaded } = await api.specialties();
        setSpecialties(loaded);
        setForm((prev) => ({
          ...prev,
          specialtyCode: prev.specialtyCode || (loaded[0]?.code ?? ''),
        }));
      } catch {
        /* справочник не критичен для регистрации пациента */
      }
    };
    void load();
  }, []);

  const update = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.password !== form.passwordConfirm) {
      setError('Пароли не совпадают');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        password: form.password,
        passwordConfirm: form.passwordConfirm,
        ...(role === 'doctor'
          ? {
              role,
              specialtyCode: form.specialtyCode,
              experienceYears: Number(form.experienceYears),
            }
          : {}),
      });
      navigate(role === 'doctor' ? '/appointments' : '/pricing');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить регистрацию');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <div className="card p-6">
        <h1 className="text-xl font-semibold text-slate-800">Регистрация</h1>
        <p className="mt-1 text-sm text-slate-500">
          Выберите роль. Пациент оформляет подписку, чтобы записываться на прием. Врач
          получает доступ к расписанию приемов и медицинским картам пациентов.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <fieldset>
            <legend className="label">Я</legend>
            <div className="grid grid-cols-2 gap-3">
              {(['patient', 'doctor'] as Role[]).map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    role === value
                      ? 'border-brand-500 bg-brand-50 text-brand-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={value}
                    checked={role === value}
                    onChange={() => setRole(value)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  {value === 'patient' ? 'Я пациент' : 'Я врач'}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="firstName">
                Имя
              </label>
              <input
                id="firstName"
                className="input"
                value={form.firstName}
                onChange={update('firstName')}
                required
                autoComplete="given-name"
              />
            </div>
            <div>
              <label className="label" htmlFor="lastName">
                Фамилия
              </label>
              <input
                id="lastName"
                className="input"
                value={form.lastName}
                onChange={update('lastName')}
                required
                autoComplete="family-name"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="email">
              Адрес электронной почты
            </label>
            <input
              id="email"
              type="email"
              className="input"
              value={form.email}
              onChange={update('email')}
              required
              autoComplete="email"
            />
          </div>

          {role === 'doctor' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="specialtyCode">
                  Профиль специализации
                </label>
                <select
                  id="specialtyCode"
                  className="input"
                  value={form.specialtyCode}
                  onChange={update('specialtyCode')}
                  required
                >
                  {specialties.map((specialty) => (
                    <option key={specialty.code} value={specialty.code}>
                      {specialty.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="experienceYears">
                  Стаж работы, лет
                </label>
                <input
                  id="experienceYears"
                  type="number"
                  className="input"
                  value={form.experienceYears}
                  onChange={update('experienceYears')}
                  min={0}
                  max={70}
                  step={1}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="label" htmlFor="password">
              Пароль
            </label>
            <input
              id="password"
              type="password"
              className="input"
              value={form.password}
              onChange={update('password')}
              required
              minLength={8}
              autoComplete="new-password"
            />
            <p className="mt-1 text-xs text-slate-500">
              Не менее 8 символов, строчные и прописные буквы, цифры.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="passwordConfirm">
              Подтверждение пароля
            </label>
            <input
              id="passwordConfirm"
              type="password"
              className="input"
              value={form.passwordConfirm}
              onChange={update('passwordConfirm')}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? 'Выполняется регистрация...' : 'Зарегистрироваться'}
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-600">
          Уже зарегистрированы?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Войти
          </Link>
        </p>
      </div>
    </div>
  );
}
