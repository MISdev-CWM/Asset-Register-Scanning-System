import { MongoClient } from "mongodb";

// One MongoClient per server instance. Cached on globalThis so warm Vercel
// functions (and Next.js dev hot reloads) reuse the same connection pool
// instead of opening a new one on every request.
const cache = globalThis;

export function getClient() {
  if (!cache._mongoClientPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set.");

    cache._mongoClientPromise = new MongoClient(uri)
      .connect()
      .catch((err) => {
        // Don't cache a failed connection; let the next call retry.
        cache._mongoClientPromise = undefined;
        throw err;
      });
  }
  return cache._mongoClientPromise;
}

export async function getDb() {
  const name = process.env.MONGODB_DB;
  if (!name) throw new Error("MONGODB_DB is not set.");
  const client = await getClient();
  return client.db(name);
}

// For one-off scripts: close the cached client if one was opened.
export async function closeClient() {
  const pending = cache._mongoClientPromise;
  cache._mongoClientPromise = undefined;
  if (!pending) return;
  const client = await pending.catch(() => null);
  await client?.close();
}
