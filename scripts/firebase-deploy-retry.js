const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { prepareDeployArgs } = require('./firebase-deploy-guard.cjs');

const ROOT = path.resolve(__dirname, '..');
const MAX_ATTEMPTS = 4;
const BACKOFF_MS = [5000, 15000, 30000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const projects = JSON.parse(fs.readFileSync(path.join(ROOT, '.firebaserc'), 'utf8')).projects;
  const args = prepareDeployArgs(process.argv.slice(2), process.env, projects);
  const manifest = path.join(ROOT, 'node_modules', 'firebase-tools', 'package.json');
  const bin = JSON.parse(fs.readFileSync(manifest, 'utf8')).bin.firebase;
  if (typeof bin !== 'string') throw new Error('Local Firebase CLI entry point not found; run npm ci');
  const cli = path.resolve(path.dirname(manifest), bin);

  // Preserve the existing retry behavior for intermittent rules API failures.
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    console.log(`\n[deploy] Attempt ${attempt}/${MAX_ATTEMPTS}: firebase deploy ${args.join(' ')}`);
    const result = spawnSync(process.execPath, [cli, 'deploy', ...args], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: false,
    });
    if (result.error) throw result.error;
    if (result.signal) throw new Error(`Deployment interrupted: ${result.signal}`);
    if (result.status === 0) {
      console.log('[deploy] Succeeded.');
      return;
    }
    if (attempt === MAX_ATTEMPTS) {
      console.error(`[deploy] All ${MAX_ATTEMPTS} attempts failed.`);
      process.exitCode = result.status ?? 1;
      return;
    }
    const delay = BACKOFF_MS[attempt - 1];
    console.warn(`[deploy] Attempt ${attempt} failed (exit ${result.status}). Retrying in ${delay / 1000}s...`);
    await sleep(delay);
  }
}

main().catch((error) => {
  console.error('[deploy]', error.message);
  process.exitCode = 1;
});
