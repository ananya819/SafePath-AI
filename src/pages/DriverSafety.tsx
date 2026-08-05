import { useRef, useState, useEffect, useCallback } from 'react';
import { Video, AlertTriangle, Eye, EyeOff, Activity, Moon, Wand2 } from 'lucide-react';

/**
 * SETUP (no downloads, no pip install, no Visual C++ build tools):
 * 1. npm install @mediapipe/tasks-vision
 * 2. That's it. The model file itself is fetched from Google's CDN at
 *    runtime (see MODEL_URL below) — no local model files needed.
 * 3. Serve over HTTPS (or localhost) — getUserMedia requires a secure context.
 *
 * This replaces face-api.js (68 landmarks, 2D) with MediaPipe Face Landmarker
 * (478 landmarks, 3D) — same idea as your Python/Streamlit build, but runs
 * 100% client-side in the browser, so there's no aiortc/av/build-tools mess.
 *
 * WHY THIS GENERALIZES ACROSS FACES:
 * Instead of a hardcoded EAR/MAR number tuned to one person, this runs a
 * short calibration pass at the start of each session (look at the camera
 * normally for ~3s) and derives thresholds *relative to that person's own
 * baseline*. Different eye shapes, face sizes, and camera distances all
 * wash out because we're comparing each person to themselves, not to a
 * fixed global number.
 */


import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';

// MediaPipe's official CDN-hosted WASM runtime + model — nothing to self-host.
const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const CALIBRATION_MS = 3500;
const EAR_RATIO = 0.72; // "closed" = eyes at 72% of this person's own open-eye baseline
const MAR_RATIO = 1.7; // "yawn" = mouth opens to 1.7x this person's own resting baseline
const NOD_DROP_RATIO = 0.09; // nose must dip at least 9% of face height below resting position
const NOD_RECOVER_RATIO = 0.04; // must come back within 4% of resting to count as "recovered"
const NOD_MAX_DIP_MS = 1500; // dip must complete (down + back up) within this window, else it's a lean/look-down, not a nod
const NOD_COOLDOWN_MS = 1500;
const RESTING_Y_SMOOTHING = 0.06; // how quickly the "normal head position" baseline adapts

type EyeState = 'unknown' | 'open' | 'closed' | 'no-face';
type Phase = 'idle' | 'calibrating' | 'monitoring';

// MediaPipe Face Landmarker index groups (478-point mesh)
const LEFT_EYE = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE = [362, 385, 387, 263, 373, 380];
const MOUTH = [61, 39, 0, 269, 291, 405, 17, 181]; // outer lip ring sample
const NOSE_TIP = 1;
const FACE_TOP = 10;
const FACE_BOTTOM = 152;

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(pts: { x: number; y: number }[], idx: number[]) {
  const p = idx.map((i) => pts[i]);
  const v1 = dist(p[1], p[5]);
  const v2 = dist(p[2], p[4]);
  const h = dist(p[0], p[3]);
  return (v1 + v2) / (2 * h);
}

function mouthAspectRatio(pts: { x: number; y: number }[]) {
  const p = MOUTH.map((i) => pts[i]);
  const v = dist(p[1], p[6]);
  const h = dist(p[0], p[4]);
  return v / h;
}

export default function DriverSafety() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);

  const closedSinceRef = useRef<number | null>(null);
  const yawnActiveRef = useRef(false);
  const restingNoseYRef = useRef<number | null>(null);
  const nodStateRef = useRef<'idle' | 'dipping'>('idle');
  const dipStartRef = useRef<number | null>(null);
  const dipPeakYRef = useRef(0);
  const nodCooldownRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alarmIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const detectingRef = useRef(false);

  // Calibration state — this is what makes it work across different faces
  const earBaselineRef = useRef<number | null>(null);
  const marBaselineRef = useRef<number | null>(null);
  const earThresholdRef = useRef(0.19); // sane fallback until calibrated
  const marThresholdRef = useRef(0.5);
  const calibSamplesRef = useRef<{ ear: number[]; mar: number[] }>({ ear: [], mar: [] });
  const calibStartRef = useRef<number | null>(null);

  // phase lives in both state (for UI re-renders) and a ref (so the
  // requestAnimationFrame loop always reads the LATEST value instead of
  // getting stuck with whatever phase was active when the loop started —
  // this is what was causing calibration to never finish.
  const phaseRef = useRef<Phase>('idle');
  const [modelsReady, setModelsReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [calibProgress, setCalibProgress] = useState(0);
  const [eyeState, setEyeState] = useState<EyeState>('unknown');
  const [closedSecs, setClosedSecs] = useState(0);
  const [yawns, setYawns] = useState(0);
  const [nods, setNods] = useState(0);
  const [alarmOn, setAlarmOn] = useState(false);
  const [alarmReason, setAlarmReason] = useState<'eyes' | 'yawn' | 'both' | null>(null);
  const [thresholdSecs, setThresholdSecs] = useState(2);
  const [yawnThreshold, setYawnThreshold] = useState(3);
  const [yawnAlarmActive, setYawnAlarmActive] = useState(false);
  const [calibratedOnce, setCalibratedOnce] = useState(false);

  const isActive = phase === 'monitoring';

  // Load the MediaPipe Face Landmarker model once on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(WASM_URL);
        const landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
        });
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelsReady(true);
        }
      } catch (err) {
        console.error('Model load failed:', err);
        if (!cancelled) {
          const detail = err instanceof Error ? err.message : String(err);
          setModelError(`Could not load the face detection model (${detail}).`);
        }
      }
    })();
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
    };
  }, []);

  const playAlarmBeep = useCallback(() => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      gain.gain.value = 0.15;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (err) {
      console.error('Alarm audio failed:', err);
    }
  }, []);

  const clearAlarm = useCallback(() => {
    setAlarmOn(false);
    setAlarmReason(null);
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
  }, []);

  const detectLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !canvas || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }
    if (detectingRef.current) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }
    detectingRef.current = true;

    try {
      const now = performance.now();
      const result: FaceLandmarkerResult = landmarker.detectForVideo(video, now);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

      const lm = result.faceLandmarks?.[0];

      if (lm && lm.length > 0) {
        const w = canvas.width;
        const h = canvas.height;
        const pts = lm.map((p) => ({ x: p.x * w, y: p.y * h }));

        const avgEar = (eyeAspectRatio(pts, LEFT_EYE) + eyeAspectRatio(pts, RIGHT_EYE)) / 2;
        const mar = mouthAspectRatio(pts);
        const faceHeight = dist(pts[FACE_TOP], pts[FACE_BOTTOM]) || 1;
        const nose = pts[NOSE_TIP];

        if (ctx) {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.5;
          [LEFT_EYE, RIGHT_EYE].forEach((idxGroup) => {
            ctx.beginPath();
            idxGroup.forEach((i, k) => {
              const p = pts[i];
              k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.stroke();
          });
          ctx.beginPath();
          MOUTH.forEach((i, k) => {
            const p = pts[i];
            k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.stroke();
        }

        // ---- CALIBRATION PHASE ----
        if (phaseRef.current === 'calibrating') {
          if (calibStartRef.current === null) calibStartRef.current = now;
          calibSamplesRef.current.ear.push(avgEar);
          calibSamplesRef.current.mar.push(mar);
          const elapsed = now - calibStartRef.current;
          setCalibProgress(Math.min(100, (elapsed / CALIBRATION_MS) * 100));

          if (elapsed >= CALIBRATION_MS) {
            const { ear, mar: marSamples } = calibSamplesRef.current;
            const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
            if (ear.length > 5) {
              earBaselineRef.current = avg(ear);
              earThresholdRef.current = earBaselineRef.current * EAR_RATIO;
            }
            if (marSamples.length > 5) {
              marBaselineRef.current = avg(marSamples);
              marThresholdRef.current = Math.max(marBaselineRef.current * MAR_RATIO, marBaselineRef.current + 0.05);
            }
            setCalibratedOnce(true);
            setPhase('monitoring');
          }
        }

        // ---- MONITORING PHASE ----
        if (phaseRef.current === 'monitoring') {
          if (avgEar < earThresholdRef.current) {
            if (closedSinceRef.current === null) closedSinceRef.current = now;
            setEyeState('closed');
          } else {
            closedSinceRef.current = null;
            setEyeState('open');
          }
          const secs = closedSinceRef.current ? (now - closedSinceRef.current) / 1000 : 0;
          setClosedSecs(secs);

          if (mar > marThresholdRef.current && !yawnActiveRef.current) {
            yawnActiveRef.current = true;
            setYawns((n) => {
              const next = n + 1;
              if (next >= yawnThreshold) setYawnAlarmActive(true);
              return next;
            });
          } else if (mar <= marThresholdRef.current) {
            yawnActiveRef.current = false;
          }

          // Nod detection: require an actual dip-then-recover shape, not just
          // "moved a lot within a window" — that old approach fired on normal
          // head jitter, typing, or glancing around.
          if (nodStateRef.current === 'idle') {
            // Slowly track the person's normal/resting head height so we
            // compare against THEIR baseline, not a fixed pixel value.
            if (restingNoseYRef.current === null) {
              restingNoseYRef.current = nose.y;
            } else {
              restingNoseYRef.current =
                restingNoseYRef.current * (1 - RESTING_Y_SMOOTHING) + nose.y * RESTING_Y_SMOOTHING;
            }
            const drop = nose.y - restingNoseYRef.current;
            if (drop > NOD_DROP_RATIO * faceHeight && !nodCooldownRef.current) {
              nodStateRef.current = 'dipping';
              dipStartRef.current = now;
              dipPeakYRef.current = nose.y;
            }
          } else {
            // Currently mid-dip: track how far down it went, and watch for recovery.
            dipPeakYRef.current = Math.max(dipPeakYRef.current, nose.y);
            const elapsedDip = now - (dipStartRef.current ?? now);
            const recovered = nose.y - (restingNoseYRef.current ?? nose.y) < NOD_RECOVER_RATIO * faceHeight;
            const dippedEnoughToCount =
              dipPeakYRef.current - (restingNoseYRef.current ?? 0) > NOD_DROP_RATIO * faceHeight;

            if (elapsedDip > NOD_MAX_DIP_MS) {
              // Took too long to come back up — this was a sustained lean/look-down
              // (e.g. checking a phone), not a nod. Don't count it.
              nodStateRef.current = 'idle';
            } else if (recovered && dippedEnoughToCount) {
              setNods((n) => n + 1);
              nodCooldownRef.current = true;
              nodStateRef.current = 'idle';
              setTimeout(() => (nodCooldownRef.current = false), NOD_COOLDOWN_MS);
            }
          }

          const eyesAlarm = secs >= thresholdSecs;
          const shouldAlarm = eyesAlarm || yawnAlarmActive;
          setAlarmOn(shouldAlarm);
          setAlarmReason(eyesAlarm && yawnAlarmActive ? 'both' : eyesAlarm ? 'eyes' : yawnAlarmActive ? 'yawn' : null);
          if (shouldAlarm && !alarmIntervalRef.current) {
            playAlarmBeep();
            alarmIntervalRef.current = setInterval(playAlarmBeep, 600);
          } else if (!shouldAlarm && alarmIntervalRef.current) {
            clearInterval(alarmIntervalRef.current);
            alarmIntervalRef.current = null;
          }
        }
      } else if (phaseRef.current === 'monitoring') {
        setEyeState('no-face');
        closedSinceRef.current = null;
        setClosedSecs(0);
        const shouldAlarm = yawnAlarmActive;
        setAlarmOn(shouldAlarm);
        setAlarmReason(shouldAlarm ? 'yawn' : null);
        if (shouldAlarm && !alarmIntervalRef.current) {
          playAlarmBeep();
          alarmIntervalRef.current = setInterval(playAlarmBeep, 600);
        } else if (!shouldAlarm && alarmIntervalRef.current) {
          clearInterval(alarmIntervalRef.current);
          alarmIntervalRef.current = null;
        }
      }
    } catch (err) {
      console.error('Detection frame failed:', err);
    } finally {
      detectingRef.current = false;
      rafRef.current = requestAnimationFrame(detectLoop);
    }
  }, [phase, thresholdSecs, yawnThreshold, yawnAlarmActive, playAlarmBeep]);

  const startCamera = useCallback(async () => {
    if (!modelsReady) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 400, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (canvasRef.current) {
          canvasRef.current.width = videoRef.current.videoWidth || 640;
          canvasRef.current.height = videoRef.current.videoHeight || 400;
        }
      }
      setYawns(0);
      setNods(0);
      restingNoseYRef.current = null;
      nodStateRef.current = 'idle';
      dipStartRef.current = null;
      dipPeakYRef.current = 0;
      closedSinceRef.current = null;
      calibSamplesRef.current = { ear: [], mar: [] };
      calibStartRef.current = null;
      setCalibProgress(0);
      setYawnAlarmActive(false);
      clearAlarm();
      setModelError(null);
      setPhase('calibrating');
      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      console.error('Camera access failed:', err);
      setModelError('Camera access was denied or is unavailable.');
    }
  }, [modelsReady, detectLoop, clearAlarm]);

  const recalibrate = useCallback(() => {
    calibSamplesRef.current = { ear: [], mar: [] };
    calibStartRef.current = null;
    setCalibProgress(0);
    clearAlarm();
    setYawns(0);
    setYawnAlarmActive(false);
    setPhase('calibrating');
  }, [clearAlarm]);

  const acknowledgeAlarm = useCallback(() => {
    closedSinceRef.current = null;
    setClosedSecs(0);
    setYawns(0);
    setYawnAlarmActive(false);
    clearAlarm();
  }, [clearAlarm]);

  const stopMonitoring = useCallback(() => {
    setPhase('idle');
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    clearAlarm();
    setYawnAlarmActive(false);
    setEyeState('unknown');
    setClosedSecs(0);
  }, [clearAlarm]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (alarmIntervalRef.current) clearInterval(alarmIntervalRef.current);
    };
  }, []);

  return (
    <div className="max-w-4xl mx-auto py-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-100 flex items-center gap-3 mb-2">
            <Video className="w-8 h-8 text-blue-500" />
            Driver Monitor
          </h1>
          <p className="text-slate-400">
            {modelsReady
              ? 'Real-time drowsiness and distraction detection — calibrated per person.'
              : modelError || 'Loading detection model…'}
          </p>
        </div>

        <button
          onClick={isActive || phase === 'calibrating' ? stopMonitoring : startCamera}
          disabled={!modelsReady}
          className={`px-6 py-3 rounded-xl font-bold transition-all shadow-lg disabled:opacity-40 disabled:cursor-not-allowed ${
            isActive || phase === 'calibrating'
              ? 'bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20'
              : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-500/20'
          }`}
        >
          {isActive || phase === 'calibrating' ? 'Stop Monitoring' : calibratedOnce ? 'Start Monitoring' : 'Start & Calibrate'}
        </button>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl relative aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover scale-x-[-1] ${phase !== 'idle' ? 'block' : 'hidden'}`}
          />
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 w-full h-full scale-x-[-1] ${phase !== 'idle' ? 'block' : 'hidden'}`}
          />

          {phase === 'idle' && (
            <div className="text-center p-6 text-slate-500">
              <Video className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="font-medium text-slate-300">Camera Inactive</p>
              <p className="text-sm mt-2">
                {modelsReady ? "Click 'Start & Calibrate' to activate your camera." : 'Loading model, please wait…'}
              </p>
            </div>
          )}

          {phase === 'calibrating' && (
            <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center gap-4 text-center px-6">
              <Wand2 className="w-10 h-10 text-blue-400" />
              <p className="text-slate-100 font-bold text-lg">Calibrating to your face…</p>
              <p className="text-slate-400 text-sm max-w-xs">
                Look at the camera normally, eyes open, mouth relaxed, for a few seconds.
              </p>
              <div className="w-48 bg-slate-800 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-blue-500 transition-all duration-150"
                  style={{ width: `${calibProgress}%` }}
                />
              </div>
            </div>
          )}

          {alarmOn && (
            <div className="absolute inset-0 bg-red-500/20 border-4 border-red-500 flex flex-col items-center justify-center gap-4 animate-pulse">
              <div className="bg-red-500 text-white px-8 py-4 rounded-2xl font-black text-2xl flex items-center gap-3 shadow-2xl shadow-red-500/50 text-center">
                <AlertTriangle className="w-8 h-8 shrink-0" />
                {alarmReason === 'yawn' && `STOP YAWNING! WAKE UP! (${yawns} yawns)`}
                {alarmReason === 'eyes' && `WAKE UP! EYES CLOSED ${closedSecs.toFixed(1)}s`}
                {alarmReason === 'both' && `WAKE UP! EYES CLOSED & YAWNING`}
              </div>
              <button
                onClick={acknowledgeAlarm}
                className="px-5 py-2 rounded-xl bg-white text-red-600 font-bold shadow-lg hover:bg-red-50 transition-colors"
              >
                I'm Awake — Dismiss
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <h3 className="text-slate-400 font-medium mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4" /> System Status
            </h3>

            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-300">Eyes closed for</span>
                  <span className={alarmOn ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {isActive ? `${closedSecs.toFixed(1)}s` : '--'}
                  </span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${alarmOn ? 'bg-red-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.min(100, (closedSecs / thresholdSecs) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex justify-between text-sm">
                <span className="text-slate-300 flex items-center gap-2">
                  <Moon className="w-4 h-4" /> Yawns
                </span>
                <span className="text-slate-100 font-bold">{yawns}</span>
              </div>

              <div className="flex justify-between text-sm">
                <span className="text-slate-300 flex items-center gap-2">
                  <Activity className="w-4 h-4" /> Head nods
                </span>
                <span className="text-slate-100 font-bold">{nods}</span>
              </div>

              <div className="pt-4 border-t border-slate-800">
                <div className="flex items-center gap-3 text-slate-300">
                  {eyeState === 'closed' ? (
                    <EyeOff className="w-5 h-5 text-red-500" />
                  ) : (
                    <Eye className="w-5 h-5 text-emerald-500" />
                  )}
                  <span className="font-medium">
                    {phase === 'idle'
                      ? 'System Offline'
                      : phase === 'calibrating'
                      ? 'Calibrating…'
                      : eyeState === 'no-face'
                      ? 'No face detected'
                      : alarmOn
                      ? 'Attention Required'
                      : 'Driver Alert'}
                  </span>
                </div>
              </div>

              {isActive && (
                <button
                  onClick={recalibrate}
                  className="w-full text-xs text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1 pt-2"
                >
                  <Wand2 className="w-3 h-3" /> Recalibrate (lighting changed, different person, etc.)
                </button>
              )}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <label className="text-slate-400 text-sm font-medium block mb-2">
              Eyes-closed alarm threshold: <span className="text-slate-200">{thresholdSecs.toFixed(1)}s</span>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              step={0.5}
              value={thresholdSecs}
              onChange={(e) => setThresholdSecs(parseFloat(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <label className="text-slate-400 text-sm font-medium block mb-2">
              Yawn alarm threshold: <span className="text-slate-200">{yawnThreshold} yawns</span>
            </label>
            <input
              type="range"
              min={2}
              max={8}
              step={1}
              value={yawnThreshold}
              onChange={(e) => setYawnThreshold(parseInt(e.target.value, 10))}
              className="w-full"
            />
            <p className="text-xs text-slate-500 mt-2">
              Alarm sounds once this many yawns are detected. Use "I'm Awake" on the alert to reset the count.
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
            <AlertTriangle className="w-5 h-5 text-amber-500 mb-2" />
            <p>
              Uses on-device MediaPipe Face Landmarker (478 points) — no video data leaves your browser.
              Thresholds are calibrated to whoever is using the camera in this session.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}