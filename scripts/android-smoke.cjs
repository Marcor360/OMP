// Recorre el APK de release (R8 activo) en un emulador: primer arranque, idioma,
// login, teclado, botón Atrás, segundo arranque y permisos. No inicia sesión ni
// contacta Firebase. Uso: node scripts/android-smoke.cjs <apk> [carpeta de capturas]
const { execFileSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const { android } = require('../app.json').expo;

const PACKAGE = android.package;
const CONTINUE = /^(Continuar|Continue)$/;
const EMAIL = /^(Correo electrónico|Email address)$/;
const PASSWORD = /^(Contraseña|Password)$/;
/** El rótulo y el campo comparten nombre; solo el campo recibe el foco. */
const INPUT = { isInput: true };
const BACK = '4';

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Nodos de la jerarquía de accesibilidad, que es lo que lee TalkBack. */
const parseNodes = (xml) => Array.from(xml.matchAll(/<node [^>]*>/g), ([node]) => {
  const attribute = (name) => new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? '';
  const [left, top, right, bottom] = (attribute('bounds').match(/\d+/g) ?? []).map(Number);
  return {
    isInput: attribute('class') === 'android.widget.EditText',
    texts: ['text', 'content-desc', 'hint'].map(attribute),
    x: Math.round((left + right) / 2),
    y: Math.round((top + bottom) / 2),
  };
});

const readScreen = () => {
  try {
    adb('shell', 'uiautomator', 'dump', '/sdcard/screen.xml');
    return parseNodes(adb('shell', 'cat', '/sdcard/screen.xml'));
  } catch {
    // Durante una animación no hay jerarquía estable; se vuelve a leer.
    return [];
  }
};

const waitFor = async (pattern, { seconds = 30, isInput = false } = {}) => {
  const deadline = Date.now() + seconds * 1000;
  let nodes = [];
  while (Date.now() < deadline) {
    nodes = readScreen();
    const found = nodes.find((node) => (node.isInput || !isInput) && node.texts.some((text) => pattern.test(text)));
    if (found) return found;
    await sleep(1000);
  }
  const visible = nodes.flatMap(({ texts }) => texts).filter(Boolean);
  throw new Error(`No apareció ${pattern}. En pantalla: ${visible.join(' | ') || 'nada'}`);
};

const tap = ({ x, y }) => adb('shell', 'input', 'tap', String(x), String(y));
const press = (key) => adb('shell', 'input', 'keyevent', key);
const open = () => adb('shell', 'monkey', '-p', PACKAGE, '-c', 'android.intent.category.LAUNCHER', '1');
const keyboardIsOpen = () => /mInputShown=true/.test(adb('shell', 'dumpsys', 'input_method'));
const isInFront = () => adb('shell', 'dumpsys', 'activity', 'activities').split('\n')
  .some((line) => /topResumedActivity|ResumedActivity/.test(line) && line.includes(PACKAGE));

const waitUntil = async (condition, message) => {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    if (condition()) return;
    await sleep(1000);
  }
  throw new Error(message);
};

/** Permisos bloqueados en app.json que una dependencia volvió a añadir. */
const findBlockedPermissions = (packageDump, blocked = android.blockedPermissions) => {
  const requested = new Set(packageDump.match(/android\.permission\.[A-Z_]+/g) ?? []);
  return blocked.filter((permission) => requested.has(permission));
};

async function main([apk, output = 'android-smoke']) {
  mkdirSync(output, { recursive: true });
  const capture = (name) => writeFileSync(
    join(output, `${name}.png`),
    execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }),
  );
  const step = async (name, action) => {
    try {
      await action();
      console.log(`✓ ${name}`);
    } catch (error) {
      capture('fallo');
      writeFileSync(join(output, 'logcat.txt'), adb('logcat', '-d'));
      console.error(adb('logcat', '-d', '-b', 'crash').slice(0, 4000));
      throw new Error(`${name}: ${error.message}`);
    }
  };

  await step('Se instala', () => { adb('install', '-r', apk); });
  await step('No pide permisos bloqueados', () => {
    const found = findBlockedPermissions(adb('shell', 'dumpsys', 'package', PACKAGE));
    if (found.length) throw new Error(found.join(', '));
  });
  adb('logcat', '-c');
  await step('El primer arranque pregunta el idioma', async () => {
    open();
    const button = await waitFor(CONTINUE, { seconds: 90 });
    capture('1-idioma');
    tap(button);
  });
  await step('Muestra el inicio de sesión', async () => {
    await waitFor(EMAIL, INPUT);
    capture('2-login');
  });
  await step('El teclado no tapa la contraseña', async () => {
    tap(await waitFor(EMAIL, INPUT));
    await waitUntil(keyboardIsOpen, 'El teclado no se abrió.');
    await waitFor(PASSWORD, INPUT);
    capture('3-teclado');
  });
  await step('Atrás cierra el teclado y después sale de la app', async () => {
    press(BACK);
    await waitUntil(() => !keyboardIsOpen(), 'El teclado siguió abierto.');
    if (!isInFront()) throw new Error('El primer Atrás cerró la app.');
    press(BACK);
    await waitUntil(() => !isInFront(), 'El segundo Atrás no salió de la app.');
  });
  await step('Al abrir de nuevo recuerda el idioma', async () => {
    adb('shell', 'am', 'force-stop', PACKAGE);
    open();
    await waitFor(EMAIL, { ...INPUT, seconds: 60 });
    capture('4-segundo-arranque');
  });
  await step('No hubo cierres inesperados', () => {
    const crashes = adb('logcat', '-d', '-b', 'crash');
    if (crashes.includes(PACKAGE)) throw new Error(crashes.slice(0, 2000));
  });
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  });
}

module.exports = { findBlockedPermissions, parseNodes };
