const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..', '..');

// Simula Google Cloud con archivos: registra las llamadas y no toca la red.
const STUBS = {
  gcloud: `echo "gcloud $*" >> "$CALLS"
case "$*" in
  *"$FAIL_ON"*) exit 1 ;;
  "billing projects describe"*) echo "$BILLING" ;;
  "billing accounts list"*) printf "$ACCOUNTS" ;;
  "run services list"*) cat "$CLOUD/services" ;;
  "run services update"*) flock "$CLOUD/lock" sed -i "s/^$4,.*/$4,$(case "$7" in *=auto) echo , ;; *) echo "manual,\${7#*=}" ;; esac)/" "$CLOUD/services" ;;
  "scheduler jobs list"*) state=$(sed 's/.*state=\\([A-Z]*\\).*/\\1/' <<<"$*"); awk -v s="$state" '$2 == s { print $1 }' "$CLOUD/jobs" ;;
  "scheduler jobs pause"*) sed -i "s/^$4 .*/$4 PAUSED/" "$CLOUD/jobs" ;;
  "scheduler jobs resume"*) sed -i "s/^$4 .*/$4 ENABLED/" "$CLOUD/jobs" ;;
  "firestore databases describe"*) echo nam5 ;;
  "auth print-access-token") echo token ;;
  "storage cp"*) mkdir -p "$(eval echo \\\${$#})" ;;
esac`,
  curl: `echo "curl $4 $5" >> "$CALLS"
case "$4 $5" in
  *"$FAIL_ON"*) exit 22 ;;
  GET*) jq -n --arg r "$(cat "$CLOUD/rules")" '{rulesetName: $r}' ;;
  POST*) name=$(jq -r '.source.files[0].content' | grep -q 'if false' && echo cerradas || echo carpeta); jq -n --arg n "$name" '{name: $n}' ;;
  PATCH*) jq -j .release.rulesetName > "$CLOUD/rules" ;;
esac`,
  cloudshell: 'echo "cloudshell $*" >> "$CALLS"',
  firebase: `echo "firebase $*" >> "$CALLS"
echo '{}' > "$2"`,
};

const ON = {
  services: 'omp-admin-portal,,\nstripewebhook,,\ncon-escala-fija,manual,2\n',
  jobs: 'tarea-diaria ENABLED\npausada-a-mano PAUSED\n',
  rules: 'publicadas',
};

/** Una copia desechable de OMP con su propio Google Cloud simulado. */
function createSandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'interruptor-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cloud = path.join(dir, 'cloud');
  const calls = path.join(dir, 'calls');
  const script = path.join(dir, 'omp/scripts/interruptor.sh');
  const write = (file, body) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body, { mode: 0o755 });
  };
  for (const name of ['gcloud', 'curl', 'cloudshell']) write(path.join(dir, 'bin', name), `#!/usr/bin/env bash\n${STUBS[name]}\n`);
  write(path.join(dir, 'omp/node_modules/.bin/firebase'), `#!/usr/bin/env bash\n${STUBS.firebase}\n`);
  write(script, fs.readFileSync(path.join(ROOT, 'scripts/interruptor.sh'), 'utf8'));
  write(path.join(dir, 'omp/firestore.rules'), 'REGLAS DE LA CARPETA');

  const setCloud = (state) => Object.entries(state).forEach(([name, body]) => write(path.join(cloud, name), body));
  setCloud(ON);
  return {
    setCloud,
    forgetInventory: () => fs.rmSync(path.join(dir, '.omp-interruptor'), { recursive: true }),
    cloud: () => Object.fromEntries(Object.keys(ON).map((name) => [name, fs.readFileSync(path.join(cloud, name), 'utf8')])),
    run: (command, { input = '', billing = 'True', accounts = 'AAA\\n', failOn = 'ninguno' } = {}) => {
      fs.writeFileSync(calls, '');
      const result = spawnSync('bash', [script, command], {
        input,
        encoding: 'utf8',
        env: { PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`, HOME: dir, CLOUD: cloud, CALLS: calls, BILLING: billing, ACCOUNTS: accounts, FAIL_ON: failOn },
      });
      return { status: result.status, output: result.stdout + result.stderr, log: fs.readFileSync(calls, 'utf8') };
    },
  };
}

const OFF = {
  services: 'omp-admin-portal,manual,0\nstripewebhook,manual,0\ncon-escala-fija,manual,0\n',
  jobs: 'tarea-diaria PAUSED\npausada-a-mano PAUSED\n',
  rules: 'cerradas',
};

test('apagar cierra las reglas, pausa las tareas y deja los servicios en cero', (t) => {
  const omp = createSandbox(t);
  const { status, log, output } = omp.run('apagar', { input: 'APAGAR\n' });
  assert.equal(status, 0, output);
  assert.deepEqual(omp.cloud(), OFF);
  assert.ok(log.indexOf('curl PATCH') < log.indexOf('jobs pause'));
  assert.doesNotMatch(log, /unlink|delete/);
});

test('encender deja todo exactamente como estaba antes de apagar', (t) => {
  const omp = createSandbox(t);
  omp.run('apagar', { input: 'APAGAR\n' });
  const { status, log, output } = omp.run('encender');
  assert.equal(status, 0, output);
  assert.deepEqual(omp.cloud(), ON);
  assert.ok(log.indexOf('jobs resume') < log.indexOf('curl PATCH'));
});

test('repetir un apagado interrumpido conserva el inventario inicial', (t) => {
  const omp = createSandbox(t);
  assert.notEqual(omp.run('apagar', { input: 'APAGAR\n', failOn: 'services update stripewebhook' }).status, 0);
  assert.equal(omp.run('apagar', { input: 'APAGAR\n' }).status, 0);
  assert.deepEqual(omp.cloud(), OFF);
  omp.run('encender');
  assert.deepEqual(omp.cloud(), ON);
});

test('un inventario viejo no se usa si OMP se encendió por otro medio', (t) => {
  const omp = createSandbox(t);
  omp.run('apagar', { input: 'APAGAR\n' });
  const changed = { ...ON, jobs: 'tarea-diaria PAUSED\npausada-a-mano ENABLED\n', rules: 'nuevas' };
  omp.setCloud(changed);
  omp.run('apagar', { input: 'APAGAR\n' });
  omp.run('encender');
  assert.deepEqual(omp.cloud(), changed);
});

test('encender respeta lo publicado mientras OMP estaba apagado', (t) => {
  const omp = createSandbox(t);
  omp.run('apagar', { input: 'APAGAR\n' });
  const redeployed = { services: 'stripewebhook,manual,0\nfuncion-nueva,,\n', jobs: 'tarea-diaria PAUSED\ntarea-nueva ENABLED\n', rules: 'nuevas' };
  omp.setCloud(redeployed);
  const { status, output } = omp.run('encender');
  assert.equal(status, 0, output);
  assert.deepEqual(omp.cloud(), {
    services: 'stripewebhook,,\nfuncion-nueva,,\n', jobs: 'tarea-diaria ENABLED\ntarea-nueva ENABLED\n', rules: 'nuevas',
  });
});

test('si no se pueden leer las reglas, encender se detiene y conserva el inventario', (t) => {
  const omp = createSandbox(t);
  omp.run('apagar', { input: 'APAGAR\n' });
  const failed = omp.run('encender', { failOn: 'GET ' });
  assert.notEqual(failed.status, 0);
  assert.doesNotMatch(failed.output, /OMP está encendido|se conservan/);
  assert.equal(omp.cloud().rules, 'cerradas');

  assert.equal(omp.run('encender').status, 0);
  assert.deepEqual(omp.cloud(), ON);
});

test('sin inventario, encender muestra qué reanudaría y pide confirmación', (t) => {
  const omp = createSandbox(t);
  omp.run('apagar', { input: 'APAGAR\n' });
  omp.forgetInventory();
  const refused = omp.run('encender', { input: 'no\n' });
  assert.equal(refused.status, 1);
  assert.match(refused.output, /pausada-a-mano/);
  assert.deepEqual(omp.cloud(), OFF);

  assert.equal(omp.run('encender', { input: 'ENCENDER\n' }).status, 0);
  assert.equal(omp.cloud().jobs, 'tarea-diaria ENABLED\npausada-a-mano ENABLED\n');
  assert.equal(omp.cloud().rules, 'carpeta');
});

test('sin la confirmación no cambia nada', (t) => {
  const omp = createSandbox(t);
  const { status, log } = omp.run('apagar', { input: 'no\n' });
  assert.equal(status, 1);
  assert.equal(log, '');
});

test('plan-gratis respalda antes de desvincular la facturación', (t) => {
  const omp = createSandbox(t);
  const { status, log, output } = omp.run('plan-gratis', { input: 'APAGAR\nDESVINCULAR\n' });
  assert.equal(status, 0, output);
  const steps = ['firestore export', 'firebase auth:export', 'cloudshell download', 'billing projects unlink'];
  const positions = steps.map((step) => log.indexOf(step));
  assert.ok(positions.every((position) => position >= 0), log);
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('plan-gratis no desvincula si falla el respaldo', (t) => {
  const omp = createSandbox(t);
  const { status, log } = omp.run('plan-gratis', { input: 'APAGAR\nDESVINCULAR\n', failOn: 'firestore export' });
  assert.notEqual(status, 0);
  assert.doesNotMatch(log, /unlink/);
});

test('encender desde el plan gratuito solo vincula la única cuenta abierta', (t) => {
  const omp = createSandbox(t);
  const linked = omp.run('encender', { input: 'ENCENDER\n', billing: 'False' });
  assert.equal(linked.status, 0, linked.output);
  assert.match(linked.log, /billing projects link ormeprassig-public --billing-account=AAA/);
  assert.doesNotMatch(linked.log, /--scaling/);

  const ambiguous = omp.run('encender', { input: 'ENCENDER\n', billing: 'False', accounts: 'AAA\\nBBB\\n' });
  assert.equal(ambiguous.status, 1);
  assert.doesNotMatch(ambiguous.log, /projects link/);
});
