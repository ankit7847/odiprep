import { Camera, Expand, ShieldCheck } from "lucide-react";
import Button from "../ui/Button";
import { ISSUE_TEXT } from "../../lib/useFaceWatch";

const cameraMsg = {
  idle: "Starting camera…",
  starting: "Starting camera and loading the face check (first time can take a few seconds)…",
  calibrating: "Look at the screen for a moment…",
  ready: "Camera ready",
  denied: "Camera permission is blocked. Allow the camera for this site (lock icon in the address bar), then press Try again.",
  nocamera: "No camera found. Strict-mode tests need a front camera.",
  error: "Couldn’t start the face check. Check your internet and press Try again.",
  off: "Your camera turned off. Turn it back on to continue.",
};

// Full-page cover shown before the test starts and whenever a strict-mode rule is broken.
// reason: "start" | "fullscreen" | "camera"
export default function ExamGate({ reason, resuming, issue, strict, maxWarnings, warnings, fsSupported, cameraStatus, onEnter, onRetryCamera }) {
  const cameraOk = !strict || cameraStatus === "ready";
  const cameraFailed = ["denied", "nocamera", "error", "off"].includes(cameraStatus);

  const title =
    reason === "start" ? (resuming ? "Continue your test" : strict ? "Strict mode test" : "Ready to start?") : reason === "fullscreen" ? "You left full screen" : "Camera needed";

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="gate-title" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-5 backdrop-blur-md">
      <div className="flex w-full max-w-[480px] flex-col gap-5 rounded-2xl bg-white p-6 shadow-card md:p-7">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
            {reason === "camera" ? <Camera className="size-5" aria-hidden="true" /> : <ShieldCheck className="size-5" aria-hidden="true" />}
          </span>
          <h2 id="gate-title" className="text-xl font-extrabold text-ink">
            {title}
          </h2>
        </div>

        {reason === "start" && (
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
            {fsSupported && <li>The test runs in full screen. Leaving full screen or switching apps counts as a warning.</li>}
            {strict && <li>Your camera checks that you are present and looking at the screen. Video never leaves your device.</li>}
            {strict ? (
              <li>
                After <b className="text-ink">{maxWarnings} warnings</b> the test is submitted automatically.
              </li>
            ) : (
              <li>Warnings are noted on your result.</li>
            )}
          </ul>
        )}

        {reason !== "start" && warnings > 0 && (
          <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm font-semibold text-warn">
            Warning {warnings}
            {strict ? ` of ${maxWarnings}` : ""}.{strict && warnings < maxWarnings ? ` At ${maxWarnings} the test submits automatically.` : ""}
          </p>
        )}

        {strict && (
          <p className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${cameraFailed ? "bg-danger-soft text-danger" : cameraOk ? "bg-success-soft text-success" : "bg-canvas text-muted"}`}>
            <Camera className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {cameraStatus === "calibrating" && issue
              ? `${ISSUE_TEXT[issue]}. Sit alone, face the camera, in good light.`
              : cameraMsg[cameraStatus] || cameraMsg.idle}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          {strict && cameraFailed && cameraStatus !== "nocamera" && (
            <Button variant="secondary" onClick={onRetryCamera}>
              Try again
            </Button>
          )}
          <Button onClick={onEnter} disabled={!cameraOk} className="flex-1">
            {fsSupported && <Expand className="size-4" aria-hidden="true" />}
            {reason === "start" ? (fsSupported ? (resuming ? "Continue in full screen" : "Start in full screen") : resuming ? "Continue" : "Start test") : fsSupported ? "Back to full screen" : "Continue"}
          </Button>
        </div>
      </div>
    </div>
  );
}
