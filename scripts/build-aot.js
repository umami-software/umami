/* eslint-disable no-console */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const standalone = path.resolve(root, '.next/standalone');
const outfile = path.resolve(root, 'build/umami');

if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  console.error('Standalone build not found. Run `pnpm build` first.');
  process.exit(1);
}

// Next.js leaves static files out of the standalone output.
for (const dir of ['public', '.next/static']) {
  fs.cpSync(path.resolve(root, dir), path.join(standalone, dir), { recursive: true });
}

const assets = ['.next', 'public', 'geo'].filter(dir => fs.existsSync(path.join(standalone, dir)));

// Next.js loads pages by dynamic paths, so they have to be entry points.
const { status, error } = spawnSync(
  'bun',
  [
    'compile',
    './server.js',
    './.next/server/**/*.js',
    ...assets.flatMap(dir => ['--asset', dir]),
    '--compile-autoload-dotenv',
    '--outfile',
    outfile,
  ],
  { cwd: standalone, stdio: 'inherit' },
);

if (error) {
  console.error(`Unable to run Bun: ${error.message}`);
}

process.exit(status ?? 1);
