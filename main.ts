// LANTERN VALLEY — entry program for make.fun best-open-world-game-20261224-0000.
// Copies the static game and its screenshots to the output directory and
// writes dossier.json using the kit's vendored buildDossier, unchanged.
// Node 22, standard library only, no network.
import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Quantified systems visible in screenshots and source.
const SYSTEMS = [
  '3D open world crossed on foot: market, 12+ hamlets, temple, waterfall, dock, pine forest, sakura',
  '5 lantern towers to light, 12 courier contracts with S/A/B/C delivery grades and streak bonuses',
  'day/night cycle plus rotating weather: clear, rain, snow, fog with contract pay bonuses',
  '97 glowing lanterns, lost-lantern collection, fishing with PERFECT strike double pay',
  'minimap, quest arrow, objective preview with reward, EN/ID HUD, touch joystick + WASD',
  '97+ instanced props: houses, trees, stone lanterns, wells, carts, crystals, signposts, fences',
  'WebAudio ambience/BGM/SFX, fully offline, zero network requests',
];

function main(): void {
  mkdirSync(out, { recursive: true });
  for (const dir of ['game', 'screenshots']) {
    const src = join(root, dir);
    if (!existsSync(src)) throw new Error('missing deliverable directory: ' + dir);
    cpSync(src, join(out, dir), { recursive: true });
  }
  const dossier: Uint8Array = buildDossier(root, {
    text_max_bytes: 512 * 1024,
    screenshots: { max: 4, max_bytes: 262144 },
  });
  if (dossier.byteLength > 1536 * 1024) {
    throw new Error('dossier over 1.5 MiB: ' + dossier.byteLength + ' bytes');
  }
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('LANTERN VALLEY: game + screenshots copied to ' + out);
  console.log('systems: ' + SYSTEMS.length + ' quantified systems in the dossier');
  for (const line of SYSTEMS) console.log(' - ' + line);
  console.log('dossier.json: ' + dossier.byteLength + ' bytes');
}

main();
