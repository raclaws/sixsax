export const DEFAULT_PROJECT_ICON_POOL = [
  'box',
  'folder',
  'layers',
  'target',
  'rocket',
  'compass',
  'briefcase',
  'sparkles',
] as const;

export function pickRandomDefaultProjectIcon(): string {
  const idx = Math.floor(Math.random() * DEFAULT_PROJECT_ICON_POOL.length);
  return DEFAULT_PROJECT_ICON_POOL[idx] ?? 'box';
}

export function getFallbackProjectIcon(seed?: string): string {
  if (!seed) return DEFAULT_PROJECT_ICON_POOL[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return DEFAULT_PROJECT_ICON_POOL[hash % DEFAULT_PROJECT_ICON_POOL.length];
}
