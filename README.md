# Asset Register

## Running it on your PC

1. Install [Node.js](https://nodejs.org) (version 24 works).
2. Install the packages:

   ```bash
   npm install
   ```

   This needs internet access to `cdn.sheetjs.com`, where the SheetJS package is downloaded from. It also copies the QR decoder file into `public/zxing-wasm/` (see [The QR decoder file](#the-qr-decoder-file)).

3. Copy `.env.example` to a new file named `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

   On Windows PowerShell: `Copy-Item .env.example .env.local`. The app reads `.env.local`, not `.env.example`.

4. Start the app:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) and sign in with your existing account.

The app uses the shared MongoDB Atlas database, which is also the live data. Anything you import, change or delete while running it locally changes the real data.

## Testing the scanner on a phone

Phones only allow the camera on `https://` pages, so the scanner can't be tested from a phone with `npm run dev`. Use `npm run dev:https` instead.

1. Stop `npm run dev` if it's running. Only one dev server can run per project folder.
2. Connect the PC and the phone to the same Wi-Fi.
3. Start the HTTPS dev server:

   ```bash
   npm run dev:https
   ```

   It prints the address to open on the phone, for example `https://172.20.20.101:3000`. The PC's address can change when it reconnects to Wi-Fi, so check the printed address each time. If the PC has more than one network address and the wrong one is picked, choose one with `DEV_HOST`, for example `DEV_HOST=192.168.1.20 npm run dev:https` (PowerShell: `$env:DEV_HOST="192.168.1.20"; npm run dev:https`).

   The first time, Next.js downloads [mkcert](https://github.com/FiloSottile/mkcert), creates a certificate in `certificates/` (git-ignored), and adds mkcert's certificate authority to Windows' trusted certificates. Windows asks you to confirm this; choose **Yes**. If the address changes later, a new certificate is made automatically.

4. On the PC, open the printed address too. `localhost` doesn't work in this mode.

The phone doesn't trust the certificate yet, so it shows a warning. There are two ways past it. Try (a) first.

### (a) Continue past the warning

- **iPhone (Safari):** on "This Connection Is Not Private", tap **Show Details**, then **visit this website**, then **Visit Website**.
- **Android (Chrome):** on "Your connection is not private", tap **Advanced**, then **Proceed to 172.20.20.101 (unsafe)**.

Sign in as a scanner, choose a department and allow the camera when asked. If the camera starts, you're done. If it doesn't start, or the page keeps showing the warning, use (b).

### (b) Install the certificate authority on the phone

This makes the phone trust the dev server's certificate, so there's no warning at all.

1. On the PC, find mkcert's certificate authority: `%LOCALAPPDATA%\mkcert\rootCA.pem` (paste that into File Explorer's address bar).
2. Copy **only `rootCA.pem`** to the phone (by email to yourself, a cloud drive or a USB cable). **Never copy `rootCA-key.pem`.** Anyone who has that file can make certificates your phone would trust for any website.
3. Install it.
   - **iPhone:** rename the copy to `rootCA.crt` (on the PC, before sending it). Open it on the phone and tap **Allow** to download the profile. Then go to **Settings > General > VPN & Device Management**, tap the downloaded profile and tap **Install**. Finally go to **Settings > General > About > Certificate Trust Settings** and turn on full trust for the mkcert certificate.
   - **Android** (menu names vary by phone): go to **Settings > Security & privacy > More security settings > Encryption & credentials > Install a certificate > CA certificate**, tap **Install anyway** and pick the file.
4. Open the printed address again. There's no warning now, and the camera works.

**Remove it when you've finished testing.** While it's installed, anyone with `rootCA-key.pem` from your PC could make certificates your phone trusts.

- **iPhone:** **Settings > General > VPN & Device Management**, tap the mkcert profile, then **Remove Profile**.
- **Android:** **Settings > Security & privacy > More security settings > Encryption & credentials > User credentials** (or **Trusted credentials > User**), tap the mkcert certificate, then **Remove**.
- **The PC (optional):** to also remove mkcert's certificate authority from Windows, run `mkcert -uninstall`. mkcert isn't on your PATH: Next.js keeps its copy in its cache folder. Alternatively, open `certmgr.msc`, go to **Trusted Root Certification Authorities > Certificates** and delete the entry whose name starts with **mkcert**.

## The QR decoder file

On iPhones the QR scanner decodes images with a WebAssembly file, `zxing_reader.wasm`. The app serves its own copy from `public/zxing-wasm/` rather than loading it from the jsDelivr CDN. The file is git-ignored: `scripts/copy-zxing-wasm.mjs` copies it from `node_modules` after every `npm install` (also on Vercel), and checks that it matches the installed version. To copy it again by hand, run `npm run copy:zxing`.

## Commands

- `npm run dev`: start the development server
- `npm run dev:https`: start the development server over HTTPS on your local network, for testing on a phone
- `npm run build`: production build
- `npm start`: run the production build
- `npm run lint`: ESLint
- `npm run copy:zxing`: copy the QR decoder file into `public/zxing-wasm/` (runs automatically after `npm install`)
