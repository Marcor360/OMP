const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PRECACHED_FILE = /^(index\.html|_expo\/static\/.+\.(js|css)|assets\/.+\.ttf|icons\/icon-192\.png)$/;

const listFiles = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory()
      ? listFiles(fullPath, base)
      : [path.relative(base, fullPath).split(path.sep).join('/')];
  });

/** Escribe dist/sw.js con la lista de archivos de esta compilación. */
function generateServiceWorker(distDir) {
  const files = listFiles(distDir).filter((file) => PRECACHED_FILE.test(file)).sort();
  if (!files.includes('index.html')) throw new Error(`Missing index.html in ${distDir}`);

  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(fs.readFileSync(path.join(distDir, file)));

  const template = fs.readFileSync(path.join(__dirname, 'service-worker.template.js'), 'utf8');
  const worker = template
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__FILES__', () => JSON.stringify(files.map((file) => encodeURI(`/${file}`)), null, 2));

  fs.writeFileSync(path.join(distDir, 'sw.js'), worker);
  return files.length;
}

module.exports = { generateServiceWorker };

if (require.main === module) {
  const distDir = path.resolve(process.argv[2] ?? path.join(__dirname, '..', 'dist'));
  console.log(`Service worker: ${generateServiceWorker(distDir)} files`);
}
