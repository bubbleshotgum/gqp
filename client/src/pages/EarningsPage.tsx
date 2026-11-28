import { useEffect, useState } from 'react';
import { api } from '../api/client';

interface Payout {
  amount: number;
  planCode: string;
  createdAt: string;
  patient: string;
  specialty: string;
}

export default function EarningsPage() {
  const [total, setTotal] = useState(0);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api.earnings();
        setTotal(data.totalEarnings);
        setPayouts(data.payouts);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить начисления');
      }
    };
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">Начисления врача</h1>
        <p className="mt-1 text-sm text-slate-600">
          Гонорар за каждую завершенную консультацию начисляется автоматически.
        </p>
      </div>

      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="card p-5">
        <div className="text-sm text-slate-500">Всего начислено</div>
        <div className="mt-1 text-3xl font-bold text-slate-800">
          {total.toFixed(2)}
          <span className="text-base font-medium text-slate-500"> руб.</span>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Дата</th>
              <th className="px-4 py-3">Пациент</th>
              <th className="px-4 py-3">Профиль</th>
              <th className="px-4 py-3">Тариф</th>
              <th className="px-4 py-3 text-right">Сумма, руб.</th>
            </tr>
          </thead>
          <tbody>
            {payouts.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Начислений пока нет.
                </td>
              </tr>
            )}
            {payouts.map((payout, index) => (
              <tr key={index} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-3 text-slate-600">
                  {new Date(payout.createdAt).toLocaleString('ru-RU')}
                </td>
                <td className="px-4 py-3 text-slate-800">{payout.patient}</td>
                <td className="px-4 py-3 text-slate-600">{payout.specialty}</td>
                <td className="px-4 py-3 text-slate-600">{payout.planCode}</td>
                <td className="px-4 py-3 text-right font-medium text-slate-800">
                  {payout.amount.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
