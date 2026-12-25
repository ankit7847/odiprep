import { useCallback, useEffect, useRef, useState } from "react";

// Strict-mode camera check. Everything runs in the student's browser:
// no video or photo is uploaded, only the kind of warning is sent to the server.
//
// status: idle → starting → calibrating → ready   (or denied / nocamera / error / off)
// issue:  live problem shown to the student before it becomes a warning

const MP_VERSION = "1.5.0"; // keep in sync with @mediapipe/tasks-vision in package.json
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const TICK_MS = 600; // ~1.6 checks a second: light enough for phones
const CALIBRATION_FRAMES = 5;
// How long a problem must last before it counts as a warning
const HOLD_MS = { no_face: 4000, multiple_faces: 2000, looking_away: 4000 };
const COOLDOWN_MS = 8000; // after a warning, give the student time to fix it
// How far the head may turn from the student's own normal position
const YAW_LIMIT = 0.17;
const PITCH_LIMIT = 0.15;

export const ISSUE_TEXT = {
  no_face: "We can’t see your face",
  multiple_faces: "More than one face in view",
  looking_away: "Please look at the screen",
};

let landmarkerPromise = null; // load the model once per page
async function loadLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      const make = (delegate) =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: "VIDEO",
          numFaces: 2,
        });
      try {
        return await make("GPU");
      } catch {
        return make("CPU");
      }
    })().catch((err) => {
      landmarkerPromise = null; // allow a retry
      throw err;
    });
  }
  return landmarkerPromise;
}

// Head position from face-mesh points, as ratios (independent of distance from camera)
function headPose(points) {
  const nose = points[1];
  const left = points[234];
  const right = points[454];
  const eyeY = (points[33].y + points[263].y) / 2;
  const chin = points[152];
  const width = right.x - left.x;
  const height = chin.y - eyeY;
  if (!width || !height) return null;
  return { yaw: (nose.x - left.x) / width, pitch: (nose.y - eyeY) / height };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

export function useFaceWatch({ enabled, onViolation }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState("idle");
  const [issue, setIssue] = useState(null);

  const onViolationRef = useRef(onViolation);
  useEffect(() => {
    onViolationRef.current = onViolation;
  }, [onViolation]);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setStatus("nocamera");
    setStatus("starting");
    setIssue(null);
    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        }),
        loadLandmarker(),
      ]);
      stop();
      streamRef.current = stream;
      stream.getVideoTracks().forEach((t) => {
        t.onended = () => {
          setStatus("off");
          onViolationRef.current?.("camera_off");
        };
      });
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      setStatus("calibrating");
    } catch (err) {
      stop();
      if (err?.name === "NotAllowedError" || err?.name === "SecurityError") setStatus("denied");
      else if (err?.name === "NotFoundError" || err?.name === "OverconstrainedError") setStatus("nocamera");
      else setStatus("error");
    }
  }, [stop]);

  // Start / stop with `enabled`
  useEffect(() => {
    if (!enabled) return undefined;
    start();
    return stop;
  }, [enabled, start, stop]);

  // Detection loop
  useEffect(() => {
    if (status !== "calibrating" && status !== "ready") return undefined;
    let landmarker = null;
    let cancelled = false;
    const samples = [];
    let base = null;
    const since = { no_face: 0, multiple_faces: 0, looking_away: 0 };
    let cooldownUntil = 0;

    loadLandmarker().then((l) => (landmarker = l));

    const tick = () => {
      const v = videoRef.current;
      if (cancelled || !landmarker || !v || v.readyState < 2 || document.hidden) return;
      const now = performance.now();
      let result;
      try {
        result = landmarker.detectForVideo(v, now);
      } catch {
        return;
      }
      const faces = result.faceLandmarks || [];

      // Calibration: learn this student's normal head position (camera angles differ a lot)
      if (!base) {
        if (faces.length === 1) {
          const p = headPose(faces[0]);
          if (p) samples.push(p);
        }
        setIssue(faces.length === 1 ? null : faces.length ? "multiple_faces" : "no_face");
        if (samples.length >= CALIBRATION_FRAMES) {
          base = { yaw: median(samples.map((s) => s.yaw)), pitch: median(samples.map((s) => s.pitch)) };
          setStatus("ready");
        }
        return;
      }

      let current = null;
      if (!faces.length) current = "no_face";
      else if (faces.length > 1) current = "multiple_faces";
      else {
        const p = headPose(faces[0]);
        if (p && (Math.abs(p.yaw - base.yaw) > YAW_LIMIT || Math.abs(p.pitch - base.pitch) > PITCH_LIMIT)) {
          current = "looking_away";
        }
      }
      setIssue(current);

      for (const kind of Object.keys(since)) {
        if (kind !== current) since[kind] = 0;
        else if (!since[kind]) since[kind] = now;
      }
      if (current && now >= cooldownUntil && now - since[current] >= HOLD_MS[current]) {
        since[current] = 0;
        cooldownUntil = now + COOLDOWN_MS;
        onViolationRef.current?.(current);
      }
    };

    const timer = setInterval(tick, TICK_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // re-run only when moving from idle/off into watching; calibrating → ready keeps the same loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status === "calibrating" || status === "ready"]);

  return { videoRef, status, issue, retry: start, stop };
}
