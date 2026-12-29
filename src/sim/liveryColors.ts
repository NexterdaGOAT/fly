import { LIVERIES, type LiveryId } from './progression';

export function getLiveryPaintHex(liveryId: LiveryId | string | undefined): number {
  const found = LIVERIES.find((l) => l.id === liveryId);
  return found ? found.accentHex : 0x0284c7;
}

export function sanitizePaintHex(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const clamped = Math.max(0, Math.min(0xffffff, Math.floor(raw)));
  return clamped;
}

export function darkenHex(hex: number, factor = 0.55): number {
  const r = Math.max(0, Math.min(255, Math.floor(((hex >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.floor(((hex >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.floor((hex & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}

export function lightenHex(hex: number, factor = 0.42): number {
  const r0 = (hex >> 16) & 0xff;
  const g0 = (hex >> 8) & 0xff;
  const b0 = hex & 0xff;
  const r = Math.max(0, Math.min(255, Math.floor(r0 + (255 - r0) * factor)));
  const g = Math.max(0, Math.min(255, Math.floor(g0 + (255 - g0) * factor)));
  const b = Math.max(0, Math.min(255, Math.floor(b0 + (255 - b0) * factor)));
  return (r << 16) | (g << 8) | b;
}

export function toCssHex(hex: number): string {
  return `#${Math.max(0, Math.min(0xffffff, Math.floor(hex))).toString(16).padStart(6, '0')}`;
}
