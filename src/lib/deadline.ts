import { ReportSettings } from '../types';

export type DeadlineLevel = 'normal' | 'urgent' | 'overdue';

export interface DeadlineStatus {
  iso: string;
  ms: number;
  warningHours: number;
  formatted: string;
  message: string;
  msLeft: number;
  remainingLabel: string;
  level: DeadlineLevel;
}

export function parseDeadlineMs(iso?: string): number | null {
  const raw = (iso || '').trim();
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function formatDeadlineVi(iso?: string): string {
  const ms = parseDeadlineMs(iso);
  if (ms === null) return '';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} ngày ${dd}/${mo}/${yyyy}`;
}

export function formatDurationRemainingVi(msLeft: number): string {
  if (msLeft <= 0) return 'đã quá hạn';
  const totalMinutes = Math.floor(msLeft / 60000);
  if (totalMinutes < 1) return 'dưới 1 phút';
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) {
    return hours > 0 ? `${days} ngày ${hours} giờ` : `${days} ngày`;
  }
  if (hours > 0) {
    return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
  }
  return `${mins} phút`;
}

export function getDeadlineStatus(
  settings: Pick<
    ReportSettings,
    'examDeadlineIso' | 'examDeadlineWarningHours' | 'examDeadlineMessage'
  >,
  nowMs: number
): DeadlineStatus | null {
  const ms = parseDeadlineMs(settings.examDeadlineIso);
  if (ms === null) return null;
  const rawWarn = Number(settings.examDeadlineWarningHours);
  const warningHours =
    Number.isFinite(rawWarn) && rawWarn >= 1 ? Math.min(720, Math.round(rawWarn)) : 24;
  const msLeft = ms - nowMs;
  const level: DeadlineLevel =
    msLeft <= 0 ? 'overdue' : msLeft <= warningHours * 3600000 ? 'urgent' : 'normal';

  return {
    iso: (settings.examDeadlineIso || '').trim(),
    ms,
    warningHours,
    formatted: formatDeadlineVi(settings.examDeadlineIso),
    message: (settings.examDeadlineMessage || '').trim(),
    msLeft,
    remainingLabel: formatDurationRemainingVi(msLeft),
    level,
  };
}
