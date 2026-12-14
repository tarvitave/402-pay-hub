// Daily call counts per tool. Counts only: no IPs, queries or message content.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const path = process.env.STATS_PATH ?? "";
let data: Record<string, Record<string, number>> = {};
let dirty = false;
if (path) { try { data = JSON.parse(readFileSync(path, "utf8")); } catch { data = {}; } }

export function count(event: string): void {
  const day = new Date().toISOString().slice(0, 10);
  (data[day] ??= {})[event] = (data[day][event] ?? 0) + 1;
  dirty = true;
}

export function flush(): void {
  if (!path || !dirty) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 1));
  dirty = false;
}
setInterval(flush, 60_000).unref();
