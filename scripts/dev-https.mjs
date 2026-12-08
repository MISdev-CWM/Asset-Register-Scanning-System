// Starts the dev server over HTTPS on this PC's local network address, so a
// phone on the same Wi-Fi can open it (phones only allow the camera on HTTPS
// pages). Run with: npm run dev:https
//
// Next.js makes the certificate with mkcert (in certificates/, git-ignored)
// and includes the address below in it. The address is picked automatically;
// set DEV_HOST to choose another one, e.g. DEV_HOST=192.168.1.20.
// Only one dev server can run per project folder, so stop `npm run dev` first.

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { networkInterfaces } from "node:os";

const PORT = process.env.PORT || "3000";

function isPrivate(ip) {
  return (
    ip.startsWith("192.168.") ||
    ip.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
}

function lanAddresses() {
  const found = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && isPrivate(entry.address)) {
        found.push(entry.address);
      }
    }
  }
  return found;
}

const addresses = lanAddresses();
const host = process.env.DEV_HOST || addresses[0];
if (!host) {
  console.error(
    "No local network address found. Connect to Wi-Fi, or set DEV_HOST to this PC's IP address."
  );
  process.exit(1);
}

console.log(`\nOpen this on your phone (same Wi-Fi): https://${host}:${PORT}`);
if (!process.env.DEV_HOST && addresses.length > 1) {
  console.log(
    `Other addresses on this PC: ${addresses.slice(1).join(", ")} (set DEV_HOST to use one).`
  );
}
console.log("");

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(
  process.execPath,
  [nextBin, "dev", "--experimental-https", "-H", host, "-p", PORT],
  { stdio: "inherit" }
);
child.on("exit", (code) => process.exit(code ?? 0));
