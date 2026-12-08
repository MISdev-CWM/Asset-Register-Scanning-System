// Copies the QR decoder's WebAssembly file into public/zxing-wasm/, so phones
// load it from this site rather than from the jsDelivr CDN (the default).
// Browsers with a built-in BarcodeDetector (Chrome on Android) don't need it;
// iOS Safari does.
//
// Runs automatically after `npm install` (the "postinstall" script), so the
// file always matches the installed zxing-wasm version. Run it by hand with:
//   npm run copy:zxing
//
// The copy is checked against the SHA-256 that barcode-detector expects, so
// a mismatched or corrupt file fails here rather than on a phone.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ZXING_WASM_SHA256, ZXING_WASM_VERSION } from "barcode-detector/ponyfill";

const FILE = "zxing_reader.wasm";
const require = createRequire(import.meta.url);

// zxing-wasm's own copy, resolved from barcode-detector (which installs it).
const barcodeDetectorEntry = require.resolve("barcode-detector/ponyfill");
const source = createRequire(barcodeDetectorEntry).resolve(`zxing-wasm/reader/${FILE}`);
const targetDir = join(import.meta.dirname, "..", "public", "zxing-wasm");
const target = join(targetDir, FILE);

const bytes = readFileSync(source);
const hash = createHash("sha256").update(bytes).digest("hex");
if (hash !== ZXING_WASM_SHA256) {
  console.error(
    `${FILE} doesn't match zxing-wasm ${ZXING_WASM_VERSION} (SHA-256 ${hash}, expected ${ZXING_WASM_SHA256}).`
  );
  process.exit(1);
}

mkdirSync(targetDir, { recursive: true });
writeFileSync(target, bytes);
console.log(`Copied ${FILE} (zxing-wasm ${ZXING_WASM_VERSION}) to public/zxing-wasm/.`);
