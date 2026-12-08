import { z } from "zod";

const releasesSchema = z.array(z.object({
  tag_name: z.string(), draft: z.boolean(), assets: z.array(z.object({ name: z.string() })),
}));
const versionPattern = /^(\d+)\.(\d+)\.(\d+)(?:-standalone\.(\d+))?$/;
const installedVersionPattern = /^(\d+)\.(\d+)\.(\d+)(?:-(local|standalone)\.(\d+))?$/;

export function compareStandaloneVersions(left: string, right: string): number {
  const parts = (value: string) => {
    const match = installedVersionPattern.exec(value);
    if (!match) throw new Error(`Unrecognized standalone version: ${value}`);
    const channel = match[4] === "local" ? 0 : match[4] === "standalone" ? 1 : 2;
    return [Number(match[1]), Number(match[2]), Number(match[3]), channel, Number(match[5] ?? 0)];
  };
  const a = parts(left), b = parts(right);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

export function selectStandaloneRelease(input: unknown, platform: string): string {
  const versions = releasesSchema.parse(input).flatMap(release => {
    const version = release.tag_name.replace(/^standalone-v/, "");
    if (release.draft || !release.tag_name.startsWith("standalone-v") || !versionPattern.test(version)) return [];
    const archive = `local-ai-agent-${version}-${platform}.${platform.startsWith("windows-") ? "zip" : "tar.gz"}`;
    const names = new Set(release.assets.map(asset => asset.name));
    return names.has(archive) && names.has(`${archive}.sha256`) ? [version] : [];
  });
  versions.sort(compareStandaloneVersions);
  const latest = versions.at(-1);
  if (!latest) throw new Error(`No standalone release with a package and checksum for ${platform}`);
  return latest;
}

export async function checkStandaloneRelease(platform: string, signal: AbortSignal): Promise<string> {
  const response = await fetch("https://api.github.com/repos/zhuxian89/local-ai-agent/releases?per_page=100", {
    headers: { Accept: "application/vnd.github+json" }, signal, cache: "no-store",
  });
  if (!response.ok) throw new Error(`GitHub Releases returned HTTP ${response.status}`);
  return selectStandaloneRelease(await response.json(), platform);
}

export async function checkPublishedStandaloneVersion(signal: AbortSignal): Promise<string> {
  const response = await fetch("https://raw.githubusercontent.com/zhuxian89/local-ai-agent/main/scripts/standalone/version.txt", {
    signal, cache: "no-store",
  });
  if (!response.ok) throw new Error(`Standalone version returned HTTP ${response.status}`);
  const version = (await response.text()).trim();
  if (!versionPattern.test(version)) throw new Error("Invalid published standalone version");
  return version;
}
