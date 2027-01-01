export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const s = Math.floor(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const ss = String(sec).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

/** Whole seconds from a minutes box and a seconds box (0–59). Null when either is not digits or both are empty. */
export function clockPartsToSec(minutes: string, seconds: string): number | null {
  const m = minutes.trim();
  const s = seconds.trim();
  if (m === '' && s === '') return null;
  if (!/^\d*$/.test(m) || !/^\d{0,2}$/.test(s)) return null;
  const secPart = s === '' ? 0 : Number(s);
  if (secPart > 59) return null;
  return (m === '' ? 0 : Number(m)) * 60 + secPart;
}

export function secToClockParts(totalSec: number): { minutes: string; seconds: string } {
  const s = Math.max(0, Math.floor(totalSec));
  return { minutes: String(Math.floor(s / 60)), seconds: String(s % 60).padStart(2, '0') };
}
