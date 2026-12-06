import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  AttemptStatus,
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
  const registeredWifis = settings.wifiNetworks || [];
  const [selectedSsid, setSelectedSsid] = useState<string>(() => {
    if (
      session?.wifiSsid &&
      registeredWifis.some((w) => w.ssid.toLowerCase() === session.wifiSsid.toLowerCase())
    ) {
      return session.wifiSsid;
    }
    return registeredWifis[0]?.ssid || '';
  });
  const [presenceResult, setPresenceResult] = useState<PresenceCheckResult | null>(null);
  const [challenge, setChallenge] = useState<LivenessChallenge>(() =>
    pickRandomLivenessChallenge()
  );
  const [baselineGrid, setBaselineGrid] = useState<number[] | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [lockedForManual, setLockedForManual] = useState(false);

  const isStudent = profile.role === 'student';

  useEffect(() => {
    if (!isStudent || mode !== 'checkin' || !session?.id) return;
    let active = true;
    async function loadAttemptState() {
      try {
        const res = await apiRequest<AttemptStatus>(
          `/api/sessions/${session!.id}/attempt-status`
        );
        if (!active) return;
        setAttempts(res.attempts);
        if (res.escalated) {
          setLockedForManual(true);
          setStatusMessage(
            'Maximum 3 automated attempts reached. Your verification has been flagged and routed to your lecturer for a manual mark.'
          );
        }
      } catch {
        // Ignore transient fetch errors
      }
    }
    void loadAttemptState();
    return () => {
      active = false;
    };
  }, [isStudent, mode, session]);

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

  const handleDeleteOwnTemplate = async () => {
    setBusy(true);
    setErrorBanner(null);
    try {
      await apiRequest(`/api/biometrics/${profile.uid}`, { method: 'DELETE' });
      onProfileUpdated?.({ hasBiometricTemplate: false });
      setCapturedVectors([]);
      onSuccess('Your encrypted facial template was deleted as requested.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to delete facial template.');
    } finally {
      setBusy(false);
    }
  };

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
    if (!presenceResult?.overallVerified || !presenceResult.wifiAuthorized || !presenceResult.geofenceVerified) {
      setErrorBanner('Connect to a registered campus Wi-Fi network and verify GPS location within its coverage radius before taking attendance.');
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
          latitude: presenceResult.latitude,
          longitude: presenceResult.longitude,
          locationVerified: true,
          distanceMeters: presenceResult.distanceMeters,
          livenessPassed: true,
        }),
      });

      onSuccess(
        `Check-in verified as ${saved.status.toUpperCase()} (${matchScore}% facial match · ${presenceResult.wifiSsid} · ${presenceResult.distanceMeters}m GPS).`
      );
    } catch (err) {
      const typed = err as Error & { status?: number };
      const msg = typed instanceof Error ? typed.message : 'Verification failed.';
      setChallenge(pickRandomLivenessChallenge());
      setBaselineGrid(null);

      // Do not escalate Wi-Fi/GPS rejections (HTTP 403) into biometric manual fallback
      if (typed.status !== 403) {
        try {
          const tracked = await apiRequest<AttemptStatus>(
            `/api/sessions/${session.id}/checkin-failed`,
            {
              method: 'POST',
              body: JSON.stringify({ reason: msg }),
            }
          );
          setAttempts(tracked.attempts);
          if (tracked.escalated) {
            setLockedForManual(true);
            setStatusMessage(
              'Maximum 3 automated attempts reached. Flagged and routed to your lecturer for manual review.'
            );
          }
        } catch {
          const nextAttempts = attempts + 1;
          setAttempts(nextAttempts);
          if (nextAttempts >= 3) {
            setLockedForManual(true);
            setStatusMessage(
              'Maximum 3 automated attempts reached. Flagged and routed to your lecturer for manual review.'
            );
          }
        }
      } else {
        setPresenceResult(null);
      }

      setErrorBanner(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040812]/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verification-modal-title"
    >
      <div className="bg-[#07152B]/60 backdrop-blur-xl text-white w-full max-w-2xl rounded-2xl border border-[#60A5FA]/35 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden my-auto">
        <div className="bg-white/[0.06] border-b border-white/15 text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0056D2]/85 border border-white/25 flex items-center justify-center">
              <ScanFace className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 id="verification-modal-title" className="font-display text-base font-bold text-white">
                {mode === 'enroll'
                  ? 'Biometric Face Template Enrollment'
                  : `Check-In · ${session?.courseCode} (${session?.room})`}
              </h2>
              <p className="text-xs text-slate-200">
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
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isStudent ? (
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-[#EA580C]/20 border border-[#EA580C]/50 text-sm text-orange-100">
              Face registration and biometric attendance check-in are reserved exclusively for student accounts.
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
        <div className="p-6 space-y-5">
          {errorBanner && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#EA580C]/25 border border-[#EA580C]/60 text-sm text-orange-100 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[#FB923C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          <div className="relative rounded-xl overflow-hidden bg-[#0A0F1A]/80 border border-white/15 aspect-video flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center text-sm text-slate-200 space-y-2">
                <Camera className="w-8 h-8 text-[#FB923C] mx-auto" />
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
                  <div className="w-44 h-56 rounded-full border-2 border-dashed border-[#38BDF8] shadow-[0_0_0_9999px_rgba(10,15,26,0.42)]" />
                </div>
                <div className="absolute bottom-3 inset-x-4 flex items-center justify-between text-xs text-white bg-[#0A0F1A]/75 backdrop-blur-sm border border-white/15 px-3 py-2 rounded-lg">
                  <span className="font-medium truncate">
                    {mode === 'enroll'
                      ? ENROLL_ANGLES[Math.min(capturedVectors.length, 2)]
                      : `Liveness Prompt: ${challenge.prompt}`}
                  </span>
                  <span className="font-mono-tabular text-[#FB923C] font-semibold shrink-0 ml-2">
                    {mode === 'enroll'
                      ? `${capturedVectors.length}/3`
                      : `Attempt ${attempts}/3`}
                  </span>
                </div>
              </>
            )}
          </div>

          <p className="text-sm text-slate-200">{statusMessage}</p>

          {mode === 'enroll' ? (
            <div className="space-y-4">
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-white/[0.06] border border-white/15 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#38BDF8]"
                />
                <span className="text-xs text-slate-200 leading-relaxed">
                  I consent to creating an encrypted 64-number facial descriptor for attendance verification under UDSM policy and Tanzania PDPA 2022. Raw images are deleted immediately.
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCapturedVectors([]);
                      setErrorBanner(null);
                      setStatusMessage('Reset angles. Center your face and capture angle 1 of 3.');
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-white/25 bg-white/[0.06] text-sm font-semibold text-white hover:bg-white/15 flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Reset Angles</span>
                  </button>

                  {profile.hasBiometricTemplate && (
                    <button
                      type="button"
                      onClick={handleDeleteOwnTemplate}
                      disabled={busy}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#FB923C]/50 bg-[#EA580C]/15 text-xs font-semibold text-orange-200 hover:bg-[#EA580C]/25 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete My Template</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCaptureEnrollAngle}
                  disabled={!cameraReady || busy}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] disabled:opacity-50 text-white text-sm font-display font-semibold flex items-center gap-2 cursor-pointer"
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
              <div className="p-4 rounded-xl bg-white/[0.06] border border-white/15 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Wifi className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                    <span>Step 1 · Registered Wi-Fi &amp; Wi-Fi GPS Check</span>
                  </div>
                  {presenceResult && (
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 ${
                        presenceResult.overallVerified ? 'text-[#34D399]' : 'text-[#FB923C]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {presenceResult.overallVerified ? 'Wi-Fi & GPS Verified' : 'Blocked'}
                    </span>
                  )}
                </div>

                {registeredWifis.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#EA580C]/20 border border-[#EA580C]/50 text-xs text-orange-100">
                    No registered campus Wi-Fi networks have been configured yet. Attendance is blocked until an administrator or lecturer registers a Wi-Fi network with its GPS coordinates.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        aria-label="Select connected campus Wi-Fi SSID"
                        value={selectedSsid}
                        onChange={(e) => {
                          setSelectedSsid(e.target.value);
                          setPresenceResult(null);
                          setErrorBanner(null);
                        }}
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-white/25 bg-[#0A0F1A]/75 text-sm font-mono-tabular text-white"
                      >
                        {registeredWifis.map((w) => (
                          <option key={w.id} value={w.ssid} className="bg-[#0A0F1A] text-white">
                            {w.ssid} · {w.locationName} ({w.radiusMeters}m GPS)
                          </option>
                        ))}
                        <option value="Unregistered-WiFi" className="bg-[#0A0F1A] text-white">
                          Not connected / External Wi-Fi (Blocked)
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={handleRunPresenceStep}
                        disabled={busy}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                      >
                        <MapPin className="w-4 h-4" />
                        <span>Verify Wi-Fi &amp; GPS</span>
                      </button>
                    </div>

                    {presenceResult && (
                      <div className="text-xs text-slate-200 space-y-1">
                        <p>{presenceResult.summary}</p>
                        {presenceResult.latitude !== undefined && presenceResult.longitude !== undefined && (
                          <p className="font-mono-tabular text-[11px] text-slate-300">
                            Device GPS: {presenceResult.latitude}, {presenceResult.longitude} · Distance to Wi-Fi AP: {presenceResult.distanceMeters}m
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {lockedForManual && (
                <div className="p-4 rounded-xl bg-[#EA580C]/20 border border-[#EA580C]/50 text-xs text-orange-100 space-y-1">
                  <div className="font-bold uppercase text-[#FB923C]">
                    Flagged for Lecturer Manual Review (3/3 Attempts)
                  </div>
                  <p>
                    To resist false rejections under difficult lighting or campus Wi-Fi load, your check-in attempt has been flagged and routed directly to {session?.lecturerName || 'your course lecturer'} in the live roster.
                  </p>
                </div>
              )}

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
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-white/25 bg-white/[0.06] text-sm font-semibold text-white hover:bg-white/15 flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>New Liveness Prompt</span>
                </button>

                <button
                  type="button"
                  onClick={handleVerifyCheckIn}
                  disabled={!cameraReady || busy || lockedForManual || !presenceResult?.overallVerified}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0056D2] hover:bg-[#0044A8] disabled:opacity-50 text-white text-sm font-display font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {lockedForManual
                      ? 'Flagged for Lecturer Review'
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
