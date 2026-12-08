import { environment } from '../../../environments/environment';

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/images/services/airport-vip.jpg': 'assets/menu/airport.jpg',
  '/images/services/hourly-chauffeur.jpg': 'assets/menu/business-hourly.jpg',
  '/images/categories/airport-transfer.jpg': 'assets/menu/airport-pickup.jpg',
  '/images/categories/corporate-travel.jpg': 'assets/menu/city-to-city.jpg',
  '/images/categories/special-events.jpg': 'assets/menu/events-parties.jpg'
};

export function resolveMediaUrl(url: string | null | undefined, baseUrl = environment.baseUrl): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (LEGACY_ASSET_MAP[lower]) {
    return LEGACY_ASSET_MAP[lower];
  }

  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('assets/')
  ) {
    return trimmed;
  }

  if (lower.startsWith('/assets/')) {
    return trimmed.slice(1);
  }

  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${normalizedBase}${normalizedPath}`;
}
