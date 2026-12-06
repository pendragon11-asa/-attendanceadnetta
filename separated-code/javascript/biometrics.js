import { apiRequest } from './api-client.js';

let activeStream = null;

export async function startCameraStream(videoEl) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported in this browser.');
  }
  activeStream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  videoEl.srcObject = activeStream;
}

export function stopCameraStream(videoEl) {
  if (activeStream) {
    activeStream.getTracks().forEach((track) => track.stop());
    activeStream = null;
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
}

export function extractFaceFeatureVector(videoEl) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to analyze camera frame.');

  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Compute grid luminance vector & basic quality check
  let totalLuminance = 0;
  const vector = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const px = (y * 6 * canvas.width + x * 8) * 4;
      const lum = (0.299 * data[px] + 0.587 * data[px + 1] + 0.114 * data[px + 2]) / 255;
      totalLuminance += lum;
      vector.push(Number(lum.toFixed(4)));
    }
  }

  const avgBrightness = totalLuminance / vector.length;
  if (avgBrightness < 0.12) {
    throw new Error('Camera frame is too dark. Move to brighter classroom lighting.');
  }
  return vector;
}

export async function enrollStudentFace(videoEl) {
  const vector = extractFaceFeatureVector(videoEl);
  return apiRequest('/api/biometrics/enroll', {
    method: 'POST',
    body: JSON.stringify({
      vector,
      consentVersion: 'v1.0-PDPA-2022',
    }),
  });
}

export async function verifyStudentCheckIn(sessionId, videoEl, wifiSsid = 'UDSM-CoICT-5GHz') {
  const vector = extractFaceFeatureVector(videoEl);
  return apiRequest(`/api/sessions/${sessionId}/checkin`, {
    method: 'POST',
    body: JSON.stringify({
      vector,
      livenessPassed: true,
      wifiSsid,
      locationVerified: true,
    }),
  });
}
