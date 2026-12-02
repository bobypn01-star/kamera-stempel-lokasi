import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { distanceM, geocodeToText, nearestTemplate } from './format';
import type { AppSettings, LocationTemplate, StampData } from './types';

export type GpsStatus = 'searching' | 'ready' | 'denied' | 'off';

export interface LiveLocation {
  status: GpsStatus;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  placeName: string | null;
  address: string | null;
  geocoding: boolean;
}

const INITIAL: LiveLocation = {
  status: 'searching',
  lat: null,
  lng: null,
  accuracy: null,
  placeName: null,
  address: null,
  geocoding: false,
};

/**
 * Pantau lokasi GPS secara realtime dan lakukan reverse geocoding
 * (memakai geocoder bawaan Android/iOS — gratis, tanpa API key).
 * Geocoding diulang hanya jika berpindah > 30 m, maksimal tiap 10 detik.
 */
export function useLiveLocation(active: boolean): LiveLocation {
  const [loc, setLoc] = useState<LiveLocation>(INITIAL);
  const lastGeo = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const geocodingRef = useRef(false);

  useEffect(() => {
    if (!active) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    const geocode = async (lat: number, lng: number) => {
      const prev = lastGeo.current;
      const moved = !prev || distanceM(prev.lat, prev.lng, lat, lng) > 30;
      const stale = !prev || Date.now() - prev.at > 10000;
      if (geocodingRef.current || !moved || !stale) return;
      geocodingRef.current = true;
      setLoc((l) => ({ ...l, geocoding: true }));
      try {
        const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        lastGeo.current = { lat, lng, at: Date.now() };
        if (!cancelled && g) setLoc((l) => ({ ...l, ...geocodeToText(g), geocoding: false }));
        else if (!cancelled) setLoc((l) => ({ ...l, geocoding: false }));
      } catch {
        // Offline / geocoder gagal: pertahankan alamat terakhir, coba lagi nanti.
        if (!cancelled) setLoc((l) => ({ ...l, geocoding: false }));
      } finally {
        geocodingRef.current = false;
      }
    };

    (async () => {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        const req = await Location.requestForegroundPermissionsAsync();
        if (!req.granted) {
          if (!cancelled) setLoc((l) => ({ ...l, status: 'denied' }));
          return;
        }
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        if (!cancelled) setLoc((l) => ({ ...l, status: 'off' }));
      }
      // Posisi terakhir yang diketahui agar overlay cepat terisi.
      const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 }).catch(() => null);
      if (last && !cancelled) {
        setLoc((l) => ({
          ...l,
          lat: last.coords.latitude,
          lng: last.coords.longitude,
          accuracy: last.coords.accuracy ?? null,
        }));
        geocode(last.coords.latitude, last.coords.longitude);
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 5 },
        (p) => {
          if (cancelled) return;
          setLoc((l) => ({
            ...l,
            status: 'ready',
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: p.coords.accuracy ?? null,
          }));
          geocode(p.coords.latitude, p.coords.longitude);
        },
      );
      if (cancelled) sub.remove();
    })().catch(() => {
      if (!cancelled) setLoc((l) => ({ ...l, status: 'off' }));
    });

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active]);

  return loc;
}

/** Tentukan isi stempel dari mode lokasi, template, dan GPS. */
export function resolveStamp(
  settings: AppSettings,
  templates: LocationTemplate[],
  live: LiveLocation,
  now: Date,
): StampData & { matchedTemplate: LocationTemplate | null } {
  const base = { date: now, lat: live.lat, lng: live.lng };
  const active = templates.find((t) => t.id === settings.activeTemplateId) ?? null;

  if (settings.locationMode === 'template' && active) {
    return { ...base, placeName: active.name, address: active.address, source: 'template', matchedTemplate: active };
  }
  if (settings.locationMode === 'auto' && live.lat != null && live.lng != null) {
    const near = nearestTemplate(templates, live.lat, live.lng, settings.autoMatchRadiusM);
    if (near) {
      return {
        ...base,
        placeName: near.template.name,
        address: near.template.address,
        source: 'template',
        matchedTemplate: near.template,
      };
    }
  }
  if (live.placeName || live.address) {
    return { ...base, placeName: live.placeName, address: live.address, source: 'gps', matchedTemplate: null };
  }
  return { ...base, placeName: null, address: null, source: 'none', matchedTemplate: null };
}
