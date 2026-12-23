const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..', '..');

// Sustituye gcloud, curl, cloudshell y firebase: registra las llamadas y no toca la red.
const STUBS = {
  gcloud: `echo "gcloud $*" >> "$CALLS"
case "$*" in
  *"$FAIL_ON"*) exit 1 ;;
  "billing projects describe"*) echo "$BILLING" ;;
  "billing accounts list"*) printf "$ACCOUNTS" ;;
  "run services list"*) printf 'omp-admin-portal\\nstripewebhook\\n' ;;
  "scheduler jobs list"*) echo tarea-diaria ;;
  "firestore databases describe"*) echo nam5 ;;
  "auth print-access-token") echo token ;;
  "storage cp"*) mkdir -p "$(eval echo \\\${$#})" ;;
esac`,
  curl: `body=$(cat)
echo "curl $4 $5 $body" >> "$CALLS"
echo '{"name":"projects/ormeprassig-public/rulesets/nuevo"}'`,
  cloudshell: 'echo "cloudshell $*" >> "$CALLS"',
  firebase: `echo "firebase $*" >> "$CALLS"
echo '{}' > "$2"`,
};

function run(command, { input = '', billing = 'True', accounts = 'AAA\\n', failOn = 'ninguno' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'interruptor-'));
  const write = (file, body) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  };
  for (const name of ['gcloud', 'curl', 'cloudshell']) write(path.join(dir, 'bin', name), STUBS[name]);
  write(path.join(dir, 'omp/node_modules/.bin/firebase'), STUBS.firebase);
  fs.mkdirSync(path.join(dir, 'omp/scripts'));
  fs.copyFileSync(path.join(ROOT, 'scripts/interruptor.sh'), path.join(dir, 'omp/scripts/interruptor.sh'));
  fs.writeFileSync(path.join(dir, 'omp/firestore.rules'), 'REGLAS DE OMP');
  const calls = path.join(dir, 'calls');
  fs.writeFileSync(calls, '');
  const result = spawnSync('bash', [path.join(dir, 'omp/scripts/interruptor.sh'), command], {
    input,
    encoding: 'utf8',
    env: { PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`, HOME: dir, CALLS: calls, BILLING: billing, ACCOUNTS: accounts, FAIL_ON: failOn },
  });
  const log = fs.readFileSync(calls, 'utf8');
  fs.rmSync(dir, { recursive: true, force: true });
  return { status: result.status, output: result.stdout + result.stderr, log };
}

test('apagar cierra las reglas, pausa las tareas y deja los servicios en cero', () => {
  const { status, log, output } = run('apagar', { input: 'APAGAR\n' });
  assert.equal(status, 0, output);
  assert.match(log, /allow read, write: if false/);
  assert.match(log, /scheduler jobs pause tarea-diaria/);
  for (const name of ['omp-admin-portal', 'stripewebhook']) {
    assert.match(log, new RegExp(`services update ${name} .*--scaling=0`));
  }
  assert.doesNotMatch(log, /unlink|delete/);
});

test('sin la confirmación no cambia nada', () => {
  const { status, log } = run('apagar', { input: 'no\n' });
  assert.equal(status, 1);
  assert.equal(log, '');
});

test('plan-gratis respalda antes de desvincular la facturación', () => {
  const { status, log, output } = run('plan-gratis', { input: 'APAGAR\nDESVINCULAR\n' });
  assert.equal(status, 0, output);
  const steps = ['firestore export', 'firebase auth:export', 'cloudshell download', 'billing projects unlink'];
  const positions = steps.map((step) => log.indexOf(step));
  assert.ok(positions.every((position) => position >= 0), log);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('plan-gratis no desvincula si falla el respaldo', () => {
  const { status, log } = run('plan-gratis', { input: 'APAGAR\nDESVINCULAR\n', failOn: 'firestore export' });
  assert.notEqual(status, 0);
  assert.doesNotMatch(log, /unlink/);
});

test('encender restablece servicios y tareas, y publica las reglas de OMP al final', () => {
  const { status, log, output } = run('encender');
  assert.equal(status, 0, output);
  assert.match(log, /services update stripewebhook .*--scaling=auto/);
  assert.match(log, /REGLAS DE OMP/);
  assert.ok(log.indexOf('jobs resume') < log.indexOf('REGLAS DE OMP'));
});

test('encender desde el plan gratuito solo vincula la única cuenta abierta', () => {
  const linked = run('encender', { input: 'ENCENDER\n', billing: 'False' });
  assert.equal(linked.status, 0, linked.output);
  assert.match(linked.log, /billing projects link ormeprassig-public --billing-account=AAA/);
  assert.doesNotMatch(linked.log, /--scaling/);

  const ambiguous = run('encender', { input: 'ENCENDER\n', billing: 'False', accounts: 'AAA\\nBBB\\n' });
  assert.equal(ambiguous.status, 1);
  assert.doesNotMatch(ambiguous.log, /projects link/);
});
