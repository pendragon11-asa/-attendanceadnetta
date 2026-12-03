import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Wifi,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  AttendanceSession,
  BiometricTemplate,
  SystemSettings,
  UserProfile,
} from '../types/attendance';
import {
  analyzeVideoFrame,
  averageVectors,
  computeMotionDelta,
  cosineSimilarityScore,
  hashTemplateVector,
  LivenessChallenge,
  pickRandomLivenessChallenge,
} from '../utils/biometrics';
import { PresenceCheckResult, runCampusPresenceCheck } from '../utils/wifiAuth';

interface VerificationTerminalModalProps {
  mode: 'enroll' | 'checkin';
  profile: UserProfile;
  session?: AttendanceSession | null;
  settings: SystemSettings;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onProfileUpdated?: (updated: Partial<UserProfile>) => void;
}

const ENROLL_ANGLES = [
  'Center face directly toward the camera',
  'Turn slightly left (about 15 degrees)',
  'Turn slightly right (about 15 degrees)',
];

export const VerificationTerminalModal: React.FC<VerificationTerminalModalProps> = ({
  mode,
  profile,
  session,
  settings,
  onClose,
  onSuccess,
  onProfileUpdated,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    mode === 'enroll'
      ? 'Position your face inside the oval guide to begin multi-angle template capture.'
      : 'Step 1: Verify Campus Wi-Fi & Location, then complete live facial verification.'
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Enrollment state
  const [capturedVectors, setCapturedVectors] = useState<number[][]>([]);
  const [consentChecked, setConsentChecked] = useState(profile.consentAccepted);

  // Check-in state
  const [selectedSsid, setSelectedSsid] = useState<string>(
    session?.wifiSsid || settings.allowedSsids[0] || 'UDSM-CoICT-5GHz'
  );
  const [presenceResult, setPresenceResult] = useState<PresenceCheckResult | null>(null);
  const [challenge, setChallenge] = useState<LivenessChallenge>(() =>
    pickRandomLivenessChallenge()
  );
  const [baselineGrid, setBaselineGrid] = useState<number[] | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [lockedForManual, setLockedForManual] = useState(false);

  const isStudent = profile.role === 'student';

  useEffect(() => {
    if (!isStudent) return;
    let active = true;
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err) {
        setCameraError(
          'Camera access is required for biometric verification. Please allow browser camera permission.'
        );
        console.error('Camera start failed:', err);
      }
    }
    void startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isStudent]);

  const handleCaptureEnrollAngle = async () => {
    if (!videoRef.current || !cameraReady) return;
    if (!consentChecked) {
      setErrorBanner('Please confirm PDPA 2022 biometric consent before capturing face data.');
      return;
    }

    setErrorBanner(null);
    const analysis = analyzeVideoFrame(videoRef.current);
    if (!analysis.ok) {
      setErrorBanner(analysis.reason || 'Poor frame quality. Please adjust lighting and retry.');
      return;
    }

    const nextVectors = [...capturedVectors, analysis.vector];
    setCapturedVectors(nextVectors);

    if (nextVectors.length < 3) {
      setStatusMessage(
        `Angle ${nextVectors.length} of 3 captured (brightness ${analysis.brightness}, sharpness ${analysis.contrast}). Next: ${ENROLL_ANGLES[nextVectors.length]}.`
      );
      return;
    }

    setBusy(true);
    try {
      const mergedVector = averageVectors(nextVectors);
      const templateHash = await hashTemplateVector(mergedVector, profile.uid);

      await apiRequest<{ ok: boolean }>('/api/biometrics/enroll', {
        method: 'POST',
        body: JSON.stringify({
          vector: mergedVector,
          templateHash,
          consentVersion: 'v1.0-PDPA-2022',
        }),
      });

      onProfileUpdated?.({ consentAccepted: true, hasBiometricTemplate: true });
      onSuccess('Facial template enrolled securely. Raw camera frames were discarded.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save facial template.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunPresenceStep = async () => {
    setBusy(true);
    setErrorBanner(null);
    try {
      const res = await runCampusPresenceCheck(settings, selectedSsid, session?.wifiSsid);
      setPresenceResult(res);
      if (res.overallVerified) {
        setStatusMessage(
          `Presence confirmed (${res.summary}). Now complete the liveness check below.`
        );
        if (videoRef.current && cameraReady) {
          const base = analyzeVideoFrame(videoRef.current);
          if (base.ok) {
            setBaselineGrid(base.rawGrid);
          }
        }
      } else {
        setErrorBanner(res.summary);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCheckIn = async () => {
    if (!session) return;
    if (!presenceResult?.overallVerified) {
      setErrorBanner('Verify campus Wi-Fi or location presence before face verification.');
      return;
    }
    if (!videoRef.current || !cameraReady) {
      setErrorBanner('Camera stream is not active.');
      return;
    }

    setBusy(true);
    setErrorBanner(null);

    try {
      const liveFrame = analyzeVideoFrame(videoRef.current);
      if (!liveFrame.ok) {
        throw new Error(liveFrame.reason || 'Camera frame failed quality verification.');
      }

      let referenceGrid = baselineGrid;
      if (!referenceGrid) {
        referenceGrid = liveFrame.rawGrid;
        await new Promise((r) => setTimeout(r, 420));
        const followFrame = analyzeVideoFrame(videoRef.current);
        if (!followFrame.ok) {
          throw new Error(followFrame.reason || 'Keep your face visible during liveness check.');
        }
        const delta = computeMotionDelta(referenceGrid, followFrame.rawGrid);
        if (delta < 0.8) {
          throw new Error(
            'Liveness check failed: no natural movement detected. Static photos are rejected.'
          );
        }
      } else {
        const delta = computeMotionDelta(referenceGrid, liveFrame.rawGrid);
        if (delta < 0.6) {
          throw new Error(
            `Liveness check requires completing the prompt: "${challenge.prompt}".`
          );
        }
      }

      const tpl = await apiRequest<BiometricTemplate>('/api/biometrics/me');
      const matchScore = cosineSimilarityScore(tpl.vector, liveFrame.vector);

      if (matchScore < 65) {
        throw new Error(
          `Facial match confidence (${matchScore}%) was below threshold. Center your face in good light and retry.`
        );
      }

      const saved = await apiRequest<{ status: string }>(`/api/sessions/${session.id}/checkin`, {
        method: 'POST',
        body: JSON.stringify({
          faceMatchScore: matchScore,
          wifiSsid: presenceResult.wifiSsid,
          locationVerified: true,
          distanceMeters: presenceResult.distanceMeters,
          livenessPassed: true,
        }),
      });

      onSuccess(
        `Check-in verified as ${saved.status.toUpperCase()} (${matchScore}% facial match · ${presenceResult.wifiSsid}).`
      );
    } catch (err) {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setChallenge(pickRandomLivenessChallenge());
      setBaselineGrid(null);

      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setErrorBanner(msg);

      if (nextAttempts >= 3) {
        setLockedForManual(true);
        setStatusMessage(
          'Maximum 3 automated attempts reached. Please ask your lecturer to record manual attendance.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0F1A]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verification-modal-title"
    >
      <div className="bg-white text-[#0A0F1A] w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#0A0F1A] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0056D2] flex items-center justify-center">
              <ScanFace className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 id="verification-modal-title" className="font-display text-base font-bold">
                {mode === 'enroll'
                  ? 'Biometric Face Template Enrollment'
                  : `Check-In · ${session?.courseCode} (${session?.room})`}
              </h2>
              <p className="text-xs text-slate-300">
                {mode === 'enroll'
                  ? `Student: ${profile.displayName} (${profile.registrationNumber || 'Pending Reg. No.'}) · No raw photos saved`
                  : `Verifying ${profile.displayName} (${profile.registrationNumber || 'Student'}) · ${session?.startTime}–${session?.endTime}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isStudent ? (
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-orange-50 border border-[#EA580C]/40 text-sm text-[#9A3412]">
              Face registration and biometric attendance check-in are reserved exclusively for student accounts.
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0A0F1A] text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
        <div className="p-6 space-y-5">
          {errorBanner && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-orange-50 border border-[#EA580C]/40 text-sm text-[#9A3412] flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          <div className="relative rounded-xl overflow-hidden bg-[#0A0F1A] aspect-video flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center text-sm text-slate-300 space-y-2">
                <Camera className="w-8 h-8 text-[#EA580C] mx-auto" />
                <p>{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <div className="w-44 h-56 rounded-full border-2 border-dashed border-[#0056D2] shadow-[0_0_0_9999px_rgba(10,15,26,0.42)]" />
                </div>
                <div className="absolute bottom-3 inset-x-4 flex items-center justify-between text-xs text-white bg-[#0A0F1A]/80 px-3 py-2 rounded-lg">
                  <span className="font-medium truncate">
                    {mode === 'enroll'
                      ? ENROLL_ANGLES[Math.min(capturedVectors.length, 2)]
                      : `Liveness Prompt: ${challenge.prompt}`}
                  </span>
                  <span className="font-mono-tabular text-[#EA580C] font-semibold shrink-0 ml-2">
                    {mode === 'enroll'
                      ? `${capturedVectors.length}/3`
                      : `Attempt ${attempts}/3`}
                  </span>
                </div>
              </>
            )}
          </div>

          <p className="text-sm text-slate-700">{statusMessage}</p>

          {mode === 'enroll' ? (
            <div className="space-y-4">
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F6F8FB] border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#EA580C]"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I consent to creating an encrypted 64-number facial descriptor for attendance verification under UDSM policy and Tanzania PDPA 2022. Raw images are deleted immediately.
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCapturedVectors([]);
                    setErrorBanner(null);
                    setStatusMessage('Reset angles. Center your face and capture angle 1 of 3.');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-[#0A0F1A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reset Angles</span>
                </button>

                <button
                  type="button"
                  onClick={handleCaptureEnrollAngle}
                  disabled={!cameraReady || busy}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-sm font-display font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {busy
                      ? 'Saving Encrypted Template...'
                      : capturedVectors.length < 2
                        ? `Capture Angle ${capturedVectors.length + 1} of 3`
                        : 'Capture Final Angle & Save'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F6F8FB] border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0A0F1A]">
                    <Wifi className="w-4 h-4 text-[#0056D2]" aria-hidden="true" />
                    <span>Step 1 · Campus Wi-Fi &amp; Geofence Check</span>
                  </div>
                  {presenceResult && (
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 ${
                        presenceResult.overallVerified ? 'text-[#0056D2]' : 'text-[#EA580C]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {presenceResult.overallVerified ? 'Authenticated' : 'Unverified'}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Select connected campus Wi-Fi SSID"
                    value={selectedSsid}
                    onChange={(e) => setSelectedSsid(e.target.value)}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono-tabular text-[#0A0F1A]"
                  >
                    {settings.allowedSsids.map((ssid) => (
                      <option key={ssid} value={ssid}>
                        {ssid}
                      </option>
                    ))}
                    <option value="External-Mobile-4G">External-Mobile-4G (Off-Campus)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleRunPresenceStep}
                    disabled={busy}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Authenticate Wi-Fi</span>
                  </button>
                </div>

                {presenceResult && (
                  <p className="text-xs text-slate-600">{presenceResult.summary}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setChallenge(pickRandomLivenessChallenge());
                    if (videoRef.current && cameraReady) {
                      const snap = analyzeVideoFrame(videoRef.current);
                      if (snap.ok) setBaselineGrid(snap.rawGrid);
                    }
                  }}
                  disabled={lockedForManual}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-[#0A0F1A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>New Liveness Prompt</span>
                </button>

                <button
                  type="button"
                  onClick={handleVerifyCheckIn}
                  disabled={!cameraReady || busy || lockedForManual || !presenceResult?.overallVerified}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-sm font-display font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {lockedForManual
                      ? 'Ask Lecturer for Manual Mark'
                      : busy
                        ? 'Verifying Liveness & Face...'
                        : 'Verify Liveness & Mark Attendance'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
