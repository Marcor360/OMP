// Regenera android/ desde app.json. Expo borra la carpeta completa porque no se
// versiona, así que se detiene si encuentra una llave de firma dentro.
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { join, relative } = require('node:path');
const { spawnSync } = require('node:child_process');

const KEY_FILE = /\.(jks|keystore|p12|pfx)$/i;
const SKIPPED_DIRS = new Set(['build', '.gradle', '.cxx', 'node_modules']);
const SIGNING_PROPERTY = /^\s*[\w.]*(STORE_FILE|STORE_PASSWORD|KEY_ALIAS|KEY_PASSWORD)\s*=/im;

function findKeyFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : findKeyFiles(path);
    return KEY_FILE.test(entry.name) && entry.name !== 'debug.keystore' ? [path] : [];
  });
}

function findSigningMaterial(androidDir) {
  if (!existsSync(androidDir)) return [];
  const found = findKeyFiles(androidDir).map(file => relative(process.cwd(), file));
  const properties = join(androidDir, 'gradle.properties');
  if (existsSync(properties) && SIGNING_PROPERTY.test(readFileSync(properties, 'utf8'))) {
    found.push(`${relative(process.cwd(), properties)} (datos de firma)`);
  }
  return found;
}

function main() {
  const material = findSigningMaterial(join(__dirname, '..', 'android'));
  if (material.length) {
    console.error('No se regeneró android/: se borrarían datos de firma.');
    console.error(`- ${material.join('\n- ')}`);
    console.error('Mueve la llave fuera del repositorio y configura OMP_UPLOAD_* en ~/.gradle/gradle.properties (ver README, "Android en local").');
    process.exit(1);
  }
  const result = spawnSync('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  process.exit(result.status ?? 1);
}

if (require.main === module) main();

module.exports = { findSigningMaterial };
