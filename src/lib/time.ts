export function nowIso(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString();
}

export function daysAgoIso(days: number, nowMs: number = Date.now()): string {
  return new Date(nowMs - days * 86_400_000).toISOString();
}

export function formatShortTime(iso: string, locale: 'ko' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
