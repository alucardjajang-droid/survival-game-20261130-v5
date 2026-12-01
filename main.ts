// Ember Isle — make.fun hand-in program.
//
// Copies game/ and screenshots/ from this repository to the output directory
// and writes /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// The output directory is MAKEFUN_OUTPUT_DIR when set, else /output, else the
// directory this file lives in. Node 22 standard library only, no network.

import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));

function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv !== undefined && fromEnv !== '') return resolve(fromEnv);
  // The grader always provides a writable /output; create it when it is
  // missing (a local run without the env var) rather than writing into the
  // repository itself, which would copy game/ onto itself.
  try {
    mkdirSync('/output', { recursive: true });
    return '/output';
  } catch {
    return join(repoRoot, 'out');
  }
}

function copyTree(src: string, dst: string): void {
  cpSync(src, dst, { recursive: true, force: true });
}

function main(): void {
  const out = outputDir();
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  const gameDst = join(out, 'game');
  const shotsDst = join(out, 'screenshots');

  if (resolve(out) === repoRoot || resolve(gameDst) === gameSrc) {
    throw new Error('Ember Isle: refusing to copy game/ onto itself — set MAKEFUN_OUTPUT_DIR');
  }
  mkdirSync(out, { recursive: true });
  rmSync(gameDst, { recursive: true, force: true });
  rmSync(shotsDst, { recursive: true, force: true });
  copyTree(gameSrc, gameDst);
  copyTree(shotsSrc, shotsDst);

  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Ember Isle: wrote ${out}/dossier.json (${dossier.length} bytes)`);
}

main();
