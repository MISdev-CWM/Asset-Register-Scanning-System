# Asset Register

## Running it on your PC

1. Install [Node.js](https://nodejs.org) (version 24 works).
2. Install the packages:

   ```bash
   npm install
   ```

   This needs internet access to `cdn.sheetjs.com`, where the SheetJS package is downloaded from.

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

## Commands

- `npm run dev`: start the development server
- `npm run build`: production build
- `npm start`: run the production build
- `npm run lint`: ESLint
