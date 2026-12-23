export const DEFAULT_KHR_RATE = 4100;

export function formatKhr(
  usd: number,
  compact = false,
  rate = DEFAULT_KHR_RATE,
): string {
  const khr = Math.round(usd * rate);
  if (compact && khr >= 1_000_000) {
    return `KHR ${(khr / 1_000_000).toFixed(2)}M`;
  }
  return `KHR ${khr.toLocaleString('en-US')}`;
}

export function formatRiel(usd: number, rate = DEFAULT_KHR_RATE): string {
  return `៛${Math.round(usd * rate).toLocaleString('en-US')}`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatChatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfTarget.getTime()) / 86_400_000,
  );

  if (diffDays === 0) {
    return d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  return formatShortDate(iso);
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const elapsedSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (elapsedSec < 60) return 'Just now';
  const mins = Math.floor(elapsedSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}
