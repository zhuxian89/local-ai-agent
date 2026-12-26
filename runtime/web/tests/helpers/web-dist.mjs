import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

export async function webDist(t) {
  if (process.env.IDEA_REMOTE_ENTRY_DIST) return process.env.IDEA_REMOTE_ENTRY_DIST;
  const outDir = await mkdtemp(path.join(os.tmpdir(), "idea-remote-entry-"));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  await build({ root: fileURLToPath(new URL("../../", import.meta.url)), logLevel: "silent", build: { outDir, emptyOutDir: true } });
  return outDir;
}
