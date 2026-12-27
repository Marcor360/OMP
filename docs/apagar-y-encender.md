# Apagar y encender OMP

`scripts/interruptor.sh` pausa todo OMP en `ormeprassig-public` y lo vuelve a encender. No borra datos. Se ejecuta en Cloud Shell, desde la carpeta de OMP actualizada:

```bash
cd ~/paridad/omp && git switch main && git pull
bash scripts/interruptor.sh estado
```

| Comando | Qué hace |
| --- | --- |
| `estado` | Muestra qué está encendido. No cambia nada. |
| `apagar` | Cierra Firestore con reglas que niegan todo, pausa las tareas programadas y deja en cero el panel y las funciones. Sigue en Blaze, casi sin gasto. |
| `plan-gratis` | Hace `apagar`, descarga un respaldo y desvincula la facturación (plan Spark). |
| `encender` | Enciende solo lo que apagó el interruptor. |

Antes de cambiar nada, `apagar` guarda en `~/.omp-interruptor` de Cloud Shell qué servicios, tareas y reglas estaban activos. `encender` usa esa lista:

- Lo que ya estaba pausado o apagado a mano se queda así.
- Vuelven las mismas reglas que estaban publicadas, no las de la carpeta. Si publicaste otras mientras OMP estaba apagado, se conservan.
- Si la lista no existe, muestra las tareas en pausa y pide confirmación antes de encender todo y publicar las reglas de la carpeta. Google borra la carpeta personal de Cloud Shell tras [120 días sin uso](https://docs.cloud.google.com/shell/docs/quotas-limits).

## Antes de apagar: Stripe

Stripe sigue cobrando aunque OMP esté apagado. Con OMP todavía encendido, en [Suscripciones](https://dashboard.stripe.com/subscriptions), menú ⋯ de cada una:

- **Pausa temporal:** «Pausar el cobro de pagos», anulando las facturas (`void`). Al volver, «Reanudar el cobro de pagos».
- **Cierre definitivo:** cancelar la suscripción.

Las facturas creadas antes de la pausa se siguen intentando cobrar: anúlalas si no quieres cobrarlas. Stripe reintenta los avisos al webhook hasta tres días; lo que ocurra después no llega solo a OMP.

## Antes de apagar: publicación automática del panel

Cada fusión en `main` de `repo-admin-omp` que cambia `admin-web/` vuelve a publicar el panel, aunque esté apagado. Para evitarlo, abre [Admin web](https://github.com/Marcor360/repo-admin-omp/actions/workflows/admin-web-validate.yml) en GitHub y elige ⋯, «Disable workflow». Mientras esté desactivado tampoco se ejecutan las pruebas del panel.

## Plan gratuito

```bash
npm ci
npx firebase login --no-localhost
bash scripts/interruptor.sh plan-gratis
```

El respaldo contiene datos personales y contraseñas cifradas: guárdalo en un lugar privado y no lo compartas. La copia del bucket `ormeprassig-public-respaldo` no es accesible en Spark; por eso se descarga.

| Servicio | Sin facturación |
| --- | --- |
| Firestore y usuarios | Se conservan. Firestore tiene los límites gratuitos: 1 GiB, 50 000 lecturas y 20 000 escrituras al día. |
| Cloud Storage | Los archivos se conservan, sin acceso hasta volver a Blaze. |
| Funciones y panel (Cloud Run) | Dejan de funcionar. |
| Secret Manager, Artifact Registry, tareas programadas | Google no garantiza que se conserven. |

Google advierte que [algunos recursos pueden eliminarse sin recuperación](https://docs.cloud.google.com/billing/docs/how-to/modify-project) mientras no haya facturación. El código está en GitHub y los secretos se pueden volver a crear desde Stripe. Más detalle: [planes de Firebase](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans).

## Volver a encender

Después de `apagar`:

```bash
bash scripts/interruptor.sh encender
```

Después de `plan-gratis`:

1. `bash scripts/interruptor.sh encender` vincula la facturación. Espera 10 minutos.
2. Publica las funciones. Si pide un secreto, cópialo de Stripe; `APP_BILLING_RETURN_URL` es la dirección de OMP a la que se vuelve tras pagar.

   ```bash
   npm ci && npm ci --prefix functions && npm ci --prefix functions-auth-gen1
   OMP_DEPLOY_PROJECT=ormeprassig-public OMP_ALLOW_PRODUCTION_DEPLOY=1 npm run deploy:functions
   ```

3. Comprueba que `estado` muestra `omp-admin-portal`. Si no aparece, hay que volver a crear el panel.
4. `bash scripts/interruptor.sh encender` enciende lo que estaba activo.
5. Si las funciones publicadas son de una versión más nueva que las reglas, publica también las reglas: `OMP_DEPLOY_PROJECT=ormeprassig-public OMP_ALLOW_PRODUCTION_DEPLOY=1 npm run deploy:rules`.

Al final, vuelve a activar «Admin web» en GitHub («Enable workflow»), reanuda el cobro en Stripe y comprueba en [Webhooks](https://dashboard.stripe.com/webhooks) que el de OMP está activo.

## Límites

- La web de Hostinger se sigue abriendo, pero no carga datos. Para quitarla, desactiva el sitio en Hostinger.
- `deleteUserProfileOnAuthDelete` (Gen1) no se pausa con `apagar`: solo actúa al eliminar una cuenta.
