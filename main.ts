// Emberfall Tactics hand-in (Node 22+, standard library only).
// The game is the static site under game/ (index.html + ES modules, no library,
// no network). This copies game/ and screenshots/ into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes dossier.json
// there with the vendored make.fun library — the summary the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clear only the contents of the output directory, never the directory itself:
// the grader mounts /output and removing it would break the hand-in.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: dossier text 160 KiB; at most 4 screenshots of 256 KiB each;
// game/ at most 993 entries and 48 MiB, no path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).sort();
  console.log(`dossier.json: ${dossier.length} bytes; screenshots: ${shots.join(', ')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier failed (${err.limit}): ${err.message}`);
    process.exit(1);
  }
  throw err;
}
