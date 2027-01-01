/**
 * Railent Main Controller
 * Handles routing, timeline rendering, simulator & Auto-Cruise, Live Loko API + GPS,
 * delay UI, approaching trivia modal, passport stamps, and localStorage persistence.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'railent_state_v1';
  const TRIVIA_RADIUS_KM = 20;
  const STAMP_RADIUS_KM = 2;
  const XP_PER_REWARD = 100;

  const { TRAINS, QUICK_TRAIN_IDS, getOrderedStations } = window.RailentData;
  const { evaluateRoutePosition, startGeoWatcher, stopGeoWatcher } = window.RailentGeo;
  const {
    getOriginDateYYYYMMDD,
    fetchLiveStatus,
    fetchTrainFacts,
    addMinutesToHHMM,
    formatMinutesAgo
  } = window.RailentAPI;

  // ==========================
  // STATE & PERSISTENCE
  // ==========================
  const defaultState = {
    currentView: 'home', // 'home' | 'route' | 'passport' | 'play'
    homeMode: 'demo',    // 'demo' | 'express'
    activeTrainId: '12343',
    trackingMode: 'sim', // 'sim' | 'internet' | 'gps'
    simKm: 0,
    xp: 0,
    unlockedStamps: {}, // { [trainId]: { [stationCode]: timestamp } }
    answeredTrivia: {}, // { [trainId]: { [stationCode]: { selectedIndex, isCorrect } } }
    originDate: getOriginDateYYYYMMDD('22:15')
  };

  let state = loadState();
  let isAutoCruising = false;
  let autoCruiseTimer = null;
  let geoWatchId = null;
  let livePollTimer = null;
  let toastTimer = null;

  // Ephemeral live-session state (not persisted as active progress)
  let liveData = {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    status: null, // normalized Loko live status
    cachedAt: null,
    offlineFallback: false,
    error: null,
    facts: [],
    gpsPosition: null,
    gpsEval: null,
    gpsError: null
  };

  let activeTriviaStationCode = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      let trackingMode = parsed.trackingMode || 'sim';
      if (trackingMode === 'simulator') trackingMode = 'sim';
      if (trackingMode === 'live') trackingMode = 'internet';
      if (!['sim', 'internet', 'gps'].includes(trackingMode)) trackingMode = 'sim';

      return {
        ...defaultState,
        ...parsed,
        trackingMode,
        unlockedStamps: parsed.unlockedStamps || {},
        answeredTrivia: parsed.answeredTrivia || {}
      };
    } catch (_) {
      return { ...defaultState };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  // ==========================
  // DOM REFERENCES
  // ==========================
  const els = {
    views: {
      home: document.getElementById('view-home'),
      route: document.getElementById('view-route'),
      passport: document.getElementById('view-passport'),
      play: document.getElementById('view-play')
    },
    navTabs: document.querySelectorAll('.nav-tab'),
    navPassportBadge: document.getElementById('nav-passport-badge'),

    // Toast
    toast: document.getElementById('stamp-toast'),
    toastIcon: document.getElementById('toast-icon'),
    toastTitle: document.getElementById('toast-title'),
    toastSubtitle: document.getElementById('toast-subtitle'),

    // Home
    homeModeExpress: document.getElementById('home-mode-express'),
    homeModeDemo: document.getElementById('home-mode-demo'),
    fromSelect: document.getElementById('from-station-select'),
    toSelect: document.getElementById('to-station-select'),
    fromCodePill: document.getElementById('from-code-pill'),
    toCodePill: document.getElementById('to-code-pill'),
    swapBtn: document.getElementById('swap-stations-btn'),
    trackTrainBtn: document.getElementById('track-train-btn'),
    simulateCta: document.getElementById('simulate-journey-cta'),
    quickTrainsList: document.getElementById('quick-trains-list'),

    // Route Header & Live Bar
    backToHomeBtn: document.getElementById('back-to-home-btn'),
    routeTrainBadge: document.getElementById('route-train-badge'),
    xpHeaderPill: document.getElementById('xp-header-pill'),
    routeNextStation: document.getElementById('route-next-station'),
    statusModePill: document.getElementById('status-mode-pill'),
    delayStatusPill: document.getElementById('delay-status-pill'),
    btnModeSim: document.getElementById('btn-mode-sim'),
    btnModeInternet: document.getElementById('btn-mode-internet'),
    btnModeGps: document.getElementById('btn-mode-gps'),
    liveMetaBar: document.getElementById('live-meta-bar'),
    liveSyncLabel: document.getElementById('live-sync-label'),
    gpsBadge: document.getElementById('gps-badge'),
    originDateInput: document.getElementById('origin-date-input'),
    refreshLiveBtn: document.getElementById('refresh-live-btn'),
    routeFactTicker: document.getElementById('route-fact-ticker'),

    // Approaching Banner & Timeline
    approachingBanner: document.getElementById('approaching-banner'),
    approachingStationText: document.getElementById('approaching-station-text'),
    approachingTriviaBtn: document.getElementById('approaching-trivia-btn'),
    timelineList: document.getElementById('timeline-list'),

    // Simulator Dock
    simulatorDock: document.getElementById('simulator-dock'),
    simReadout: document.getElementById('sim-readout'),
    simSlider: document.getElementById('sim-slider'),
    autoCruiseBtn: document.getElementById('auto-cruise-btn'),
    cruiseIcon: document.getElementById('cruise-icon'),
    cruiseLabel: document.getElementById('cruise-label'),
    resetJourneyBtn: document.getElementById('reset-journey-btn'),

    // Passport
    passportTrainSub: document.getElementById('passport-train-sub'),
    passportCountText: document.getElementById('passport-count-text'),
    passportXpText: document.getElementById('passport-xp-text'),
    passportProgressFill: document.getElementById('passport-progress-fill'),
    passportGrid: document.getElementById('passport-grid'),

    // Play
    playTrainLabel: document.getElementById('play-train-label'),
    playXpBadge: document.getElementById('play-xp-badge'),
    playTriviaStatus: document.getElementById('play-trivia-status'),
    playLaunchTriviaBtn: document.getElementById('play-launch-trivia-btn'),
    playStampCountPill: document.getElementById('play-stamp-count-pill'),
    playOpenPassportBtn: document.getElementById('play-open-passport-btn'),

    // Trivia Modal
    triviaModal: document.getElementById('trivia-modal'),
    triviaCloseBtn: document.getElementById('trivia-close-btn'),
    triviaStationCode: document.getElementById('trivia-station-code'),
    triviaStationDist: document.getElementById('trivia-station-dist'),
    triviaModalTitle: document.getElementById('trivia-modal-title'),
    triviaStationTagline: document.getElementById('trivia-station-tagline'),
    triviaQuestionText: document.getElementById('trivia-question-text'),
    triviaOptions: document.getElementById('trivia-options'),
    triviaFeedback: document.getElementById('trivia-feedback'),
    triviaResultBanner: document.getElementById('trivia-result-banner'),
    triviaFactBlurb: document.getElementById('trivia-fact-blurb'),
    triviaDoneBtn: document.getElementById('trivia-done-btn')
  };

  // ==========================
  // HELPERS
  // ==========================
  function getActiveTrain() {
    return TRAINS[state.activeTrainId] || TRAINS['12343'];
  }

  function getActiveStations() {
    return getOrderedStations(getActiveTrain().number);
  }

  function getTrainStamps() {
    const id = getActiveTrain().number;
    if (!state.unlockedStamps[id]) state.unlockedStamps[id] = {};
    return state.unlockedStamps[id];
  }

  function getTrainTrivia() {
    const id = getActiveTrain().number;
    if (!state.answeredTrivia[id]) state.answeredTrivia[id] = {};
    return state.answeredTrivia[id];
  }

  function getEffectiveKm() {
    const train = getActiveTrain();
    if (state.trackingMode === 'gps') {
      if (liveData.gpsEval && Number.isFinite(liveData.gpsEval.estimatedKm)) {
        return Math.min(train.totalKm, Math.max(0, liveData.gpsEval.estimatedKm));
      }
      if (liveData.status && typeof liveData.status.distanceCoveredKm === 'number') {
        return Math.min(train.totalKm, Math.max(0, liveData.status.distanceCoveredKm));
      }
      if (liveData.status && liveData.status.currentStationCode) {
        const st = train.stationsByCode[liveData.status.currentStationCode];
        if (st) return st.km;
      }
      return 0;
    }

    if (state.trackingMode === 'internet') {
      if (liveData.status && typeof liveData.status.distanceCoveredKm === 'number') {
        return Math.min(train.totalKm, Math.max(0, liveData.status.distanceCoveredKm));
      }
      if (liveData.status && liveData.status.currentStationCode) {
        const st = train.stationsByCode[liveData.status.currentStationCode];
        if (st) return st.km;
      }
      return 0;
    }

    return Math.min(train.totalKm, Math.max(0, state.simKm));
  }

  function getDistanceToStationKm(station) {
    if (
      state.trackingMode === 'gps' &&
      liveData.gpsEval &&
      liveData.gpsEval.distancesByCode &&
      Number.isFinite(liveData.gpsEval.distancesByCode[station.code])
    ) {
      return liveData.gpsEval.distancesByCode[station.code];
    }
    return Math.abs(station.km - getEffectiveKm());
  }

  /**
   * Returns any approaching station within 20 km (halt or pass-through) in Sim or GPS mode.
   * Disabled in Internet Mode so user's home location never auto-triggers geofenced trivia.
   */
  function getApproachingStation() {
    if (state.trackingMode === 'internet') {
      return null;
    }

    const stations = getActiveStations();
    const triviaMap = getTrainTrivia();
    const currentKm = getEffectiveKm();

    // 1. Live GPS Haversine check (<= 20 km)
    if (state.trackingMode === 'gps' && liveData.gpsEval) {
      const within20 = stations
        .map((st) => ({ station: st, dist: liveData.gpsEval.distancesByCode[st.code] }))
        .filter((item) => Number.isFinite(item.dist) && item.dist <= TRIVIA_RADIUS_KM)
        .sort((a, b) => a.dist - b.dist);

      const unanswered = within20.find((item) => !triviaMap[item.station.code]);
      if (unanswered) return unanswered;
      return null;
    }

    // 2. Simulator route-km check (<= 20 km ahead, or just passed within 2 km)
    const candidates = stations
      .map((st) => ({
        station: st,
        aheadKm: st.km - currentKm,
        dist: Math.abs(st.km - currentKm)
      }))
      .filter((item) => item.aheadKm <= TRIVIA_RADIUS_KM && item.aheadKm >= -STAMP_RADIUS_KM)
      .filter((item) => !triviaMap[item.station.code])
      .sort((a, b) => a.dist - b.dist);

    return candidates[0] || null;
  }

  /**
   * Returns the train's current or next station along the route (used for manual trivia in Internet mode).
   */
  function getCurrentOrNextStation() {
    const stations = getActiveStations();
    const currentKm = getEffectiveKm();
    if (state.trackingMode === 'internet' && liveData.status && liveData.status.currentStationCode) {
      const idx = stations.findIndex((st) => st.code === liveData.status.currentStationCode);
      if (idx >= 0) {
        return stations[idx + 1] || stations[idx];
      }
    }
    return stations.find((st) => st.km > currentKm + 0.5) || stations[stations.length - 1];
  }

  function showToast(title, subtitle, icon = '🎫') {
    els.toastIcon.textContent = icon;
    els.toastTitle.textContent = title;
    els.toastSubtitle.textContent = subtitle;
    els.toast.classList.remove('hidden');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 3600);
  }

  // ==========================
  // GEOFENCE CHECKS (<= 2 KM STAMP UNLOCK)
  // ==========================
  function checkGeofenceStampUnlocks() {
    // Never auto-unlock stamps from user's home location in Internet-only mode
    if (state.trackingMode === 'internet') return;

    const stations = getActiveStations();
    const stamps = getTrainStamps();
    let newlyUnlocked = [];

    stations.forEach((st) => {
      if (stamps[st.code]) return;
      const distKm = getDistanceToStationKm(st);
      if (distKm <= STAMP_RADIUS_KM) {
        stamps[st.code] = Date.now();
        state.xp += XP_PER_REWARD;
        newlyUnlocked.push(st);
      }
    });

    if (newlyUnlocked.length > 0) {
      saveState();
      const latest = newlyUnlocked[newlyUnlocked.length - 1];
      showToast(
        `Stamp Unlocked: ${latest.name} (${latest.code})`,
        `${latest.badgeTitle} · +${XP_PER_REWARD * newlyUnlocked.length} XP`,
        '🛂'
      );
    }
  }

  // ==========================
  // NAVIGATION & VIEW SWITCHING
  // ==========================
  function navigateTo(viewName) {
    state.currentView = viewName;
    saveState();

    Object.entries(els.views).forEach(([key, node]) => {
      node.classList.toggle('active', key === viewName);
    });

    els.navTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.tab === viewName);
    });

    if (viewName === 'route') {
      renderRouteView();
    } else if (viewName === 'passport') {
      renderPassportView();
    } else if (viewName === 'play') {
      renderPlayView();
    } else if (viewName === 'home') {
      renderHomeView();
    }
  }

  // ==========================
  // HOME / SEARCH VIEW
  // ==========================
  function populateStationDropdowns() {
    const train = getActiveTrain();
    const stations = getOrderedStations(train.number);

    const prevFrom = els.fromSelect.value;
    const prevTo = els.toSelect.value;

    els.fromSelect.innerHTML = '';
    els.toSelect.innerHTML = '';

    stations.forEach((st) => {
      const opt1 = document.createElement('option');
      opt1.value = st.code;
      opt1.textContent = `${st.name} (${st.km} km)`;
      els.fromSelect.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = st.code;
      opt2.textContent = `${st.name} (${st.km} km)`;
      els.toSelect.appendChild(opt2);
    });

    els.fromSelect.value = train.stationsByCode[prevFrom] ? prevFrom : train.originCode;
    els.toSelect.value = train.stationsByCode[prevTo] ? prevTo : train.destCode;
    syncHomeCodePills();
  }

  function syncHomeCodePills() {
    els.fromCodePill.textContent = els.fromSelect.value || 'SDAH';
    els.toCodePill.textContent = els.toSelect.value || 'HDB';
  }

  function renderQuickTrains() {
    els.quickTrainsList.innerHTML = '';
    QUICK_TRAIN_IDS.forEach((id) => {
      const train = TRAINS[id];
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `quick-train-row${state.activeTrainId === id ? ' is-selected' : ''}`;
      row.innerHTML = `
        <div class="qt-left">
          <span class="qt-num mono">${train.number}</span>
          <div class="qt-meta">
            <div class="qt-name">${train.name}</div>
            <div class="qt-route mono">${train.shortRoute} · ${train.totalKm} km</div>
          </div>
        </div>
        <span class="qt-arrow">›</span>
      `;
      row.addEventListener('click', () => {
        selectTrain(id, state.homeMode === 'express' ? 'internet' : 'sim');
        navigateTo('route');
      });
      els.quickTrainsList.appendChild(row);
    });
  }

  function renderHomeView() {
    els.homeModeExpress.classList.toggle('active', state.homeMode === 'express');
    els.homeModeDemo.classList.toggle('active', state.homeMode === 'demo');
    populateStationDropdowns();
    renderQuickTrains();
  }

  function selectTrain(trainNumber, preferredMode) {
    if (!TRAINS[trainNumber]) return;
    const changed = state.activeTrainId !== trainNumber;
    state.activeTrainId = trainNumber;

    const train = getActiveTrain();
    if (changed) {
      stopAutoCruise();
      state.simKm = 0;
      state.originDate = getOriginDateYYYYMMDD(train.originDep);
      liveData.status = null;
      liveData.cachedAt = null;
      liveData.facts = [];
    }

    if (preferredMode) {
      setTrackingMode(preferredMode, { skipRender: true });
    }
    saveState();
    populateStationDropdowns();
    els.fromSelect.value = train.originCode;
    els.toSelect.value = train.destCode;
    syncHomeCodePills();
  }

  // ==========================
  // ROUTE VIEW & TIMELINE
  // ==========================
  function updateHeaderXPAndNavBadges() {
    const train = getActiveTrain();
    const stations = getActiveStations();
    const stampsCount = Object.keys(getTrainStamps()).length;

    els.xpHeaderPill.textContent = `⚡ ${state.xp} XP`;
    if (stampsCount > 0) {
      els.navPassportBadge.textContent = String(stampsCount);
      els.navPassportBadge.classList.remove('hidden');
    } else {
      els.navPassportBadge.classList.add('hidden');
    }

    els.routeTrainBadge.textContent = `${train.number} · ${train.name}`;
    els.playStampCountPill.textContent = `${stampsCount} / ${stations.length}`;
  }

  function renderRouteHeader() {
    const train = getActiveTrain();
    const stations = getActiveStations();
    const currentKm = getEffectiveKm();

    updateHeaderXPAndNavBadges();

    // Next / current station readout
    const nextStation = stations.find((st) => st.km > currentKm + 0.5);
    if (nextStation) {
      const rem = Math.max(0, Math.round(nextStation.km - currentKm));
      els.routeNextStation.innerHTML = `Next: <strong>${nextStation.code}</strong> (${nextStation.name}) · ${rem} km ahead`;
    } else {
      const last = stations[stations.length - 1];
      els.routeNextStation.innerHTML = `Arrived at <strong>${last.code}</strong> (${last.name}) · ${train.totalKm} km`;
    }

    // Mode toggle & status pills
    const mode = state.trackingMode; // 'sim' | 'internet' | 'gps'
    const isSim = mode === 'sim';
    const isInternet = mode === 'internet';
    const isGps = mode === 'gps';
    const isLokoActive = isInternet || isGps;

    els.btnModeSim.classList.toggle('active', isSim);
    els.btnModeInternet.classList.toggle('active', isInternet);
    els.btnModeGps.classList.toggle('active', isGps);
    els.liveMetaBar.classList.toggle('hidden', isSim);
    els.simulatorDock.classList.toggle('hidden', !isSim);

    if (isSim) {
      els.statusModePill.className = 'status-pill status-sim';
      els.statusModePill.textContent = '● Simulator Mode';
      els.delayStatusPill.classList.add('hidden');
    } else {
      const offline = !liveData.isOnline || liveData.offlineFallback;

      if (isGps) {
        els.statusModePill.className = 'status-pill status-live';
        els.statusModePill.textContent = '● Live GPS';
      } else if (offline) {
        els.statusModePill.className = 'status-pill status-offline';
        els.statusModePill.textContent = '● Offline';
      } else {
        els.statusModePill.className = 'status-pill status-internet';
        els.statusModePill.textContent = '● Internet Live';
      }

      // Delay Pill (shown in both Internet and GPS modes)
      const delayMin = liveData.status ? liveData.status.delayMinutes : null;
      if (delayMin !== null && delayMin !== undefined) {
        els.delayStatusPill.classList.remove('hidden', 'delay-ontime', 'delay-minor', 'delay-major');
        if (delayMin <= 0) {
          els.delayStatusPill.classList.add('delay-ontime');
          els.delayStatusPill.textContent = 'On Time';
        } else if (delayMin < 30) {
          els.delayStatusPill.classList.add('delay-minor');
          els.delayStatusPill.textContent = `Delayed by ${delayMin} min`;
        } else {
          els.delayStatusPill.classList.add('delay-major');
          els.delayStatusPill.textContent = `Delayed by ${delayMin} min`;
        }
      } else {
        els.delayStatusPill.classList.add('hidden');
      }

      // Sync & GPS / No-GPS sub-text
      if (liveData.cachedAt) {
        els.liveSyncLabel.textContent = `Last updated ${formatMinutesAgo(liveData.cachedAt)}`;
      } else if (liveData.error) {
        els.liveSyncLabel.textContent = liveData.error;
      } else {
        els.liveSyncLabel.textContent = 'Syncing with Loko…';
      }

      if (isInternet) {
        els.gpsBadge.textContent = 'Tracking via Loko API · No GPS';
      } else if (liveData.gpsPosition && liveData.gpsEval) {
        els.gpsBadge.textContent = `GPS: ±${Math.round(liveData.gpsPosition.accuracy || 0)}m · ${liveData.gpsEval.nearestStation.code} (${liveData.gpsEval.nearestDistanceKm.toFixed(1)} km)`;
      } else if (liveData.gpsError) {
        els.gpsBadge.textContent = 'GPS: Permission/Signal unavailable';
      } else {
        els.gpsBadge.textContent = 'GPS: Locating…';
      }

      els.originDateInput.value = state.originDate;
    }

    // Fact ticker
    if (liveData.facts && liveData.facts.length > 0) {
      els.routeFactTicker.textContent = String(liveData.facts[0]);
    } else if (isLokoActive && liveData.status && liveData.status.statusMessage) {
      els.routeFactTicker.textContent = liveData.status.statusMessage;
    } else {
      els.routeFactTicker.textContent = 'Distance-driven trivia & stamps (delay-proof)';
    }

    // Approaching banner
    const approaching = getApproachingStation();
    if (approaching) {
      els.approachingBanner.classList.remove('hidden');
      const dLabel = approaching.dist < 1 ? 'At station' : `${approaching.dist.toFixed(1)} km away`;
      els.approachingStationText.textContent = `${approaching.station.code} · ${approaching.station.name} (${dLabel})`;
      els.approachingTriviaBtn.dataset.code = approaching.station.code;
    } else {
      els.approachingBanner.classList.add('hidden');
    }

    // Simulator readout
    const pct = train.totalKm > 0 ? Math.round((state.simKm / train.totalKm) * 100) : 0;
    els.simSlider.value = String((state.simKm / Math.max(1, train.totalKm)) * 100);
    els.simReadout.textContent = `${Math.round(state.simKm)} km / ${train.totalKm} km (${pct}%)`;
  }

  function buildTimingHtml(label, scheduledTime, expectedOverride, globalDelayMin) {
    if (scheduledTime === 'Origin' || scheduledTime === 'Destination') {
      return `<span class="time-block"><span class="time-label">${label}</span> <span class="time-val mono">${scheduledTime}</span></span>`;
    }

    const isLive = state.trackingMode === 'internet' || state.trackingMode === 'gps';
    const hasDelay = isLive && (expectedOverride || (globalDelayMin && globalDelayMin > 0));
    if (!hasDelay) {
      return `<span class="time-block"><span class="time-label">${label}</span> <span class="time-val mono">${scheduledTime}</span></span>`;
    }

    const eta = expectedOverride || addMinutesToHHMM(scheduledTime, globalDelayMin);
    if (!eta || eta === scheduledTime) {
      return `<span class="time-block"><span class="time-label">${label}</span> <span class="time-val mono">${scheduledTime}</span></span>`;
    }

    const majorCls = globalDelayMin >= 30 ? ' is-major' : '';
    return `
      <span class="time-block">
        <span class="time-label">${label}</span>
        <span class="time-strike mono">${scheduledTime}</span>
        <span>→</span>
        <span class="time-eta mono${majorCls}">${eta} Exp</span>
      </span>
    `;
  }

  function renderTimeline() {
    const stations = getActiveStations();
    const stamps = getTrainStamps();
    const triviaMap = getTrainTrivia();
    const currentKm = getEffectiveKm();
    const isInternet = state.trackingMode === 'internet';
    const isGps = state.trackingMode === 'gps';
    const manualStation = isInternet ? getCurrentOrNextStation() : null;
    const liveByCode = (liveData.status && liveData.status.byStationCode) || {};
    const globalDelay = (liveData.status && liveData.status.delayMinutes) || 0;

    els.timelineList.innerHTML = `
      <div class="timeline-track-bg"></div>
      <div id="timeline-track-fill" class="timeline-track-fill" style="height: 0px;"></div>
      <div id="train-pin-marker" class="train-pin-marker" title="Current train position">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2l2-2h4l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-4-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-6H6V6h5v5zm2 0V6h5v5h-5zm3.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/>
        </svg>
      </div>
    `;

    stations.forEach((st) => {
      const distKm = getDistanceToStationKm(st);
      const isPassed = currentKm >= st.km;
      const isApproaching =
        !isInternet &&
        !triviaMap[st.code] &&
        (isGps && liveData.gpsEval
          ? distKm <= TRIVIA_RADIUS_KM
          : st.km - currentKm <= TRIVIA_RADIUS_KM && st.km - currentKm >= -STAMP_RADIUS_KM);
      const isManualTarget =
        isInternet &&
        manualStation &&
        manualStation.code === st.code &&
        !triviaMap[st.code];

      const isStamped = Boolean(stamps[st.code]);
      const isTriviaDone = Boolean(triviaMap[st.code]);

      const row = document.createElement('article');
      row.className = [
        'station-row',
        st.isHalt ? 'is-halt' : 'is-passthrough',
        isPassed ? 'is-passed' : '',
        isApproaching ? 'is-approaching' : ''
      ]
        .filter(Boolean)
        .join(' ');
      row.dataset.code = st.code;
      row.dataset.km = String(st.km);

      const liveSt = liveByCode[st.code] || {};
      const stDelay = typeof liveSt.delayMinutes === 'number' ? liveSt.delayMinutes : globalDelay;

      // Platform badge ONLY on isHalt: true stations
      const rightBadgeHtml = st.isHalt
        ? `<span class="platform-badge mono">PF ${liveSt.platform || st.platform || '—'}</span>`
        : '';

      const passThroughBadgeHtml = !st.isHalt
        ? `<span class="passthrough-badge">Passing Through · No Halt</span>`
        : '';

      const timingsHtml = st.isHalt
        ? `
          <div class="station-timings-row">
            <div class="timing-pair">
              ${buildTimingHtml('Arr', st.arrival, liveSt.expectedArrival, stDelay)}
              ${buildTimingHtml('Dep', st.departure, liveSt.expectedDeparture, stDelay)}
            </div>
            <span class="day-badge mono">Day ${st.haltDay}</span>
          </div>
        `
        : `
          <div class="station-timings-row">
            <div class="timing-pair">
              ${buildTimingHtml('Pass', st.arrival, liveSt.expectedArrival, stDelay)}
            </div>
            <span class="day-badge mono">Day ${st.haltDay}</span>
          </div>
        `;

      const triviaBtnHtml = isApproaching
        ? `<button type="button" class="btn-inline-trivia" data-trivia-code="${st.code}">Play Trivia</button>`
        : isManualTarget
        ? `<button type="button" class="btn-manual-trivia" data-trivia-code="${st.code}">Play Trivia</button>`
        : '';

      const statusChipsHtml = `
        <div class="station-actions-row">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${isStamped ? '<span class="stamp-mini-pill">✓ Stamp Inked</span>' : ''}
            ${isTriviaDone ? '<span class="trivia-done-pill">✓ Trivia Done</span>' : ''}
          </div>
          ${triviaBtnHtml}
        </div>
      `;

      row.innerHTML = `
        <div class="station-km-col mono">
          <span>${st.km} km</span>
        </div>
        <div class="station-node-col">
          <span class="${st.isHalt ? 'node-halt' : 'node-passthrough'}"></span>
        </div>
        <div class="station-card">
          <div class="station-card-top">
            <div class="station-name-group">
              <span class="code-pill mono">${st.code}</span>
              <span class="station-name">${st.name}</span>
            </div>
            ${rightBadgeHtml}
          </div>
          ${passThroughBadgeHtml}
          ${timingsHtml}
          <div class="station-tagline">${st.tagline}</div>
          ${(isStamped || isTriviaDone || isApproaching || isManualTarget) ? statusChipsHtml : ''}
        </div>
      `;

      els.timelineList.appendChild(row);
    });

    // Attach inline trivia button handlers
    els.timelineList.querySelectorAll('[data-trivia-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openTriviaModal(btn.dataset.triviaCode);
      });
    });

    positionTrainPinAndTrack();
  }

  /**
   * Computes exact pixel Y of the train pin marker by interpolating between rendered station nodes.
   */
  function positionTrainPinAndTrack() {
    const stations = getActiveStations();
    const rows = Array.from(els.timelineList.querySelectorAll('.station-row'));
    const pin = document.getElementById('train-pin-marker');
    const fill = document.getElementById('timeline-track-fill');
    if (!rows.length || !pin || !fill) return;

    const currentKm = getEffectiveKm();
    const nodeY = (rowEl) => rowEl.offsetTop + 25; // aligns with center of node dot

    let pinTop = nodeY(rows[0]);
    for (let i = 0; i < stations.length - 1; i++) {
      const s1 = stations[i];
      const s2 = stations[i + 1];
      const y1 = nodeY(rows[i]);
      const y2 = nodeY(rows[i + 1]);

      if (currentKm >= s1.km && currentKm <= s2.km) {
        const span = Math.max(1, s2.km - s1.km);
        const ratio = (currentKm - s1.km) / span;
        pinTop = y1 + (y2 - y1) * ratio;
        break;
      }
      if (currentKm > s2.km && i === stations.length - 2) {
        pinTop = y2;
      }
    }

    const firstTop = nodeY(rows[0]);
    pin.style.top = `${pinTop}px`;
    fill.style.top = `${firstTop}px`;
    fill.style.height = `${Math.max(0, pinTop - firstTop)}px`;
  }

  function renderRouteView() {
    renderRouteHeader();
    renderTimeline();
  }

  // ==========================
  // SIMULATOR & AUTO-CRUISE
  // ==========================
  function setSimulatedKm(kmValue) {
    const train = getActiveTrain();
    state.simKm = Math.min(train.totalKm, Math.max(0, kmValue));
    checkGeofenceStampUnlocks();
    saveState();

    if (state.currentView === 'route') {
      renderRouteView();
    } else {
      updateHeaderXPAndNavBadges();
    }
  }

  function startAutoCruise() {
    if (isAutoCruising) return;
    if (state.trackingMode !== 'sim') {
      setTrackingMode('sim');
    }

    const train = getActiveTrain();
    if (state.simKm >= train.totalKm) {
      state.simKm = 0;
    }

    checkGeofenceStampUnlocks();
    renderRouteView();

    isAutoCruising = true;
    els.autoCruiseBtn.classList.add('is-playing');
    els.cruiseIcon.textContent = '⏸';
    els.cruiseLabel.textContent = 'Pause Cruise';

    // Step by 1.8 km every 110ms so it stays inside every 2 km station geofence without skipping
    autoCruiseTimer = setInterval(() => {
      const activeTrain = getActiveTrain();
      const nextKm = state.simKm + 1.8;
      if (nextKm >= activeTrain.totalKm) {
        setSimulatedKm(activeTrain.totalKm);
        stopAutoCruise();
        showToast('Journey Complete!', `Arrived at ${activeTrain.destCode}`, '🏁');
        return;
      }
      setSimulatedKm(nextKm);
    }, 110);
  }

  function stopAutoCruise() {
    isAutoCruising = false;
    if (autoCruiseTimer) {
      clearInterval(autoCruiseTimer);
      autoCruiseTimer = null;
    }
    els.autoCruiseBtn.classList.remove('is-playing');
    els.cruiseIcon.textContent = '▶';
    els.cruiseLabel.textContent = 'Auto-Cruise';
  }

  function resetJourneyProgress() {
    stopAutoCruise();
    const id = getActiveTrain().number;
    state.simKm = 0;
    state.unlockedStamps[id] = {};
    state.answeredTrivia[id] = {};

    // Recompute total XP across all trains (0 if only active train had XP)
    let totalXp = 0;
    Object.values(state.unlockedStamps).forEach((map) => {
      totalXp += Object.keys(map || {}).length * XP_PER_REWARD;
    });
    Object.values(state.answeredTrivia).forEach((map) => {
      Object.values(map || {}).forEach((entry) => {
        if (entry && entry.isCorrect) totalXp += XP_PER_REWARD;
      });
    });
    state.xp = totalXp;

    saveState();
    renderRouteView();
    showToast('Journey Reset', 'Stamps, trivia answers, and XP cleared.', '↺');
  }

  // ==========================
  // LIVE MODES (INTERNET / GPS + LOKO API)
  // ==========================
  async function syncLiveLoko(force = false) {
    const train = getActiveTrain();
    const res = await fetchLiveStatus(train.number, state.originDate, { force });
    liveData.status = res.parsed;
    liveData.cachedAt = res.cachedAt;
    liveData.offlineFallback = res.offlineFallback;
    liveData.error = res.error || null;

    if (!liveData.facts.length) {
      const factsRes = await fetchTrainFacts(train.number);
      if (factsRes.facts && factsRes.facts.length) {
        liveData.facts = factsRes.facts;
      }
    }

    if (
      state.currentView === 'route' &&
      (state.trackingMode === 'internet' || state.trackingMode === 'gps')
    ) {
      renderRouteView();
    }
  }

  function stopLiveTimersAndGeo() {
    if (geoWatchId !== null) {
      stopGeoWatcher(geoWatchId);
      geoWatchId = null;
    }
    liveData.gpsPosition = null;
    liveData.gpsEval = null;
    liveData.gpsError = null;

    if (livePollTimer) {
      clearInterval(livePollTimer);
      livePollTimer = null;
    }
  }

  function setTrackingMode(newMode, options = {}) {
    let normalized = newMode;
    if (normalized === 'simulator') normalized = 'sim';
    if (normalized === 'live') normalized = 'internet';
    if (!['sim', 'internet', 'gps'].includes(normalized)) normalized = 'sim';

    state.trackingMode = normalized;
    saveState();

    if (normalized === 'sim') {
      stopLiveTimersAndGeo();
    } else if (normalized === 'internet') {
      // Strictly Loko API only: immediately stop any active GPS watcher and never request geolocation
      stopAutoCruise();
      if (geoWatchId !== null) {
        stopGeoWatcher(geoWatchId);
        geoWatchId = null;
      }
      liveData.gpsPosition = null;
      liveData.gpsEval = null;
      liveData.gpsError = null;

      syncLiveLoko(false);
      if (livePollTimer) clearInterval(livePollTimer);
      livePollTimer = setInterval(() => {
        if (state.trackingMode === 'internet' || state.trackingMode === 'gps') {
          syncLiveLoko(false);
        }
      }, 3 * 60 * 1000);
    } else if (normalized === 'gps') {
      stopAutoCruise();

      if (geoWatchId === null) {
        geoWatchId = startGeoWatcher(
          (pos) => {
            if (state.trackingMode !== 'gps') return;
            liveData.gpsPosition = pos;
            liveData.gpsError = null;
            liveData.gpsEval = evaluateRoutePosition(pos.lat, pos.lng, getActiveStations());
            checkGeofenceStampUnlocks();
            if (state.currentView === 'route') renderRouteView();
          },
          (err) => {
            if (state.trackingMode !== 'gps') return;
            liveData.gpsError = err.message || 'Unavailable';
            if (state.currentView === 'route') renderRouteHeader();
          }
        );
      }

      syncLiveLoko(false);
      if (livePollTimer) clearInterval(livePollTimer);
      livePollTimer = setInterval(() => {
        if (state.trackingMode === 'internet' || state.trackingMode === 'gps') {
          syncLiveLoko(false);
        }
      }, 3 * 60 * 1000);
    }

    if (!options.skipRender && state.currentView === 'route') {
      renderRouteView();
    }
  }

  // ==========================
  // PASSPORT TAB
  // ==========================
  function createStampSvg(station) {
    const color = station.badgeColor || '#22C55E';
    const shortType = station.isHalt ? 'HALT' : 'PASS';
    return `
      <svg class="stamp-svg-seal" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="5 3" opacity="0.9"/>
        <circle cx="50" cy="50" r="36" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.75"/>
        <text x="50" y="34" text-anchor="middle" fill="${color}" font-size="9" font-weight="700" font-family="monospace">${shortType} · ${station.km}KM</text>
        <text x="50" y="57" text-anchor="middle" fill="#F8FAFC" font-size="18" font-weight="800" font-family="monospace">${station.code}</text>
        <text x="50" y="74" text-anchor="middle" fill="${color}" font-size="8" font-weight="700" font-family="sans-serif">INDIAN RAILWAYS</text>
      </svg>
    `;
  }

  function renderPassportView() {
    const train = getActiveTrain();
    const stations = getActiveStations();
    const stamps = getTrainStamps();
    const unlockedCount = stations.filter((st) => Boolean(stamps[st.code])).length;
    const total = stations.length;
    const pct = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

    updateHeaderXPAndNavBadges();
    els.passportTrainSub.textContent = `${train.number} · ${train.name} (${train.originCode} → ${train.destCode})`;
    els.passportCountText.textContent = `${unlockedCount} / ${total} Stamps Collected`;
    els.passportXpText.textContent = `${state.xp} XP`;
    els.passportProgressFill.style.width = `${pct}%`;

    els.passportGrid.innerHTML = '';
    stations.forEach((st) => {
      const unlocked = Boolean(stamps[st.code]);
      const card = document.createElement('article');

      if (!unlocked) {
        card.className = 'stamp-card stamp-locked';
        card.innerHTML = `
          <div class="stamp-lock-icon" aria-hidden="true">🔒</div>
          <div class="stamp-locked-code mono">${st.code}</div>
          <div class="stamp-locked-name">${st.name}</div>
          <div class="stamp-locked-hint">Cross within 2 km to unlock</div>
        `;
      } else {
        card.className = 'stamp-card stamp-unlocked';
        card.innerHTML = `
          <div class="vintage-seal-wrap">
            ${createStampSvg(st)}
            <div class="stamp-badge-title">${st.badgeTitle}</div>
            <div class="stamp-station-sub">${st.name} · <span class="mono">${st.code}</span></div>
            <span class="stamp-type-tag ${st.isHalt ? 'tag-halt' : 'tag-pass'}">
              ${st.isHalt ? 'HALT' : 'PASS-THROUGH'}
            </span>
          </div>
        `;
      }

      els.passportGrid.appendChild(card);
    });
  }

  // ==========================
  // PLAY TAB
  // ==========================
  function renderPlayView() {
    const train = getActiveTrain();
    const stations = getActiveStations();
    const stampsCount = Object.keys(getTrainStamps()).length;
    const triviaMap = getTrainTrivia();
    const approaching = getApproachingStation();

    updateHeaderXPAndNavBadges();
    els.playTrainLabel.textContent = `${train.number} · ${train.name}`;
    els.playXpBadge.textContent = `⚡ ${state.xp} XP`;
    els.playStampCountPill.textContent = `${stampsCount} / ${stations.length}`;

    if (approaching) {
      els.playTriviaStatus.textContent = `Approaching ${approaching.station.name} (${approaching.station.code}) — ${approaching.dist.toFixed(1)} km away!`;
      els.playLaunchTriviaBtn.textContent = `Play ${approaching.station.code} Trivia`;
    } else if (state.trackingMode === 'internet') {
      const target = getCurrentOrNextStation();
      els.playTriviaStatus.textContent = `Internet Mode (no GPS geofencing). Play trivia manually for the train's current/next station: ${target.name} (${target.code}).`;
      els.playLaunchTriviaBtn.textContent = `Play ${target.code} Trivia`;
    } else {
      const nextUnanswered = stations.find((st) => !triviaMap[st.code]);
      if (nextUnanswered) {
        els.playTriviaStatus.textContent = `Next unanswered stop: ${nextUnanswered.name} (${nextUnanswered.code}). Tap below to practice or approach within 20 km on Route.`;
        els.playLaunchTriviaBtn.textContent = `Quiz: ${nextUnanswered.code}`;
      } else {
        els.playTriviaStatus.textContent = 'All station trivia questions completed for this route!';
        els.playLaunchTriviaBtn.textContent = 'Review Station Quiz';
      }
    }
  }

  // ==========================
  // TRIVIA MODAL
  // ==========================
  function openTriviaModal(stationCode) {
    const train = getActiveTrain();
    const station = train.stationsByCode[stationCode];
    if (!station || !station.trivia) return;

    activeTriviaStationCode = stationCode;
    const distKm = getDistanceToStationKm(station);
    const triviaMap = getTrainTrivia();
    const existing = triviaMap[stationCode];

    els.triviaStationCode.textContent = station.code;
    els.triviaStationDist.textContent =
      distKm <= TRIVIA_RADIUS_KM
        ? `Approaching · ${distKm.toFixed(1)} km`
        : `${station.km} km marker`;
    els.triviaModalTitle.textContent = station.name;
    els.triviaStationTagline.textContent = station.tagline;
    els.triviaQuestionText.textContent = station.trivia.question;

    els.triviaOptions.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    station.trivia.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'trivia-option-btn';
      btn.innerHTML = `<span class="opt-letter mono">${letters[idx]}</span><span>${optText}</span>`;

      if (existing) {
        btn.disabled = true;
        if (idx === station.trivia.correctIndex) btn.classList.add('is-correct');
        else if (idx === existing.selectedIndex && !existing.isCorrect) btn.classList.add('is-wrong');
      } else {
        btn.addEventListener('click', () => handleTriviaAnswer(station, idx));
      }

      els.triviaOptions.appendChild(btn);
    });

    if (existing) {
      showTriviaFeedback(station, existing.isCorrect, false);
    } else {
      els.triviaFeedback.classList.add('hidden');
    }

    els.triviaModal.classList.remove('hidden');
  }

  function handleTriviaAnswer(station, selectedIndex) {
    const triviaMap = getTrainTrivia();
    if (triviaMap[station.code]) return;

    const isCorrect = selectedIndex === station.trivia.correctIndex;
    triviaMap[station.code] = { selectedIndex, isCorrect };

    if (isCorrect) {
      state.xp += XP_PER_REWARD;
    }
    saveState();

    const optionButtons = els.triviaOptions.querySelectorAll('.trivia-option-btn');
    optionButtons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === station.trivia.correctIndex) {
        btn.classList.add('is-correct');
      } else if (idx === selectedIndex && !isCorrect) {
        btn.classList.add('is-wrong');
      }
    });

    showTriviaFeedback(station, isCorrect, true);
    updateHeaderXPAndNavBadges();
    if (state.currentView === 'route') renderRouteView();
    if (state.currentView === 'play') renderPlayView();
  }

  function showTriviaFeedback(station, isCorrect, showXpAward) {
    els.triviaResultBanner.className = `trivia-result-banner ${isCorrect ? 'win' : 'lose'}`;
    if (isCorrect) {
      els.triviaResultBanner.textContent = showXpAward
        ? `✓ Spot on! +${XP_PER_REWARD} XP earned`
        : '✓ Answered correctly';
    } else {
      const rightOpt = station.trivia.options[station.trivia.correctIndex];
      els.triviaResultBanner.textContent = `✕ Not quite — Correct answer: ${rightOpt}`;
    }

    els.triviaFactBlurb.textContent = station.trivia.factBlurb;
    els.triviaFeedback.classList.remove('hidden');
  }

  function closeTriviaModal() {
    activeTriviaStationCode = null;
    els.triviaModal.classList.add('hidden');
  }

  // ==========================
  // EVENT LISTENERS
  // ==========================
  function bindEvents() {
    // Bottom 3-tab nav
    els.navTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        navigateTo(tab.dataset.tab);
      });
    });

    // Home header mode pill
    els.homeModeExpress.addEventListener('click', () => {
      state.homeMode = 'express';
      saveState();
      renderHomeView();
    });
    els.homeModeDemo.addEventListener('click', () => {
      state.homeMode = 'demo';
      selectTrain('12343', 'sim');
      renderHomeView();
    });

    // Home selects & swap
    els.fromSelect.addEventListener('change', syncHomeCodePills);
    els.toSelect.addEventListener('change', syncHomeCodePills);
    els.swapBtn.addEventListener('click', () => {
      const tmp = els.fromSelect.value;
      els.fromSelect.value = els.toSelect.value;
      els.toSelect.value = tmp;
      syncHomeCodePills();
    });

    // Track Train CTA
    els.trackTrainBtn.addEventListener('click', () => {
      const targetMode = state.homeMode === 'express' ? 'internet' : 'sim';
      setTrackingMode(targetMode, { skipRender: true });
      navigateTo('route');
    });

    // Featured Demo Simulate CTA
    els.simulateCta.addEventListener('click', () => {
      selectTrain('12343', 'sim');
      navigateTo('route');
    });

    // Route header controls
    els.backToHomeBtn.addEventListener('click', () => {
      stopAutoCruise();
      navigateTo('home');
    });

    els.btnModeSim.addEventListener('click', () => setTrackingMode('sim'));
    els.btnModeInternet.addEventListener('click', () => setTrackingMode('internet'));
    els.btnModeGps.addEventListener('click', () => setTrackingMode('gps'));

    els.originDateInput.addEventListener('change', (e) => {
      if (e.target.value) {
        state.originDate = e.target.value;
        saveState();
        syncLiveLoko(true);
      }
    });

    els.refreshLiveBtn.addEventListener('click', () => {
      syncLiveLoko(true);
      showToast('Refreshing Live Status', 'Querying Loko API…', '↻');
    });

    // Approaching banner button
    els.approachingTriviaBtn.addEventListener('click', () => {
      const code = els.approachingTriviaBtn.dataset.code;
      if (code) openTriviaModal(code);
    });

    // Simulator Dock
    els.simSlider.addEventListener('input', (e) => {
      stopAutoCruise();
      const pct = parseFloat(e.target.value) || 0;
      const train = getActiveTrain();
      setSimulatedKm((pct / 100) * train.totalKm);
    });

    els.autoCruiseBtn.addEventListener('click', () => {
      if (isAutoCruising) stopAutoCruise();
      else startAutoCruise();
    });

    els.resetJourneyBtn.addEventListener('click', resetJourneyProgress);

    // Play Hub buttons
    els.playLaunchTriviaBtn.addEventListener('click', () => {
      const approaching = getApproachingStation();
      if (approaching) {
        openTriviaModal(approaching.station.code);
        return;
      }
      if (state.trackingMode === 'internet') {
        const target = getCurrentOrNextStation();
        openTriviaModal(target.code);
        return;
      }
      const stations = getActiveStations();
      const triviaMap = getTrainTrivia();
      const nextUnanswered = stations.find((st) => !triviaMap[st.code]) || stations[0];
      openTriviaModal(nextUnanswered.code);
    });

    els.playOpenPassportBtn.addEventListener('click', () => {
      navigateTo('passport');
    });

    // Trivia Modal close
    els.triviaCloseBtn.addEventListener('click', closeTriviaModal);
    els.triviaDoneBtn.addEventListener('click', closeTriviaModal);
    els.triviaModal.addEventListener('click', (e) => {
      if (e.target === els.triviaModal) closeTriviaModal();
    });

    // Online / Offline events
    window.addEventListener('online', () => {
      liveData.isOnline = true;
      if (state.trackingMode === 'internet' || state.trackingMode === 'gps') {
        syncLiveLoko(false);
      }
      if (state.currentView === 'route') renderRouteHeader();
    });
    window.addEventListener('offline', () => {
      liveData.isOnline = false;
      if (state.currentView === 'route') renderRouteHeader();
    });

    window.addEventListener('resize', () => {
      if (state.currentView === 'route') positionTrainPinAndTrack();
    });
  }

  // ==========================
  // SERVICE WORKER & INIT
  // ==========================
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fail when opened over unsupported schemes like file://
      });
    }
  }

  function init() {
    registerServiceWorker();
    bindEvents();

    // Ensure initial stamp at 0 km if user enters Simulator or starts at SDAH only when they track/move,
    // or check current position cleanly.
    if (state.trackingMode === 'internet' || state.trackingMode === 'gps') {
      setTrackingMode(state.trackingMode, { skipRender: true });
    }

    updateHeaderXPAndNavBadges();
    navigateTo(state.currentView || 'home');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
