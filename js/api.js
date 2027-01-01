/**
 * Railent Loko API Client — Live status, facts, localStorage caching, delay parsing, and offline fallback.
 */
(function (global) {
  'use strict';

  const BASE_URL = 'https://lokox.devh.in/api/v1/train';
  const POLL_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes (within 2-5 min guideline)
  const STATUS_CACHE_PREFIX = 'railent_loko_status_';
  const FACTS_CACHE_PREFIX = 'railent_loko_facts_';

  function formatDateYYYYMMDD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Overnight Date Rule:
   * Loko requires the date the train ORIGINATED from its source station (e.g. SDAH at 22:15),
   * even after midnight on Day 2.
   */
  function getOriginDateYYYYMMDD(originDepHHMM = '22:15', now = new Date()) {
    const parts = String(originDepHHMM).split(':');
    const depHour = parseInt(parts[0], 10);
    const currentHour = now.getHours();

    const originDate = new Date(now);
    // For late-evening overnight trains (e.g., 22:15), during 00:00–13:59 the active train started yesterday.
    if (!Number.isNaN(depHour) && depHour >= 18 && currentHour < 14) {
      originDate.setDate(originDate.getDate() - 1);
    }
    return formatDateYYYYMMDD(originDate);
  }

  function readCache(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeCache(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Ignore quota / privacy mode errors
    }
  }

  function addMinutesToHHMM(hhmm, delayMins) {
    if (!hhmm || hhmm === 'Origin' || hhmm === 'Destination' || !Number.isFinite(delayMins)) {
      return null;
    }
    const match = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    const h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const total = (((h * 60 + m + Math.round(delayMins)) % 1440) + 1440) % 1440;
    const newH = String(Math.floor(total / 60)).padStart(2, '0');
    const newM = String(total % 60).padStart(2, '0');
    return `${newH}:${newM}`;
  }

  function parseDelayMinutes(rawVal) {
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      return Math.max(0, Math.round(rawVal));
    }
    if (typeof rawVal === 'string') {
      const lower = rawVal.toLowerCase();
      if (lower.includes('right time') || lower.includes('on time')) return 0;
      let total = 0;
      const hrMatch = lower.match(/(\d+)\s*(?:hr|hrs|h)/);
      const minMatch = lower.match(/(\d+)\s*(?:min|mins|m)/);
      if (hrMatch) total += parseInt(hrMatch[1], 10) * 60;
      if (minMatch) total += parseInt(minMatch[1], 10);
      if (hrMatch || minMatch) return total;
      const plain = parseInt(rawVal, 10);
      if (!Number.isNaN(plain)) return Math.max(0, plain);
    }
    return null;
  }

  /**
   * Normalizes Loko live/status responses across possible field conventions.
   */
  function normalizeLiveStatus(rawPayload) {
    const root = (rawPayload && rawPayload.data) ? rawPayload.data : (rawPayload || {});
    const stationEntries =
      root.route ||
      root.stations ||
      root.stops ||
      root.station_statuses ||
      [];

    const byStationCode = {};
    let inferredDelay = parseDelayMinutes(
      root.delay_minutes ??
      root.delayMinutes ??
      root.late_minutes ??
      root.delay ??
      root.status_delay
    );

    let inferredCurrentCode = null;
    if (Array.isArray(stationEntries)) {
      stationEntries.forEach((entry) => {
        const code = (
          entry.station_code ||
          entry.code ||
          entry.stationCode ||
          ''
        ).toUpperCase().trim();
        if (!code) return;

        const stDelay = parseDelayMinutes(
          entry.delay_arrival ??
          entry.delay_departure ??
          entry.delay_minutes ??
          entry.delay ??
          entry.late_minutes
        );
        if (inferredDelay === null && stDelay !== null) {
          inferredDelay = stDelay;
        }

        const hasCrossed = Boolean(
          entry.has_crossed ||
          entry.crossed ||
          entry.departed ||
          entry.actual_arrival ||
          entry.actual_departure
        );
        if (entry.is_current || entry.current || hasCrossed) {
          inferredCurrentCode = code;
        }

        byStationCode[code] = {
          code,
          delayMinutes: stDelay,
          expectedArrival: entry.expected_arrival || entry.actual_arrival || entry.eta || null,
          expectedDeparture: entry.expected_departure || entry.actual_departure || entry.etd || null,
          platform: entry.platform || entry.expected_platform || null,
          hasCrossed
        };
      });
    }

    const currentStationCode = (
      root.current_station_code ||
      (root.current_station && (root.current_station.code || root.current_station.station_code)) ||
      root.current_station ||
      root.last_station_code ||
      inferredCurrentCode ||
      null
    );

    const rawDist =
      root.distance_covered ??
      root.distance_from_source ??
      root.current_km;

    return {
      delayMinutes: inferredDelay !== null ? inferredDelay : 0,
      statusMessage: root.status || root.message || root.running_status || '',
      currentStationCode: typeof currentStationCode === 'string' ? currentStationCode.toUpperCase() : null,
      distanceCoveredKm: typeof rawDist === 'number' && Number.isFinite(rawDist) ? rawDist : null,
      byStationCode,
      raw: rawPayload
    };
  }

  /**
   * POST https://lokox.devh.in/api/v1/train/live/status
   * Respects 3-minute polling cache and falls back cleanly when offline or errored.
   */
  async function fetchLiveStatus(trainNumber, startDateYYYYMMDD, options = {}) {
    const cacheKey = `${STATUS_CACHE_PREFIX}${trainNumber}_${startDateYYYYMMDD}`;
    const cached = readCache(cacheKey);
    const now = Date.now();

    if (cached && !options.force && now - cached.cachedAt < POLL_COOLDOWN_MS) {
      return {
        ok: true,
        fromCache: true,
        offlineFallback: !navigator.onLine,
        cachedAt: cached.cachedAt,
        parsed: cached.parsed
      };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (cached) {
        return {
          ok: false,
          fromCache: true,
          offlineFallback: true,
          cachedAt: cached.cachedAt,
          parsed: cached.parsed,
          error: 'Offline — showing cached status'
        };
      }
      return {
        ok: false,
        fromCache: false,
        offlineFallback: true,
        cachedAt: null,
        parsed: null,
        error: 'Offline with no cached status'
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(`${BASE_URL}/live/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          train_number: String(trainNumber),
          date: String(startDateYYYYMMDD)
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();
      const parsed = normalizeLiveStatus(json);
      const record = { cachedAt: now, parsed };
      writeCache(cacheKey, record);

      return {
        ok: true,
        fromCache: false,
        offlineFallback: false,
        cachedAt: now,
        parsed
      };
    } catch (err) {
      if (cached) {
        return {
          ok: false,
          fromCache: true,
          offlineFallback: true,
          cachedAt: cached.cachedAt,
          parsed: cached.parsed,
          error: err.message || 'Network error'
        };
      }
      return {
        ok: false,
        fromCache: false,
        offlineFallback: true,
        cachedAt: null,
        parsed: null,
        error: err.message || 'Network error'
      };
    }
  }

  /**
   * GET https://lokox.devh.in/api/v1/train/${trainNumber}/facts
   */
  async function fetchTrainFacts(trainNumber) {
    const cacheKey = `${FACTS_CACHE_PREFIX}${trainNumber}`;
    const cached = readCache(cacheKey);

    if (cached && Date.now() - cached.cachedAt < 24 * 60 * 60 * 1000) {
      return { ok: true, fromCache: true, facts: cached.facts };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(`${BASE_URL}/${encodeURIComponent(trainNumber)}/facts`, {
        method: 'GET',
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();
      const payload = json && json.data ? json.data : json;
      const factsList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload && payload.facts)
        ? payload.facts
        : payload && typeof payload === 'object'
        ? [payload.fact || payload.summary || payload.description].filter(Boolean)
        : [];

      writeCache(cacheKey, { cachedAt: Date.now(), facts: factsList });
      return { ok: true, fromCache: false, facts: factsList };
    } catch (_) {
      return {
        ok: false,
        fromCache: Boolean(cached),
        facts: cached ? cached.facts : []
      };
    }
  }

  function formatMinutesAgo(timestampMs) {
    if (!timestampMs) return 'just now';
    const diffMin = Math.max(0, Math.floor((Date.now() - timestampMs) / 60000));
    if (diffMin === 0) return 'just now';
    if (diffMin === 1) return '1 min ago';
    return `${diffMin} min ago`;
  }

  global.RailentAPI = {
    getOriginDateYYYYMMDD,
    fetchLiveStatus,
    fetchTrainFacts,
    addMinutesToHHMM,
    formatMinutesAgo
  };
})(window);
