const { withGradleProperties } = require('expo/config-plugins');

// La plantilla limita el Metaspace a 512 MB. Con Java 21, R8 lo agota al compilar
// release y Gradle se queda colgado en lugar de terminar con un error.
const METASPACE = /-XX:MaxMetaspaceSize=\S+/;

module.exports = function withAndroidGradleMemory(config) {
  return withGradleProperties(config, (mod) => {
    const jvmArgs = mod.modResults.find(
      ({ type, key }) => type === 'property' && key === 'org.gradle.jvmargs',
    );
    if (!jvmArgs || !METASPACE.test(jvmArgs.value)) {
      throw new Error('withAndroidGradleMemory: org.gradle.jvmargs no tiene la forma esperada.');
    }
    jvmArgs.value = jvmArgs.value.replace(METASPACE, '-XX:MaxMetaspaceSize=1g');
    return mod;
  });
};
