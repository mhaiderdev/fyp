import { cn } from '../../utils/cn';

type NotificationTone = 'success' | 'error' | 'info';

const tones: Record<NotificationTone, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-red-200 bg-red-50 text-red-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
};

export function Notification({
  tone = 'info',
  title,
  message,
}: {
  tone?: NotificationTone;
  title: string;
  message: string;
}) {
  return (
    <div className={cn('rounded-2xl border px-4 py-3 shadow-sm', tones[tone])} role="status">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm opacity-90">{message}</p>
    </div>
  );
}
