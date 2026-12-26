// LANTERN VALLEY — make.fun entry builder (Node 22, from the repo root):
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Copies game/ + screenshots/ into the output dir (MAKEFUN_OUTPUT_DIR, or
// /output when unset), then writes <output>/dossier.json as the untouched
// bytes of buildDossier(repoRoot, caps) — derived from the source folders,
// never from the copy, so it describes exactly what was submitted.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Caps for the open-world competition this entry was built for.
const LANTERN_CAPS = {
  text_max_bytes: 163_840, // 160 KiB of dossier text
  screenshots: { max: 4, max_bytes: 262_144 }, // up to 4 shots, 256 KiB each
  game_max_files: 993, // entries under game/, files and folders together
  game_max_bytes: 48 * 1024 * 1024, // 48 MiB total game payload
  game_path_max_bytes: 1000, // longest allowed path under game/
};

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

/** Fail loudly with a message that names the missing piece. */
function requireFolder(name: string): string {
  const folder = join(repoRoot, name);
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    throw new Error(`LANTERN VALLEY: expected a ${name}/ folder next to main.ts, found none at ${folder}`);
  }
  return folder;
}

/** Count regular files anywhere below a folder, for the summary line. */
function countFiles(folder: string): number {
  let total = 0;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(folder, entry.name)) : 1;
  }
  return total;
}

function buildLanternValleyEntry(): void {
  const gameSource = requireFolder('game');
  const shotsSource = requireFolder('screenshots');

  mkdirSync(outputDir, { recursive: true });
  cpSync(gameSource, join(outputDir, 'game'), { recursive: true });
  cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });

  // Byte-for-byte: write exactly what buildDossier returns, nothing added.
  const dossierBytes = buildDossier(repoRoot, LANTERN_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

  const copied = countFiles(join(outputDir, 'game')) + countFiles(join(outputDir, 'screenshots'));
  console.log(`LANTERN VALLEY entry built in ${outputDir}`);
  console.log(`  copied ${copied} files (game/ + screenshots/)`);
  console.log(`  dossier.json: ${dossierBytes.length} bytes`);
}

try {
  buildLanternValleyEntry();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
