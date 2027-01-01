/**
 * Railent Geo Utilities — Pure Haversine distance & GPS watchPosition helper.
 */
(function (global) {
  'use strict';

  const EARTH_RADIUS_KM = 6371;

  function toRadians(deg) {
    return (deg * Math.PI) / 180;
  }

  /**
   * Pure Haversine distance in kilometers between two lat/lng points.
   */
  function haversineKm(lat1, lng1, lat2, lng2) {
    if (
      typeof lat1 !== 'number' ||
      typeof lng1 !== 'number' ||
      typeof lat2 !== 'number' ||
      typeof lng2 !== 'number'
    ) {
      return Infinity;
    }

    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_KM * c;
  }

  /**
   * Maps a live GPS coordinate onto the ordered train route:
   * - Computes Haversine distance to every station
   * - Estimates current km along the route by interpolating between the two closest consecutive stations
   */
  function evaluateRoutePosition(lat, lng, stations) {
    if (!stations || stations.length === 0) {
      return { estimatedKm: 0, nearestStation: null, nearestDistanceKm: Infinity, distancesByCode: {} };
    }

    const distancesByCode = {};
    let nearestIdx = 0;
    let nearestDist = Infinity;

    stations.forEach((st, idx) => {
      const dist = haversineKm(lat, lng, st.lat, st.lng);
      distancesByCode[st.code] = dist;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = idx;
      }
    });

    const nearestStation = stations[nearestIdx];
    let estimatedKm = nearestStation.km;

    // Interpolate along adjacent segment for smooth pin positioning
    const prev = stations[nearestIdx - 1];
    const next = stations[nearestIdx + 1];

    if (prev && next) {
      const dPrev = distancesByCode[prev.code];
      const dNext = distancesByCode[next.code];
      if (dPrev < dNext) {
        const segLen = Math.max(1, nearestStation.km - prev.km);
        const ratio = dPrev / Math.max(0.001, dPrev + nearestDist);
        estimatedKm = prev.km + segLen * Math.min(1, Math.max(0, ratio));
      } else {
        const segLen = Math.max(1, next.km - nearestStation.km);
        const ratio = nearestDist / Math.max(0.001, nearestDist + dNext);
        estimatedKm = nearestStation.km + segLen * Math.min(1, Math.max(0, ratio));
      }
    } else if (next) {
      const dNext = distancesByCode[next.code];
      const segLen = Math.max(1, next.km - nearestStation.km);
      const ratio = nearestDist / Math.max(0.001, nearestDist + dNext);
      estimatedKm = nearestStation.km + segLen * Math.min(1, Math.max(0, ratio));
    } else if (prev) {
      const dPrev = distancesByCode[prev.code];
      const segLen = Math.max(1, nearestStation.km - prev.km);
      const ratio = dPrev / Math.max(0.001, dPrev + nearestDist);
      estimatedKm = prev.km + segLen * Math.min(1, Math.max(0, ratio));
    }

    return {
      estimatedKm,
      nearestStation,
      nearestDistanceKm: nearestDist,
      distancesByCode
    };
  }

  /**
   * Starts navigator.geolocation.watchPosition with sensible railway defaults.
   * Returns a watchId (or null if Geolocation API is unavailable).
   */
  function startGeoWatcher(onPosition, onError) {
    if (!('geolocation' in navigator)) {
      if (typeof onError === 'function') {
        onError(new Error('Geolocation is not supported in this browser.'));
      }
      return null;
    }

    return navigator.geolocation.watchPosition(
      (pos) => {
        if (typeof onPosition === 'function') {
          onPosition({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp
          });
        }
      },
      (err) => {
        if (typeof onError === 'function') {
          onError(err);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 12000
      }
    );
  }

  function stopGeoWatcher(watchId) {
    if (watchId !== null && watchId !== undefined && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchId);
    }
  }

  global.RailentGeo = {
    haversineKm,
    evaluateRoutePosition,
    startGeoWatcher,
    stopGeoWatcher
  };
})(window);
