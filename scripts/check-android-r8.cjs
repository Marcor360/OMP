// Verifica que la carpeta android/ generada aplica R8 en release.
// android/ no se versiona: si se generó antes de un cambio en app.json,
// Gradle compila sin R8 aunque el repositorio esté bien configurado.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const REQUIRED_PROPERTIES = [
  'android.enableMinifyInReleaseBuilds=true',
  'android.enableShrinkResourcesInReleaseBuilds=true',
];
const OPTIMIZED_RULES = 'proguard-android-optimize.txt';

function findR8Problems(gradleProperties, appBuildGradle) {
  const properties = new Set(gradleProperties.split(/\r?\n/).map(line => line.trim()));
  const problems = REQUIRED_PROPERTIES
    .filter(property => !properties.has(property))
    .map(property => `Falta ${property} en android/gradle.properties`);
  if (!appBuildGradle.includes(OPTIMIZED_RULES)) {
    problems.push(`android/app/build.gradle no usa ${OPTIMIZED_RULES}`);
  }
  return problems;
}

function main() {
  const androidDir = join(__dirname, '..', 'android');
  let problems;
  try {
    problems = findR8Problems(
      readFileSync(join(androidDir, 'gradle.properties'), 'utf8'),
      readFileSync(join(androidDir, 'app', 'build.gradle'), 'utf8'),
    );
  } catch {
    problems = ['No existe android/. Ejecuta npm run android:prebuild'];
  }
  if (problems.length) {
    console.error(`R8 no quedará activo en release:\n- ${problems.join('\n- ')}`);
    console.error('Regenera la carpeta nativa con: npm run android:prebuild');
    process.exit(1);
  }
  console.log('R8 activo: minify, shrinkResources y optimización.');
}

if (require.main === module) main();

module.exports = { findR8Problems };
