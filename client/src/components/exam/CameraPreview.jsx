import { forwardRef } from "react";
import { ISSUE_TEXT } from "../../lib/useFaceWatch";

// Small mirrored self-view in the corner so the student knows the camera is on.
const CameraPreview = forwardRef(function CameraPreview({ status, issue }, ref) {
  const watching = status === "ready" || status === "calibrating";
  const tone = !watching ? "bg-muted" : issue ? "bg-danger" : "bg-success";
  const label = !watching
    ? "Camera off"
    : issue
      ? ISSUE_TEXT[issue]
      : status === "calibrating"
        ? "Checking camera…"
        : "Camera on · stays on this device";

  return (
    <div className="fixed right-3 bottom-[72px] z-[60] md:bottom-3 flex w-[104px] flex-col overflow-hidden rounded-xl border border-line bg-ink shadow-card md:w-[168px]">
      <video ref={ref} muted playsInline autoPlay aria-label="Your camera" className="aspect-[4/3] w-full -scale-x-100 object-cover" />
      <p role="status" className="flex items-center gap-1.5 px-2 py-1.5 text-[10px] leading-tight font-semibold text-white">
        <span className={`size-2 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
        {label}
      </p>
    </div>
  );
});

export default CameraPreview;
