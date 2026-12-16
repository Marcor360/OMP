# Actualización controlada de Expo

La ejecución CI del 3 de diciembre de 2026 reportó incompatibilidades en expo, expo-constants, expo-notifications, expo-router, expo-sharing y expo-splash-screen. La lista del catálogo remoto puede cambiar, por lo que se debe recalcular en el momento de preparar el candidato.

El workflow **Expo dependency update candidate** genera un diff de package.json y package-lock.json mediante Expo/npm, respetando `.npmrc` (`min-release-age=7`). No escribe en GitHub ni cambia producción. El diff se encuentra en el paso **Generate compatible candidate using Expo and npm**. El siguiente paso comprueba que el lockfile sea instalable mediante npm ci y ejecuta las comprobaciones.

Aplicar el diff sólo tras revisar los cambios, conservar las integridades generadas por npm y repetir CI sobre el commit final. El workflow CI normal sigue exigiendo compatibilidad de Expo; el candidato no reemplaza ese check. Si la política de antigüedad bloquea una versión recién publicada, no desactivarla automáticamente. No incluir credenciales ni archivos de entorno en el diff.

Para reproducir en un equipo con Node 24.12+, npm compatible con la política de antigüedad y acceso al registro:

```bash
npm ci
npm config get min-release-age
./node_modules/.bin/expo install --fix --npm
git diff -- package.json package-lock.json
npm ci
npm run validate
npm run build:web
```

La compatibilidad de expo-notifications requiere además pruebas físicas antes de publicar; este workflow no envía notificaciones.
