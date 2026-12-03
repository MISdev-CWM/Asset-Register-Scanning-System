// Small helpers for route handlers.

export function jsonError(message, status) {
  return Response.json({ error: message }, { status });
}

// Parses a JSON object body. Returns null if the body isn't a JSON object.
export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? body
      : null;
  } catch {
    return null;
  }
}
