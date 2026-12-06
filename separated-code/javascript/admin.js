import { apiRequest } from './api-client.js';

document.getElementById('single-student-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const regNumber = document.getElementById('stu-reg').value.trim();
  const fullName = document.getElementById('stu-name').value.trim();
  const programme = document.getElementById('stu-prog').value.trim();

  await apiRequest('/api/official-students/bulk', {
    method: 'POST',
    body: JSON.stringify({
      students: [{ regNumber, fullName, programme, yearOfStudy: 'Year 3', academicStatus: 'active' }],
    }),
  });
  e.target.reset();
});

document.getElementById('csv-upload')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const students = lines.slice(1).map((line) => {
    const [regNumber, fullName, programme = 'BSc in Computer Science', yearOfStudy = 'Year 3'] =
      line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    return { regNumber, fullName, programme, yearOfStudy, academicStatus: 'active' };
  }).filter((s) => s.regNumber && s.fullName);

  if (students.length > 0) {
    await apiRequest('/api/official-students/bulk', {
      method: 'POST',
      body: JSON.stringify({ students }),
    });
  }
});

document.getElementById('create-venue-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('venue-name').value.trim();
  const wifiSsid = document.getElementById('venue-ssid').value.trim();

  await apiRequest('/api/venues', {
    method: 'POST',
    body: JSON.stringify({
      name,
      building: 'CoICT Block',
      campusZone: 'CoICT Kijitonyama',
      wifiSsid,
      capacity: 100,
    }),
  });
  e.target.reset();
});

document.getElementById('create-session-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const courseCode = document.getElementById('sess-code').value.trim();
  const room = document.getElementById('sess-room').value.trim();
  const startTime = document.getElementById('sess-start').value;
  const endTime = document.getElementById('sess-end').value;

  await apiRequest('/api/sessions', {
    method: 'POST',
    body: JSON.stringify({
      courseCode,
      courseTitle: `${courseCode} Lecture`,
      programme: 'BSc in Computer Science',
      sessionType: 'lecture',
      room,
      wifiSsid: 'UDSM-CoICT-5GHz',
      dateStr: new Date().toISOString().slice(0, 10),
      startTime,
      endTime,
      status: 'open',
    }),
  });
  e.target.reset();
});
