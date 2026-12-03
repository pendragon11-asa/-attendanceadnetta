import { SystemSettings } from '../types/attendance';

export interface PresenceCheckResult {
  wifiAuthorized: boolean;
  wifiSsid: string;
  connectionType: string;
  downlinkMbps?: number;
  geofenceVerified: boolean;
  distanceMeters: number;
  latitude?: number;
  longitude?: number;
  overallVerified: boolean;
  summary: string;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  downlink?: number;
}

export async function runCampusPresenceCheck(
  settings: SystemSettings,
  selectedSsid: string,
  expectedSessionSsid?: string
): Promise<PresenceCheckResult> {
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const connectionType = nav.connection?.type || nav.connection?.effectiveType || 'wifi';
  const downlinkMbps = nav.connection?.downlink;

  const allowedSet = new Set(settings.allowedSsids.map((s) => s.trim().toLowerCase()));
  const normalizedSsid = selectedSsid.trim();
  const ssidInAllowlist = allowedSet.has(normalizedSsid.toLowerCase());
  const matchesSessionAp =
    !expectedSessionSsid ||
    normalizedSsid.toLowerCase() === expectedSessionSsid.trim().toLowerCase() ||
    ssidInAllowlist;
  const wifiAuthorized = Boolean(normalizedSsid) && ssidInAllowlist && matchesSessionAp;

  // Query live browser geolocation with graceful fallback
  let latitude: number | undefined;
  let longitude: number | undefined;
  let distanceMeters = 0;
  let geofenceVerified = false;

  if ('geolocation' in navigator) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 4500,
          maximumAge: 15000,
        });
      });
      latitude = Number(pos.coords.latitude.toFixed(5));
      longitude = Number(pos.coords.longitude.toFixed(5));
      distanceMeters = haversineDistanceMeters(
        latitude,
        longitude,
        settings.coictLat,
        settings.coictLng
      );
      geofenceVerified = distanceMeters <= settings.maxRadiusMeters;
    } catch {
      // Geolocation declined or unavailable; Wi-Fi AP authorization serves as campus fallback per T2-03 ("on campus Wi-Fi or inside the allowed location")
      distanceMeters = 0;
      geofenceVerified = false;
    }
  }

  // Per PDF T2-03: "student is on campus Wi-Fi or inside the allowed location"
  const overallVerified = wifiAuthorized || geofenceVerified;

  let summary = '';
  if (wifiAuthorized && geofenceVerified) {
    summary = `Verified on ${normalizedSsid} and within CoICT campus geofence (${distanceMeters}m).`;
  } else if (wifiAuthorized) {
    summary =
      latitude !== undefined
        ? `Campus Wi-Fi (${normalizedSsid}) authenticated (GPS offset ${distanceMeters}m from CoICT beacon).`
        : `Campus Wi-Fi (${normalizedSsid}) authenticated for session check-in.`;
  } else if (geofenceVerified) {
    summary = `Campus location verified (${distanceMeters}m from CoICT Kijitonyama).`;
  } else {
    summary = `Presence unverified: connect to an authorized UDSM campus Wi-Fi SSID or enter the ${settings.maxRadiusMeters}m geofence.`;
  }

  return {
    wifiAuthorized,
    wifiSsid: normalizedSsid,
    connectionType,
    downlinkMbps,
    geofenceVerified,
    distanceMeters,
    latitude,
    longitude,
    overallVerified,
    summary,
  };
}
