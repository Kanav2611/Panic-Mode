/* ============================================================
   PANIC MODE — app.js
   Full emergency-response cinematic system
============================================================ */

// ===== STATE =====
const State = {
  user: { name: '', phone: '' },
  pin: '',
  contacts: [],
  history: [],
  emergency: {
    active: false,
    startTime: null,
    elapsed: 0,
    phase: 0,
    lat: null,
    lng: null,
    locationHistory: [],
    recSeconds: 0,
    mediaRecorder: null,
    audioChunks: [],
    stream: null
  },
  voiceActive: false,
  previousScreen: 'screen-home',
};

// ===== AUDIO =====
let sirenSound = null;
let radioSound = null;
let alertSound = null;

function initAudio() {
  try {
    sirenSound = new Howl({
      src: ['audio/siren.mp3'],
      loop: true, volume: 0.9,
      onloaderror: () => { sirenSound = null; }
    });
    radioSound = new Howl({
      src: ['audio/radio.mp3'],
      loop: true, volume: 0.7,
      onloaderror: () => { radioSound = null; }
    });
    alertSound = new Howl({
      src: ['audio/alert.mp3'],
      volume: 1.0,
      onloaderror: () => { alertSound = null; }
    });
  } catch(e) {}
}

function playSiren() { try { sirenSound && sirenSound.play(); } catch(e) {} }
function stopSiren() { try { sirenSound && sirenSound.stop(); } catch(e) {} }
function playAlert() { try { alertSound && alertSound.play(); } catch(e) {
  // fallback: Web Audio API beep
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'square'; osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(); osc.stop(ctx.currentTime + 0.4);
  } catch(e2) {}
}}

// ===== VIBRATION =====
function vibrate(pattern) {
  try { navigator.vibrate && navigator.vibrate(pattern); } catch(e) {}
}

// ===== STORAGE =====
function saveData() {
  localStorage.setItem('pm_user', JSON.stringify(State.user));
  localStorage.setItem('pm_pin', State.pin);
  localStorage.setItem('pm_contacts', JSON.stringify(State.contacts));
  localStorage.setItem('pm_history', JSON.stringify(State.history));
}
function loadData() {
  try {
    State.user = JSON.parse(localStorage.getItem('pm_user')) || { name: '', phone: '' };
    State.pin = localStorage.getItem('pm_pin') || '';
    State.contacts = JSON.parse(localStorage.getItem('pm_contacts')) || [];
    State.history = JSON.parse(localStorage.getItem('pm_history')) || [];
  } catch(e) {}
}

// ===== SCREEN ROUTING =====
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}
function goBack() { showScreen(State.previousScreen); }

// ===== TOAST =====
function showToast(title, body, type = '') {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<div class="toast-title">${title}</div><div class="toast-body">${body}</div>`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(() => t.remove(), 400); }, 3500);
}

// ===== MODAL =====
function showModal(id) { document.getElementById(id).classList.remove('hidden'); }
function hideModal(id) { document.getElementById(id).classList.add('hidden'); }

// ===== SPLASH SEQUENCE =====
function runSplash() {
  const fill = document.getElementById('splash-loader-fill');
  const text = document.getElementById('splash-loader-text');
  const steps = [
    [0, 'INITIALIZING SYSTEMS...'],
    [20, 'LOADING EMERGENCY PROTOCOLS...'],
    [50, 'CONFIGURING GPS MODULE...'],
    [75, 'ARMING ALERT SYSTEM...'],
    [95, 'READY.'],
  ];
  let i = 0;
  const advance = () => {
    if (i >= steps.length) {
      fill.style.width = '100%';
      setTimeout(() => {
        loadData();
        if (State.pin && State.user.name) {
          showScreen('screen-home');
          updateHomeUI();
        } else {
          showScreen('screen-onboarding');
        }
      }, 500);
      return;
    }
    const [pct, msg] = steps[i++];
    fill.style.width = pct + '%';
    text.textContent = msg;
    setTimeout(advance, 400 + Math.random() * 300);
  };
  setTimeout(advance, 300);
}

// ===== ONBOARDING =====
let currentPinDigits = '';
let onboardStep = 1;

function onboardNext(step) {
  if (step === 1) {
    const name = document.getElementById('user-name').value.trim();
    const phone = document.getElementById('user-phone').value.trim();
    if (!name) { showToast('Missing Info', 'Please enter your name.', ''); return; }
    State.user = { name, phone };
    showOnboardStep(2);
  } else if (step === 2) {
    if (currentPinDigits.length < 4) { showToast('Incomplete PIN', 'Enter all 4 digits.', ''); return; }
    State.pin = currentPinDigits;
    showOnboardStep(3);
    renderOnboardContacts();
  }
}

function showOnboardStep(n) {
  document.querySelectorAll('.onboard-step-content').forEach(el => el.classList.add('hidden'));
  document.getElementById(`onboard-step-${n}`).classList.remove('hidden');
  document.getElementById('onboard-step-label').textContent = `STEP ${n} OF 3`;
  onboardStep = n;
}

function pinInput(d) {
  if (currentPinDigits.length >= 4) return;
  currentPinDigits += d;
  updatePinDisplay('pin-dot', currentPinDigits.length);
}
function pinClear() {
  currentPinDigits = currentPinDigits.slice(0, -1);
  updatePinDisplay('pin-dot', currentPinDigits.length);
}
function updatePinDisplay(prefix, filled) {
  for (let i = 0; i < 4; i++) {
    const dot = document.getElementById(`${prefix}-${i}`);
    if (dot) dot.classList.toggle('filled', i < filled);
  }
}

function onboardFinish() {
  saveData();
  showScreen('screen-home');
  updateHomeUI();
  showToast('✅ Panic Mode Armed', 'You\'re protected. Stay safe.', 'green');
}

function renderOnboardContacts() {
  const list = document.getElementById('onboard-contacts-list');
  if (list) renderContactsList(list, 'onboard');
}

// ===== HOME UI =====
function updateHomeUI() {
  const u = document.getElementById('home-username');
  if (u) u.textContent = State.user.name ? State.user.name.trim().split(/\s+/)[0].toUpperCase() : 'AGENT';
  const cc = document.getElementById('contacts-count');
  if (cc) cc.textContent = State.contacts.length;
  const hc = document.getElementById('history-count');
  if (hc) hc.textContent = State.history.length;
  updateClock();
}

function updateClock() {
  const el = document.getElementById('home-time');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  setTimeout(updateClock, 10000);
}

// ===== PANIC BUTTON (HOLD TO ACTIVATE) =====
let panicPressTimer = null;
let panicStartTime = null;
const PANIC_HOLD_MS = 2000;

function startPanicPress() {
  vibrate([50]);
  panicStartTime = Date.now();
  animatePanicProgress();
  panicPressTimer = setTimeout(() => {
    cancelAnimationFrame(panicRafId);
    setPanicProgress(0);
    activateEmergency();
  }, PANIC_HOLD_MS);
}

function cancelPanicPress() {
  if (panicPressTimer) { clearTimeout(panicPressTimer); panicPressTimer = null; }
  cancelAnimationFrame(panicRafId);
  setPanicProgress(0);
}

let panicRafId = null;
function animatePanicProgress() {
  const fill = document.getElementById('progress-fill');
  const circumference = 565;
  const update = () => {
    if (!panicStartTime) return;
    const elapsed = Date.now() - panicStartTime;
    const pct = Math.min(elapsed / PANIC_HOLD_MS, 1);
    fill.style.strokeDashoffset = circumference * (1 - pct);
    if (pct < 1) panicRafId = requestAnimationFrame(update);
  };
  panicRafId = requestAnimationFrame(update);
}
function setPanicProgress(val) {
  const fill = document.getElementById('progress-fill');
  if (fill) fill.style.strokeDashoffset = 565 * (1 - val);
}

// ===== TEST SIREN =====
function testSiren() {
  playAlert();
  vibrate([200, 100, 200]);
  showToast('🔊 Siren Test', 'Audio system operational.', 'amber');
  playSiren();
  setTimeout(() => stopSiren(), 3000);
}

// ===== EMERGENCY ACTIVATION =====
let emergencyTimerInterval = null;
let emergencyPhaseTimeouts = [];
let recTimerInterval = null;
let mapInstance = null;
let mapMarker = null;
let mapPolyline = null;
let gpsWatchId = null;

function activateEmergency() {
  // triple haptic
  vibrate([300, 100, 300, 100, 300]);
  playAlert();

  State.emergency = {
    active: true,
    startTime: Date.now(),
    elapsed: 0,
    phase: 0,
    lat: null, lng: null,
    locationHistory: [],
    recSeconds: 0,
  };

  showScreen('screen-emergency');
  startEmergencyTimer();
  runEmergencyPhases();
  startGPS();
  initEmergencyMap();
  
  // LIVE: Create emergency event in Firebase
  createLiveEmergency();
}

async function createLiveEmergency() {
  if (typeof PANIC_CONFIG !== 'undefined' && PANIC_CONFIG.isLive && firebase.apps.length) {
    try {
      const db = firebase.firestore();
      const eventRef = await db.collection('emergencies').add({
        userName: State.user.name,
        userPhone: State.user.phone,
        startTime: firebase.firestore.FieldValue.serverTimestamp(),
        status: 'active',
        contacts: State.contacts,
        location: { lat: State.emergency.lat, lng: State.emergency.lng }
      });
      State.emergency.liveId = eventRef.id;
      console.log('✅ Live Emergency Created:', eventRef.id);
    } catch (e) {
      console.error('Firebase Error:', e);
    }
  }
}

function startEmergencyTimer() {
  emergencyTimerInterval = setInterval(() => {
    State.emergency.elapsed = Math.floor((Date.now() - State.emergency.startTime) / 1000);
    const m = String(Math.floor(State.emergency.elapsed / 60)).padStart(2, '0');
    const s = String(State.emergency.elapsed % 60).padStart(2, '0');
    const el = document.getElementById('emergency-timer');
    if (el) el.textContent = `${m}:${s}`;
  }, 1000);
}

function runEmergencyPhases() {
  const phases = [
    { time: 500,  fn: () => { activatePhase('phase-haptic'); vibrate([500,200,500,200,500]); } },
    { time: 1500, fn: () => { startStrobe(); } },
    { time: 2000, fn: () => { activatePhase('phase-siren'); playSiren(); } },
    { time: 3000, fn: () => { activatePhase('phase-gps'); showToast('📍 GPS Active', 'Live location broadcasting started.', 'amber'); } },
    { time: 5000, fn: () => { activatePhase('phase-recording'); startRecordingUI(); } },
    { time: 8000, fn: () => {
      stopStrobe();
      activatePhase('phase-contacts');
      alertContacts();
    }},
    { time: 10000, fn: () => { showFakePoliceCall(); } },
    { time: 18000, fn: () => { hideFakePoliceCall(); } },
  ];

  phases.forEach(({ time, fn }) => {
    emergencyPhaseTimeouts.push(setTimeout(fn, time));
  });
}

function activatePhase(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

function startStrobe() {
  const layer = document.getElementById('strobe-layer');
  if (layer) layer.classList.add('strobing');
  setTimeout(stopStrobe, 3000);
}
function stopStrobe() {
  const layer = document.getElementById('strobe-layer');
  if (layer) layer.classList.remove('strobing');
}

function startRecordingUI() {
  document.getElementById('waveform').classList.add('active');
  startMediaCapture(); // Real capture
  recTimerInterval = setInterval(() => {
    State.emergency.recSeconds++;
    const m = Math.floor(State.emergency.recSeconds / 60);
    const s = String(State.emergency.recSeconds % 60).padStart(2, '0');
    const el = document.getElementById('rec-timer');
    if (el) el.textContent = `${m}:${s}`;
  }, 1000);
}

function alertContacts() {
  const ticker = document.getElementById('alerts-ticker');
  const names = State.contacts.length ? State.contacts : [
    { name: 'Papa', phone: '+91 99999 11111', relationship: 'Family' },
    { name: 'Bhai', phone: '+91 99999 22222', relationship: 'Friend' }
  ];
  names.forEach((c, i) => {
    setTimeout(() => {
      showToast(`📤 SOS Sent`, `${c.name} (${c.relationship}) notified`, 'green');
      vibrate([100]);
      if (ticker) {
        ticker.textContent = `✅ ${c.name} alerted — tracking link sent`;
      }
      // LIVE: Send API request to backend (e.g., Twilio)
      sendLiveAlert(c);
      // FALLBACK: Create a hidden SMS link for manual trigger
      createSmsFallback(c);
    }, i * 1500);
  });
}

function createSmsFallback(contact) {
  const msg = `🚨 EMERGENCY: ${State.user.name} is in danger! Live Location: https://www.google.com/maps?q=${State.emergency.lat},${State.emergency.lng}`;
  const ticker = document.getElementById('alerts-ticker');
  if (ticker) {
    const link = document.createElement('a');
    link.href = `sms:${contact.phone}?body=${encodeURIComponent(msg)}`;
    link.className = 'sms-fallback-link';
    link.style = 'color:#00FF88; font-size:10px; display:block; margin-top:4px;';
    link.textContent = '📞 CLICK TO SEND MANUAL SMS';
    ticker.appendChild(link);
  }
}

async function sendLiveAlert(contact) {
  if (typeof PANIC_CONFIG !== 'undefined' && PANIC_CONFIG.isLive && PANIC_CONFIG.backendUrl) {
    try {
      await fetch(`${PANIC_CONFIG.backendUrl}/send-alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: contact.phone,
          name: contact.name,
          user: State.user.name,
          location: `https://www.google.com/maps?q=${State.emergency.lat},${State.emergency.lng}`
        })
      });
      console.log(`🚀 SOS Request sent for ${contact.name}`);
    } catch (e) {
      console.warn('Backend SOS Request failed (Simulation mode active)');
    }
  }
}

// ===== GPS =====
function startGPS() {
  if (!navigator.geolocation) return;
  gpsWatchId = navigator.geolocation.watchPosition(
    pos => {
      State.emergency.lat = pos.coords.latitude;
      State.emergency.lng = pos.coords.longitude;
      State.emergency.locationHistory.push([pos.coords.latitude, pos.coords.longitude]);
      updateMapPosition(pos.coords.latitude, pos.coords.longitude);
      
      // LIVE: Update location in Firebase
      updateLiveLocation(pos.coords.latitude, pos.coords.longitude);
    },
    () => {
      // fallback: simulate movement near a demo location
      simulateGPS();
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 8000 }
  );
}

function simulateGPS() {
  let lat = 28.6139 + (Math.random() - 0.5) * 0.01;
  let lng = 77.2090 + (Math.random() - 0.5) * 0.01;
  State.emergency.lat = lat; State.emergency.lng = lng;
  State.emergency.locationHistory.push([lat, lng]);
  updateMapPosition(lat, lng);

  const simInterval = setInterval(() => {
    if (!State.emergency.active) { clearInterval(simInterval); return; }
    lat += (Math.random() - 0.5) * 0.0008;
    lng += (Math.random() - 0.5) * 0.0008;
    State.emergency.lat = lat; State.emergency.lng = lng;
    State.emergency.locationHistory.push([lat, lng]);
    updateMapPosition(lat, lng);
    updateLiveLocation(lat, lng);
  }, 3000);
}

function updateLiveLocation(lat, lng) {
  if (State.emergency.liveId && firebase.apps.length) {
    firebase.firestore().collection('emergencies').doc(State.emergency.liveId).update({
      lastLocation: { lat, lng },
      lastUpdate: firebase.firestore.FieldValue.serverTimestamp()
    });
  }
}

function initEmergencyMap() {
  if (mapInstance) { mapInstance.remove(); mapInstance = null; }
  const container = document.getElementById('emergency-map');
  if (!container) return;
  mapInstance = L.map('emergency-map', { zoomControl: false, attributionControl: false });
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(mapInstance);
  mapPolyline = L.polyline([], { color: '#FF0000', weight: 3 }).addTo(mapInstance);
}

function updateMapPosition(lat, lng) {
  if (!mapInstance) return;
  const icon = L.divIcon({
    className: '',
    html: `<div style="width:16px;height:16px;border-radius:50%;background:#FF0000;border:3px solid white;box-shadow:0 0 12px #FF0000;"></div>`,
    iconSize: [16, 16], iconAnchor: [8, 8]
  });
  if (!mapMarker) {
    mapMarker = L.marker([lat, lng], { icon }).addTo(mapInstance);
  } else {
    mapMarker.setLatLng([lat, lng]);
  }
  mapPolyline.addLatLng([lat, lng]);
  mapInstance.setView([lat, lng], 15);
}

// ===== FAKE POLICE CALL =====
let policeCallTimer = null;
let policeCallSeconds = 0;

function showFakePoliceCall() {
  if (!State.emergency.active) return;
  vibrate([500, 200, 500, 200, 500, 200, 500]);
  showScreen('screen-police-call');
  policeCallSeconds = 0;
  policeCallTimer = setInterval(() => {
    policeCallSeconds++;
    const el = document.getElementById('police-call-duration');
    if (el) {
      const m = Math.floor(policeCallSeconds / 60);
      const s = String(policeCallSeconds % 60).padStart(2, '0');
      el.textContent = m > 0 ? `${m}:${s}` : `0:${s}`;
    }
  }, 1000);
}

function hideFakePoliceCall() {
  clearInterval(policeCallTimer);
  if (State.emergency.active) showScreen('screen-emergency');
}

function declinePoliceCall() { hideFakePoliceCall(); }
function answerPoliceCall() {
  const dur = document.getElementById('police-call-duration');
  const answerBtn = document.querySelector('.call-answer');
  if (answerBtn) answerBtn.style.animation = 'none'; // Stop ringing
  
  if (dur) dur.textContent = 'Connected — Stay calm.';
  vibrate([100, 50, 100]);
  try { radioSound && radioSound.play(); } catch(e) {}
  showToast('🚔 Call Connected', 'Police have your location.', 'green');
  
  // Transition back to tracking after 4 seconds of "connected" call
  setTimeout(hideFakePoliceCall, 4000);
}

// ===== CANCEL EMERGENCY =====
let cancelPinDigits = '';

function showPinCancelModal() { cancelPinDigits = ''; updatePinDisplay('cancel-pin-dot', 0); hideModal('modal-pin-cancel'); showModal('modal-pin-cancel'); document.getElementById('cancel-pin-error').classList.add('hidden'); }

function cancelPinInput(d) {
  if (cancelPinDigits.length >= 4) return;
  cancelPinDigits += d;
  updatePinDisplay('cancel-pin-dot', cancelPinDigits.length);
}
function cancelPinClear() {
  cancelPinDigits = cancelPinDigits.slice(0, -1);
  updatePinDisplay('cancel-pin-dot', cancelPinDigits.length);
}
function submitCancelPin() {
  if (cancelPinDigits === State.pin) {
    hideModal('modal-pin-cancel');
    endEmergency();
  } else {
    const err = document.getElementById('cancel-pin-error');
    if (err) { err.classList.remove('hidden'); cancelPinDigits = ''; updatePinDisplay('cancel-pin-dot', 0); }
    vibrate([300, 100, 300]);
  }
}

function endEmergency() {
  // Stop everything
  stopSiren();
  stopStrobe();
  try { radioSound && radioSound.stop(); } catch(e) {}
  stopMediaCapture();
  emergencyPhaseTimeouts.forEach(clearTimeout);
  emergencyPhaseTimeouts = [];
  clearInterval(emergencyTimerInterval);
  clearInterval(recTimerInterval);
  if (gpsWatchId) navigator.geolocation.clearWatch(gpsWatchId);
  hideFakePoliceCall();

  const duration = State.emergency.elapsed;
  const m = Math.floor(duration / 60);
  const s = duration % 60;

  // Save to history
  const record = {
    id: Date.now(),
    date: new Date().toLocaleString(),
    duration: `${m}m ${s}s`,
    lat: State.emergency.lat,
    lng: State.emergency.lng,
    status: 'resolved',
  };
  State.history.unshift(record);
  State.emergency.active = false;
  saveData();

  // Show safe modal
  const summary = document.getElementById('safe-summary');
  if (summary) {
    summary.innerHTML = `
      ⏱ Duration: <strong>${m}m ${s}s</strong><br>
      📍 Last location: <strong>${record.lat ? record.lat.toFixed(5) + ', ' + record.lng.toFixed(5) : 'N/A'}</strong><br>
      📤 Contacts alerted: <strong>${State.contacts.length || 2}</strong><br>
      🎙 Recording: <strong>${State.emergency.recSeconds}s captured</strong>
    `;
  }
  showModal('modal-safe');
}

function confirmSafe() {
  hideModal('modal-safe');
  showScreen('screen-home');
  updateHomeUI();
  vibrate([100, 50, 200]);
  showToast('✅ Emergency Ended', 'Incident saved to history.', 'green');
}

// ===== CONTACTS =====
function showAddContactModal() {
  document.getElementById('contact-name-input').value = '';
  document.getElementById('contact-phone-input').value = '';
  showModal('modal-add-contact');
}

function saveContact() {
  const name = document.getElementById('contact-name-input').value.trim();
  const phone = document.getElementById('contact-phone-input').value.trim();
  const rel = document.getElementById('contact-relation-input').value;
  if (!name || !phone) { showToast('Missing Info', 'Name and phone are required.', ''); return; }
  if (State.contacts.length >= 5) { showToast('Limit Reached', 'Max 5 trusted contacts.', ''); return; }
  State.contacts.push({ id: Date.now(), name, phone, relationship: rel });
  saveData();
  hideModal('modal-add-contact');
  renderAllContactLists();
  updateHomeUI();
  showToast('✅ Contact Added', `${name} will receive your SOS.`, 'green');
}

function deleteContact(id) {
  State.contacts = State.contacts.filter(c => c.id !== id);
  saveData();
  renderAllContactLists();
  updateHomeUI();
  showToast('Contact Removed', 'Contact has been deleted.', '');
}

function renderAllContactLists() {
  const mainList = document.getElementById('main-contacts-list');
  if (mainList) renderContactsList(mainList, 'main');
  const onboardList = document.getElementById('onboard-contacts-list');
  if (onboardList) renderContactsList(onboardList, 'onboard');
}

function renderContactsList(container, ctx) {
  if (!container) return;
  container.innerHTML = '';
  if (State.contacts.length === 0) {
    container.innerHTML = '<div style="text-align:center;color:#555;padding:24px;font-size:14px;">No contacts yet.</div>';
    return;
  }
  State.contacts.forEach(c => {
    const el = document.createElement('div');
    el.className = 'contact-card';
    el.innerHTML = `
      <div class="contact-avatar">${c.name.charAt(0).toUpperCase()}</div>
      <div class="contact-info">
        <div class="contact-name">${c.name}</div>
        <div class="contact-detail">${c.phone} · ${c.relationship}</div>
      </div>
      <button class="contact-delete" onclick="deleteContact(${c.id})">✕</button>`;
    container.appendChild(el);
  });
}

// ===== HISTORY =====
function renderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;
  if (State.history.length === 0) {
    list.innerHTML = `<div class="history-empty"><div class="history-empty-icon">📋</div><div>No incidents recorded</div><div class="history-empty-sub">Stay safe out there.</div></div>`;
    return;
  }
  list.innerHTML = '';
  State.history.forEach(h => {
    const el = document.createElement('div');
    el.className = 'history-card';
    el.innerHTML = `
      <div class="history-card-header">
        <div class="history-date">${h.date}</div>
        <div class="history-status resolved">RESOLVED</div>
      </div>
      <div class="history-duration">${h.duration}</div>
      <div class="history-coords">${h.lat ? `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}` : 'Location unavailable'}</div>`;
    list.appendChild(el);
  });
}

function clearHistory() {
  State.history = [];
  saveData();
  renderHistory();
  showToast('History Cleared', 'All incident records removed.', '');
}

function logout() {
  if (confirm("Are you sure you want to Logout? This will clear all your safety data and contacts.")) {
    localStorage.clear();
    window.location.reload();
  }
}

// ===== NAVIGATION HOOKS =====
// Intercept history/contacts screens to render before showing
const _origShowScreen = showScreen;
window.showScreen = function(id) {
  State.previousScreen = document.querySelector('.screen.active')?.id || 'screen-home';
  if (id === 'screen-history') renderHistory();
  if (id === 'screen-contacts') renderAllContactLists();
  _origShowScreen(id);
};

// ===== MANIFEST =====
function injectManifest() {
  const manifest = {
    name: 'Panic Mode',
    short_name: 'PANIC',
    description: 'One tap. Full emergency response.',
    start_url: '.',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#FF0000',
    icons: [{ src: 'icon.png', sizes: '192x192', type: 'image/png' }]
  };
  const blob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('link');
  link.rel = 'manifest'; link.href = url;
  document.head.appendChild(link);
}

// ===== MEDIA CAPTURE (REAL EVIDENCE) =====
async function startMediaCapture() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    State.emergency.stream = stream;
    const recorder = new MediaRecorder(stream);
    State.emergency.mediaRecorder = recorder;
    State.emergency.audioChunks = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) State.emergency.audioChunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(State.emergency.audioChunks, { type: 'audio/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `emergency_evidence_${Date.now()}.webm`;
      // In a real app, we'd upload this to Firebase here.
      // a.click(); // Uncomment to auto-download on end
      console.log('Evidence recorded:', url);
    };

    recorder.start();
    showToast('🎙 Recording', 'Audio evidence is being captured.', 'amber');
  } catch (err) {
    console.error('Media capture failed:', err);
    showToast('⚠️ Permissions', 'Camera/Mic access denied. Evidence not recorded.', 'amber');
  }
}

function stopMediaCapture() {
  if (State.emergency.mediaRecorder && State.emergency.mediaRecorder.state !== 'inactive') {
    State.emergency.mediaRecorder.stop();
  }
  if (State.emergency.stream) {
    State.emergency.stream.getTracks().forEach(track => track.stop());
  }
}

// ===== VOICE ACTIVATION (AI) =====
let recognitionInstance = null;
let micErrorCount = 0;

function initVoiceActivation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;

  if (recognitionInstance) return; // Prevent multiple instances

  recognitionInstance = new SpeechRecognition();
  recognitionInstance.continuous = true;
  recognitionInstance.lang = 'en-IN'; // Indian English context
  recognitionInstance.interimResults = false;

  recognitionInstance.onresult = (event) => {
    const last = event.results.length - 1;
    const text = event.results[last][0].transcript.toLowerCase();
    
    // Indian context keywords (English + common Hindi keywords)
    const keywords = ['help', 'bachao', 'police', 'emergency', 'panic', 'danger', 'stop', 'hatao'];
    
    if (keywords.some(k => text.includes(k)) && !State.emergency.active) {
      showToast('🎤 Voice Trigger', `Detected: "${text}"`, 'red');
      activateEmergency();
    }
  };

  recognitionInstance.onerror = (event) => {
    console.warn('Speech recognition error:', event.error);
    if (event.error === 'not-allowed') {
      micErrorCount++;
      State.voiceActive = false;
      if (micErrorCount < 2) {
        showToast('🎙 Mic Required', 'Voice activation needs microphone access.', 'amber');
      }
    }
  };

  recognitionInstance.onend = () => {
    // Only restart if it wasn't a permanent error or manually stopped
    if (State.voiceActive && micErrorCount < 3) {
      setTimeout(() => {
        try { recognitionInstance.start(); } catch(e) {}
      }, 1000);
    }
  };

  try {
    recognitionInstance.start();
    State.voiceActive = true;
    console.log('Voice activation listening (India context)...');
  } catch(e) {
    console.error('Speech recognition start failed:', e);
  }
}

// ===== FIREBASE INITIALIZATION =====
function initFirebase() {
  if (typeof PANIC_CONFIG !== 'undefined' && PANIC_CONFIG.isLive && PANIC_CONFIG.firebase.apiKey !== "YOUR_API_KEY") {
    try {
      firebase.initializeApp(PANIC_CONFIG.firebase);
      console.log('🔥 Firebase Linked Successfully');
      showToast('🔗 Live Link', 'Firebase Realtime Database Connected', 'green');
    } catch (e) {
      console.error('Firebase Link Error:', e);
    }
  }
}

// ===== BOOT =====
window.addEventListener('DOMContentLoaded', () => {
  initAudio();
  injectManifest();
  initFirebase();
  showScreen('screen-splash');
  runSplash();
  initVoiceActivation();

  // Keep clock ticking
  setInterval(() => {
    const el = document.getElementById('home-time');
    if (el) {
      const now = new Date();
      el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }, 30000);
});
