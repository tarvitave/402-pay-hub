// Fixed-window limits for tools that make outbound requests, per client IP and overall.
const windows = new Map<string, { start: number; n: number }>();

/** True if allowed; counts the call. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) { windows.set(key, { start: now, n: 1 }); return true; }
  if (w.n >= limit) return false;
  w.n++;
  return true;
}
setInterval(() => { const now = Date.now(); for (const [k, w] of windows) if (now - w.start > 864e5) windows.delete(k); }, 3600_000).unref();
