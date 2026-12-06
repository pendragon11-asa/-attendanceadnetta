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

  const normalizedSsid = selectedSsid.trim();
  const registeredWifis = settings.wifiNetworks || [];

  const matchedWifi = registeredWifis.find(
    (w) => w.ssid.trim().toLowerCase() === normalizedSsid.toLowerCase()
  );

  // If no registered Wi-Fi networks exist or selected SSID is not registered, block attendance
  const wifiAuthorized = Boolean(normalizedSsid) && Boolean(matchedWifi);

  let latitude: number | undefined;
  let longitude: number | undefined;
  let distanceMeters = 0;
  let geofenceVerified = false;
  let gpsErrorReason = '';

  if ('geolocation' in navigator) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 6000,
          maximumAge: 10000,
        });
      });
      latitude = Number(pos.coords.latitude.toFixed(6));
      longitude = Number(pos.coords.longitude.toFixed(6));

      const targetLat = matchedWifi ? matchedWifi.latitude : settings.coictLat;
      const targetLng = matchedWifi ? matchedWifi.longitude : settings.coictLng;
      const targetRadius = matchedWifi ? matchedWifi.radiusMeters : settings.maxRadiusMeters;

      distanceMeters = haversineDistanceMeters(latitude, longitude, targetLat, targetLng);
      geofenceVerified = distanceMeters <= targetRadius;
    } catch {
      gpsErrorReason =
        'Device GPS permission is required to verify your distance from the registered Wi-Fi location.';
      geofenceVerified = false;
    }
  } else {
    gpsErrorReason = 'Browser geolocation is not supported on this device.';
  }

  // Strict enforcement: student MUST be connected to a registered Wi-Fi AND inside that Wi-Fi's GPS radius
  const overallVerified = wifiAuthorized && geofenceVerified;

  let summary = '';
  if (registeredWifis.length === 0) {
    summary =
      'No registered campus Wi-Fi networks are configured. Attendance cannot be taken until admin or staff registers a Wi-Fi.';
  } else if (!wifiAuthorized) {
    summary = `Blocked: "${normalizedSsid || 'None'}" is not a registered campus Wi-Fi. Connect to a registered Wi-Fi network first.`;
  } else if (gpsErrorReason) {
    summary = gpsErrorReason;
  } else if (!geofenceVerified && matchedWifi) {
    summary = `GPS location check failed: you are ${distanceMeters}m away from ${matchedWifi.ssid} (${matchedWifi.locationName}), outside its ${matchedWifi.radiusMeters}m radius.`;
  } else if (matchedWifi) {
    const sessionMismatchNote =
      expectedSessionSsid &&
      matchedWifi.ssid.toLowerCase() !== expectedSessionSsid.trim().toLowerCase()
        ? ` (Session recommended: ${expectedSessionSsid})`
        : '';
    summary = `Verified on registered Wi-Fi ${matchedWifi.ssid} (${matchedWifi.locationName}) · GPS ${distanceMeters}m within ${matchedWifi.radiusMeters}m limit.${sessionMismatchNote}`;
  }

  return {
    wifiAuthorized,
    wifiSsid: matchedWifi ? matchedWifi.ssid : normalizedSsid,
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
