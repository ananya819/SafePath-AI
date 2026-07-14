import { useRef, useState, useEffect, useCallback } from 'react';
import * as faceapi from 'face-api.js';
import { Video, AlertTriangle, Eye, EyeOff, Activity, Moon } from 'lucide-react';

/**
 * SETUP (one-time):
 * 1. npm install face-api.js
 * 2. Download the tiny_face_detector + face_landmark_68_tiny model weight files and
 *    place them in /public/models — get them from:
 *    https://github.com/justadudewhohacks/face-api.js/tree/master/weights
 *    (self-host these; don't rely on a CDN in production — see MODEL_URL below)
 * 3. Serve over HTTPS (or localhost) — getUserMedia requires a secure context.
 *
 * Required files in /public/models (exactly these four, no others needed):
 *   tiny_face_detector_model-weights_manifest.json
 *   tiny_face_detector_model-shard1
 *   face_landmark_68_tiny_model-weights_manifest.json
 *   face_landmark_68_tiny_model-shard1
 */

const MODEL_URL = '/models'; // folder inside /public containing the weight files

// Eye Aspect Ratio below this = eyes considered closed. Mouth Aspect Ratio above this = yawn.
const EAR_THRESHOLD = 0.21;
const MAR_THRESHOLD = 0.55;
const NOD_VERTICAL_PX = 18; // nose movement (px) within NOD_WINDOW_MS to count as a nod
const NOD_WINDOW_MS = 1200;
const NOD_COOLDOWN_MS = 1500;

type EyeState = 'unknown' | 'open' | 'closed' | 'no-face';

function dist(a: faceapi.Point, b: faceapi.Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(eye: faceapi.Point[]) {
  const v1 = dist(eye[1], eye[5]);
  const v2 = dist(eye[2], eye[4]);
  const h = dist(eye[0], eye[3]);
  return (v1 + v2) / (2 * h);
}

function mouthAspectRatio(mouth: faceapi.Point[]) {
  const v = dist(mouth[2], mouth[10]);
  const h = dist(mouth[0], mouth[6]);
  return v / h;
}

export default function DriverSafety() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const closedSinceRef = useRef<number | null>(null);
  const yawnActiveRef = useRef(false);
  const noseHistoryRef = useRef<{ y: number; t: number }[]>([]);
  const nodCooldownRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alarmIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const detectingRef = useRef(false); // prevents overlapping detectSingleFace calls

  const [modelsReady, setModelsReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [eyeState, setEyeState] = useState<EyeState>('unknown');
  const [closedSecs, setClosedSecs] = useState(0);
  const [yawns, setYawns] = useState(0);
  const [nods, setNods] = useState(0);
  const [alarmOn, setAlarmOn] = useState(false);
  const [alarmReason, setAlarmReason] = useState<'eyes' | 'yawn' | 'both' | null>(null);
  const [thresholdSecs, setThresholdSecs] = useState(2); // eyes-closed alarm threshold
  const [yawnThreshold, setYawnThreshold] = useState(3); // number of yawns before alarm
  const [yawnAlarmActive, setYawnAlarmActive] = useState(false); // stays true until acknowledged

  // Load models once on mount
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // Sanity-check the manifest is actually reachable & valid JSON before
        // handing it to face-api.js, so we get a clear error instead of a
        // generic "failed to fetch" deep inside the library.
        const manifestRes = await fetch(`${MODEL_URL}/tiny_face_detector_model-weights_manifest.json`);
        if (!manifestRes.ok) {
          throw new Error(
            `tiny_face_detector manifest returned HTTP ${manifestRes.status}. ` +
              `Make sure the four model files sit directly inside /public/models.`
          );
        }
        // Will throw if the file isn't valid JSON (e.g. an HTML error page was saved by mistake)
        await manifestRes.clone().json();

        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        await faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL);

        if (!cancelled) setModelsReady(true);
      } catch (err) {
        // Log the REAL error so it's visible in DevTools console, not just the friendly UI message
        console.error('Model load failed:', err);
        if (!cancelled) {
          const detail = err instanceof Error ? err.message : String(err);
          setModelError(`Could not load the face detection model (${detail}).`);
        }
      }
    })();

    return () => {
      cancelled = true;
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

  const detectLoop = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }

    // Guard against overlapping async detections piling up if a frame is slow
    if (detectingRef.current) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }
    detectingRef.current = true;

    try {
      const ctx = canvas.getContext('2d');
      const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 224 });
      const result = await faceapi.detectSingleFace(video, options).withFaceLandmarks(true);

      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (result) {
        const lm = result.landmarks;
        const leftEye = lm.getLeftEye();
        const rightEye = lm.getRightEye();
        const mouth = lm.getMouth();
        const noseArr = lm.getNose();
        const nose = noseArr[Math.min(3, noseArr.length - 1)]; // defensive index

        const avgEar = (eyeAspectRatio(leftEye) + eyeAspectRatio(rightEye)) / 2;
        const mar = mouthAspectRatio(mouth);

        if (ctx) {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.5;
          [leftEye, rightEye, mouth].forEach((pts) => {
            ctx.beginPath();
            pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
            ctx.closePath();
            ctx.stroke();
          });
        }

        const now = performance.now();

        // Eye closure tracking
        if (avgEar < EAR_THRESHOLD) {
          if (closedSinceRef.current === null) closedSinceRef.current = now;
          setEyeState('closed');
        } else {
          closedSinceRef.current = null;
          setEyeState('open');
        }
        const secs = closedSinceRef.current ? (now - closedSinceRef.current) / 1000 : 0;
        setClosedSecs(secs);

        // Yawn detection (rising edge only, so one yawn = one count)
        if (mar > MAR_THRESHOLD && !yawnActiveRef.current) {
          yawnActiveRef.current = true;
          setYawns((n) => {
            const next = n + 1;
            if (next >= yawnThreshold) setYawnAlarmActive(true);
            return next;
          });
        } else if (mar <= MAR_THRESHOLD) {
          yawnActiveRef.current = false;
        }

        // Nod detection: large vertical nose movement within a short window
        noseHistoryRef.current.push({ y: nose.y, t: now });
        noseHistoryRef.current = noseHistoryRef.current.filter((p) => now - p.t < NOD_WINDOW_MS);
        if (noseHistoryRef.current.length > 5) {
          const ys = noseHistoryRef.current.map((p) => p.y);
          const range = Math.max(...ys) - Math.min(...ys);
          if (range > NOD_VERTICAL_PX && !nodCooldownRef.current) {
            setNods((n) => n + 1);
            nodCooldownRef.current = true;
            setTimeout(() => (nodCooldownRef.current = false), NOD_COOLDOWN_MS);
          }
        }

        // Alarm trigger — combines two independent reasons: eyes closed too long, or too many yawns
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
      } else {
        setEyeState('no-face');
        closedSinceRef.current = null;
        setClosedSecs(0);
        // Note: yawn-count alarm intentionally does NOT clear when the face is briefly lost,
        // since a driver looking away/down is itself a drowsiness signal we don't want to ignore.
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
      // Keep the loop alive even if a single frame throws (e.g. transient decode error)
      console.error('Detection frame failed:', err);
    } finally {
      detectingRef.current = false;
      rafRef.current = requestAnimationFrame(detectLoop);
    }
  }, [thresholdSecs, yawnThreshold, yawnAlarmActive, playAlarmBeep]);

  const startMonitoring = useCallback(async () => {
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
      noseHistoryRef.current = [];
      closedSinceRef.current = null;
      setYawnAlarmActive(false);
      setAlarmReason(null);
      setModelError(null);
      setIsActive(true);
      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      console.error('Camera access failed:', err);
      setModelError('Camera access was denied or is unavailable.');
    }
  }, [modelsReady, detectLoop]);

  // Lets the driver manually clear the alarm once they're alert again
  // (yawn count alone never resets itself, since yawning isn't something that "expires")
  const acknowledgeAlarm = useCallback(() => {
    closedSinceRef.current = null;
    setClosedSecs(0);
    setYawns(0);
    setYawnAlarmActive(false);
    setAlarmOn(false);
    setAlarmReason(null);
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
  }, []);

  const stopMonitoring = useCallback(() => {
    setIsActive(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    setAlarmOn(false);
    setAlarmReason(null);
    setYawnAlarmActive(false);
    setEyeState('unknown');
    setClosedSecs(0);
  }, []);

  // Clean up on unmount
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
            {modelsReady ? 'Real-time drowsiness and distraction detection.' : modelError || 'Loading detection model…'}
          </p>
        </div>

        <button
          onClick={isActive ? stopMonitoring : startMonitoring}
          disabled={!modelsReady}
          className={`px-6 py-3 rounded-xl font-bold transition-all shadow-lg disabled:opacity-40 disabled:cursor-not-allowed ${
            isActive
              ? 'bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20'
              : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-500/20'
          }`}
        >
          {isActive ? 'Stop Monitoring' : 'Start Monitoring'}
        </button>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Camera Feed */}
        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl relative aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover scale-x-[-1] ${isActive ? 'block' : 'hidden'}`}
          />
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 w-full h-full scale-x-[-1] ${isActive ? 'block' : 'hidden'}`}
          />

          {!isActive && (
            <div className="text-center p-6 text-slate-500">
              <Video className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="font-medium text-slate-300">Camera Inactive</p>
              <p className="text-sm mt-2">
                {modelsReady ? "Click 'Start Monitoring' to activate your device camera." : 'Loading model, please wait…'}
              </p>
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

        {/* Stats Panel */}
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
                    {!isActive
                      ? 'System Offline'
                      : eyeState === 'no-face'
                      ? 'No face detected'
                      : alarmOn
                      ? 'Attention Required'
                      : 'Driver Alert'}
                  </span>
                </div>
              </div>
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
            <p className="text-xs text-slate-500 mt-2">Alarm sounds once this many yawns are detected. Use "I'm Awake" on the alert to reset the count.</p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
            <AlertTriangle className="w-5 h-5 text-amber-500 mb-2" />
            <p>This feature uses on-device AI. No video data is recorded or sent to the cloud — all detection runs locally in the browser.</p>
          </div>
        </div>
      </div>
    </div>
  );
}