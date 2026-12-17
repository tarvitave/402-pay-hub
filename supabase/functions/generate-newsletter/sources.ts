// Real source material for an issue: what the x402 project merged and released in the week.
const REPO = "x402-foundation/x402";
const NPM_PACKAGE = "@x402/core";
// The TypeScript SDK was published as plain "x402" before v2 (December 2025).
const NPM_PACKAGE_V1 = "x402";

export interface Source { url: string; title: string; detail: string }

const getJson = async (url: string) => {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "x402info-newsletter/1.0 (+https://x402info.com)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return await res.json();
};

const isRoutine = (title: string) => /^(chore|ci|test|build|style)\b|^bump |changeset|version packages/i.test(title);

/** Everything merged or released from one YYYY-MM-DD day to another, both included (UTC). */
export async function gatherSources(from: string, to: string): Promise<Source[]> {
  const inWeek = (iso: string) => iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;

  const query = encodeURIComponent(`repo:${REPO} is:pr is:merged merged:${from}..${to}`);
  const [pulls, npm, npmV1, pypi] = await Promise.all([
    getJson(`https://api.github.com/search/issues?q=${query}&per_page=100`),
    getJson(`https://registry.npmjs.org/${NPM_PACKAGE}`),
    getJson(`https://registry.npmjs.org/${NPM_PACKAGE_V1}`),
    getJson("https://pypi.org/pypi/x402/json"),
  ]);

  const releases: Source[] = [];
  for (const [name, pkg] of [[NPM_PACKAGE, npm], [NPM_PACKAGE_V1, npmV1]]) {
    for (const [version, time] of Object.entries(pkg.time as Record<string, string>)) {
      if (!/^\d/.test(version) || !inWeek(time)) continue;
      releases.push({
        url: `https://www.npmjs.com/package/${name}/v/${version}`,
        title: `${name} ${version} published to npm`,
        detail: `Released ${time.slice(0, 10)}`,
      });
    }
  }
  for (const [version, files] of Object.entries(pypi.releases as Record<string, { upload_time: string }[]>)) {
    if (!files[0] || !inWeek(files[0].upload_time)) continue;
    releases.push({
      url: `https://pypi.org/project/x402/${version}/`,
      title: `x402 ${version} for Python published to PyPI`,
      detail: `Released ${files[0].upload_time.slice(0, 10)}`,
    });
  }

  const merged = (pulls.items as { title: string; html_url: string; body: string | null }[])
    .filter((p) => !isRoutine(p.title))
    .map((p) => ({
      url: p.html_url,
      title: p.title,
      detail: (p.body ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").trim().slice(0, 700),
    }));

  return [...releases, ...merged];
}

/** Links in the text that are not in the source list. An issue with any of these is not saved. Code isn't linked, so it may name any address. */
export function unknownLinks(markdown: string, sources: Source[]): string[] {
  const known = new Set(sources.map((s) => s.url.replace(/\/$/, "")));
  const text = markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  const links = text.match(/https?:\/\/[^\s)\]>"'`]+/g) ?? [];
  return links.map((l) => l.replace(/[.,;:]+$/, "").replace(/\/$/, "")).filter((l) => !known.has(l));
}
