import { api } from './api';
import { Address } from '../types';

export interface ResolvedLocation {
  label: string;
  title: string;
  line1: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  formatted_address: string;
  lat: number | null;
  lng: number | null;
  provider?: string;
}

export interface LocationSearchResult {
  title: string;
  subtitle: string;
  line1: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  formatted_address: string;
  lat: number | null;
  lng: number | null;
}

const RAW_GPS_PATTERN = /^gps\s*\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)$/i;
const COORD_EXTRACT_PATTERN = /(-?\d{1,3}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/;

/**
 * Returns true if the string exposes raw GPS coordinates instead of a human-readable address.
 */
export function isRawGpsString(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return RAW_GPS_PATTERN.test(trimmed) || /^-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}$/.test(trimmed);
}

/**
 * Extracts lat/lng from a legacy "GPS (lat, lng)" string so we can silently migrate it once.
 */
export function extractCoordsFromLegacyString(
  value: string
): { lat: number; lng: number } | null {
  const m = value.match(COORD_EXTRACT_PATTERN);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * Never lets raw coordinates leak into customer-facing text.
 */
export function sanitizeDisplayAddress(value: string | null | undefined): string {
  if (!value || isRawGpsString(value)) return 'Select your delivery location';
  return value.trim();
}

export function formatSavedAddress(addr: Pick<Address, 'line1' | 'area' | 'city' | 'pincode'>): string {
  const parts: string[] = [];
  for (const part of [addr.line1, addr.area, addr.city]) {
    const clean = (part || '').trim();
    if (clean && !parts.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      parts.push(clean);
    }
  }
  const base = parts.join(', ');
  const pin = (addr.pincode || '').trim();
  if (pin && base && !base.includes(pin)) return `${base} – ${pin}`;
  return base || 'Saved delivery address';
}

export async function reverseGeocode(lat: number, lng: number): Promise<ResolvedLocation> {
  return api.get<ResolvedLocation>(
    `/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
  );
}

export async function searchLocations(query: string): Promise<LocationSearchResult[]> {
  if (query.trim().length < 2) return [];
  return api.get<LocationSearchResult[]>(`/location/search?q=${encodeURIComponent(query.trim())}`);
}

