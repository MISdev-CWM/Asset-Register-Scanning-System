"use client";

import { useState } from "react";
import { Scanner, setZXingModuleOverrides } from "@yudiel/react-qr-scanner";

// Browsers without a built-in BarcodeDetector (iOS Safari) decode with
// zxing-wasm. Load its WASM file from this site (public/zxing-wasm/, copied by
// scripts/copy-zxing-wasm.mjs) instead of the jsDelivr CDN.
setZXingModuleOverrides({
  locateFile: (path, prefix) =>
    path.endsWith(".wasm") ? `/zxing-wasm/${path}` : prefix + path,
});

// Rear camera preferred; QR codes only (docs/SPEC.md 7.2, 7.3).
// The library's default size has min: 640 for width and height, which a
// 640x480 camera fails with "no camera". Keep its preferred size, without
// the minimum, so any camera works.
const CONSTRAINTS = {
  facingMode: "environment",
  width: { ideal: 720 },
  height: { ideal: 720 },
};
const FORMATS = ["qr_code"];
const COMPONENTS = { finder: false };
const STYLES = { container: { width: "100%", height: "100%" } };

const ALLOW_CAMERA =
  "To allow it on an iPhone (Safari): tap “aA” in the address bar, then Website Settings > Camera > Allow. " +
  "On Android (Chrome): tap the icon to the left of the address, then Permissions > Camera > Allow. " +
  "Then tap Try Again.";

// What to tell the scanner for each IScannerError kind from the library.
function cameraErrorMessage(kind) {
  switch (kind) {
    case "permission-denied":
    case "security":
      return `Camera access is blocked for this site. ${ALLOW_CAMERA}`;
    case "no-camera":
    case "overconstrained":
      return "No camera was found. Scanning needs a phone or tablet with a camera.";
    case "in-use":
      return "The camera is being used by another app or browser tab. Close it, then tap Try Again.";
    case "insecure-context":
      return "The camera only works on a secure page. Open this site with its https:// address.";
    case "unsupported":
      return "This browser can't use the camera. Open this page in Safari (iPhone) or Chrome (Android).";
    default:
      return `The camera could not be started. Check that this site is allowed to use the camera. ${ALLOW_CAMERA}`;
  }
}

// The camera view with the scan line (docs/STYLE_GUIDE.md, animate-scan).
// paused: stop reading codes (the last frame stays on screen).
// onCode(rawValue): called with the first QR code read.
export default function QrScanner({ paused, onCode }) {
  const [errorKind, setErrorKind] = useState(null);

  if (errorKind) {
    return (
      <div
        role="alert"
        className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 space-y-3"
      >
        <p className="font-semibold">The camera is not available.</p>
        <p>{cameraErrorMessage(errorKind)}</p>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-sm"
          onClick={() => window.location.reload()}
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-slate-900 shadow-sm">
      <Scanner
        paused={paused}
        constraints={CONSTRAINTS}
        formats={FORMATS}
        components={COMPONENTS}
        styles={STYLES}
        sound={false}
        onScan={(codes) => {
          const value = codes[0]?.rawValue;
          if (typeof value === "string") onCode(value);
        }}
        onError={(error) => setErrorKind(error?.kind ?? "unknown")}
      >
        {!paused && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1/2 animate-scan border-b-2 border-brand-500 bg-gradient-to-b from-transparent to-brand-500/20" />
          </div>
        )}
      </Scanner>
    </div>
  );
}
