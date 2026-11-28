import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const patientLinks = [
  { to: '/', label: 'Главная', end: true },
  { to: '/doctors', label: 'Врачи' },
  { to: '/appointments', label: 'Мои записи' },
  { to: '/medcard', label: 'Медкарта' },
  { to: '/pricing', label: 'Подписка' },
];

const doctorLinks = [
  { to: '/', label: 'Главная', end: true },
  { to: '/appointments', label: 'Мои приемы' },
  { to: '/medcard', label: 'Медкарты' },
  { to: '/earnings', label: 'Доход' },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const links = user?.role === 'doctor' ? doctorLinks : patientLinks;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-lg font-bold text-white">
              Т
            </span>
            <span className="text-lg font-semibold text-slate-800">Телемедицина</span>
          </Link>

          {user && (
            <nav className="hidden items-center gap-1 md:flex">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="hidden text-right sm:block">
                  <div className="text-sm font-medium text-slate-800">
                    {user.lastName} {user.firstName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {user.role === 'doctor' ? 'Врач' : 'Пациент'}
                  </div>
                </div>
                <button type="button" className="btn-secondary" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <Link to="/login" className="btn-primary">
                Войти
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 text-xs text-slate-500">
          Учебный проект ВКР. Сервис телемедицины, НИУ МЭИ, ИнЭИ, кафедра БИТ.
        </div>
      </footer>
    </div>
  );
}
