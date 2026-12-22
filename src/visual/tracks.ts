export const tracks = ['Studio', 'Palette', 'Preview'] as const;
export const duration = 32;

export function formatTime(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}
