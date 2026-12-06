import { apiRequest, clearSession, getSessionUser } from './api-client.js';
import {
  enrollStudentFace,
  startCameraStream,
  stopCameraStream,
  verifyStudentCheckIn,
} from './biometrics.js';

const sessionsListEl = document.getElementById('sessions-list');
const detailEl = document.getElementById('session-detail');
const rosterEl = document.getElementById('session-roster');
const checkinBtn = document.getElementById('checkin-btn');
const exportCsvBtn = document.getElementById('export-csv-btn');
const enrollBtn = document.getElementById('open-enroll-btn');
const bioModal = document.getElementById('biometric-modal');
const bioVideo = document.getElementById('bio-video');
const bioStatus = document.getElementById('bio-status');
const bioCaptureBtn = document.getElementById('bio-capture-btn');

let allSessions = [];
let selectedSession = null;
let currentRecords = [];
let biometricMode = 'enroll';

function renderSessions() {
  if (!sessionsListEl) return;
  const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
  const status = document.getElementById('filter-status')?.value || 'all';
  const type = document.getElementById('filter-type')?.value || 'all';

  const filtered = allSessions.filter((s) => {
    if (status !== 'all' && s.status !== status) return false;
    if (type !== 'all' && s.sessionType !== type) return false;
    if (q && !`${s.courseCode} ${s.courseTitle} ${s.room}`.toLowerCase().includes(q)) return false;
    return true;
  });

  sessionsListEl.replaceChildren();
  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No sessions match the selected filters.';
    sessionsListEl.appendChild(empty);
    return;
  }

  for (const s of filtered) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `session-row ${selectedSession?.id === s.id ? 'is-selected' : ''}`;

    const left = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `${s.courseCode} — ${s.courseTitle}`;
    const meta = document.createElement('div');
    meta.style.fontSize = '0.8rem';
    meta.style.color = '#475569';
    meta.textContent = `${s.room} · ${s.startTime}–${s.endTime} · ${s.wifiSsid}`;
    left.append(title, meta);

    const badge = document.createElement('span');
    badge.className = `status-badge status-${s.status}`;
    badge.textContent = s.status;

    btn.append(left, badge);
    btn.addEventListener('click', () => selectSession(s));
    sessionsListEl.appendChild(btn);
  }
}

async function selectSession(session) {
  selectedSession = session;
  renderSessions();

  if (detailEl) {
    detailEl.replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = `${session.courseCode}: ${session.courseTitle}`;
    const meta = document.createElement('div');
    meta.textContent = `${session.room} (${session.sessionType}) · ${session.dateStr} ${session.startTime}–${session.endTime}`;
    detailEl.append(heading, meta);
  }

  const user = getSessionUser();
  const isStudent = !user || user.role === 'student';
  checkinBtn?.classList.toggle('hidden', !isStudent || session.status !== 'open');
  exportCsvBtn?.classList.remove('hidden');

  try {
    currentRecords = await apiRequest(`/api/sessions/${session.id}/records`);
    renderRoster();
  } catch {
    currentRecords = [];
    renderRoster();
  }
}

function renderRoster() {
  if (!rosterEl) return;
  rosterEl.replaceChildren();
  if (currentRecords.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No check-ins recorded for this session yet.';
    rosterEl.appendChild(empty);
    return;
  }

  for (const r of currentRecords) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;padding:0.45rem 0;border-bottom:1px solid #E2E8F0;';
    const who = document.createElement('span');
    who.textContent = `${r.studentName} (${r.registrationNumber})`;
    const stat = document.createElement('strong');
    stat.textContent = r.status.toUpperCase();
    row.append(who, stat);
    rosterEl.appendChild(row);
  }
}

async function refreshSessions() {
  try {
    allSessions = await apiRequest('/api/sessions');
    renderSessions();
    if (!selectedSession && allSessions.length > 0) {
      await selectSession(allSessions[0]);
    }
  } catch (err) {
    console.error('Session refresh failed:', err);
  }
}

document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.getAttribute('data-view');
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('is-active', b === btn));
    document.getElementById('live-view')?.classList.toggle('hidden', view !== 'live');
    document.getElementById('admin-view')?.classList.toggle('hidden', view !== 'admin');
  });
});

['filter-search', 'filter-status', 'filter-type'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', renderSessions);
});

document.getElementById('refresh-sessions-btn')?.addEventListener('click', refreshSessions);
document.getElementById('signout-btn')?.addEventListener('click', () => {
  clearSession();
  window.location.assign('./login.html');
});

async function openBiometricModal(mode) {
  biometricMode = mode;
  bioModal?.classList.remove('hidden');
  try {
    await startCameraStream(bioVideo);
    if (bioStatus) {
      bioStatus.textContent = mode === 'enroll'
        ? 'Look directly at the camera to enroll your student face template.'
        : `Verify your face to check in to ${selectedSession?.courseCode || 'session'}.`;
    }
  } catch (err) {
    if (bioStatus) bioStatus.textContent = err.message;
  }
}

enrollBtn?.addEventListener('click', () => openBiometricModal('enroll'));
checkinBtn?.addEventListener('click', () => openBiometricModal('checkin'));
document.getElementById('close-bio-modal')?.addEventListener('click', () => {
  stopCameraStream(bioVideo);
  bioModal?.classList.add('hidden');
});

bioCaptureBtn?.addEventListener('click', async () => {
  try {
    if (biometricMode === 'enroll') {
      await enrollStudentFace(bioVideo);
      if (bioStatus) bioStatus.textContent = 'Student facial template enrolled successfully.';
    } else if (selectedSession) {
      await verifyStudentCheckIn(selectedSession.id, bioVideo, selectedSession.wifiSsid);
      if (bioStatus) bioStatus.textContent = 'Check-in verified (Face + Wi-Fi)!';
      await selectSession(selectedSession);
    }
  } catch (err) {
    if (bioStatus) bioStatus.textContent = err.message;
  }
});

exportCsvBtn?.addEventListener('click', () => {
  if (!selectedSession) return;
  const header = 'registrationNumber,studentName,status,method,wifiSsid\n';
  const rows = currentRecords
    .map((r) => `"${r.registrationNumber}","${r.studentName}","${r.status}","${r.method}","${r.wifiSsid || ''}"`)
    .join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${selectedSession.courseCode.replace(/\s+/g, '_')}_attendance.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

void refreshSessions();
