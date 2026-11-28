const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Запланирован',
  in_progress: 'Идет прием',
  completed: 'Завершен',
  cancelled: 'Отменен',
  no_show: 'Пациент не пришел',
};

const STATUS_STYLES: Record<string, string> = {
  scheduled: 'bg-amber-100 text-amber-800',
  in_progress: 'bg-brand-100 text-brand-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-slate-200 text-slate-700',
  no_show: 'bg-rose-100 text-rose-800',
};

export default function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge ${STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700'}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
