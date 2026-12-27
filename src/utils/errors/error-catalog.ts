/**
 * Catálogo único de errores visibles de OMP.
 *
 * - `match`: mensajes que lanzan Cloud Functions y los servicios de la app. `{x}` captura un valor.
 * - `codes`: códigos de Firebase o de `CleaningServiceError` que se traducen a esta entrada.
 * - `es` / `en`: lo que ve el usuario (qué pasó y qué hacer).
 * - `why`: causa probable, solo para la documentación.
 *
 * Los códigos son públicos: no reutilices ni renumeres uno existente.
 * Tras editar este archivo ejecuta `npm run docs:errors`.
 */
export interface ErrorText {
  cause: string;
  fix: string;
}

export interface ErrorDefinition {
  match?: readonly string[];
  codes?: readonly string[];
  es: ErrorText;
  en: ErrorText;
  why: string;
}

const defineErrors = <T extends Record<string, ErrorDefinition>>(errors: T): T => errors;

export const ERROR_CATALOG = defineErrors({
  // ─── Inicio de sesión ───────────────────────────────────────────────────────
  'AUT-001': {
    codes: ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/user-disabled'],
    es: { cause: 'Correo o contraseña incorrectos.', fix: 'Verifica los datos. Si no recuerdas tu contraseña, pide en persona a un administrador que la cambie.' },
    en: { cause: 'Email or password is incorrect.', fix: 'Check your details. If you forgot your password, ask an administrator in person to change it.' },
    why: 'El correo no existe, la contraseña no coincide o la cuenta está desactivada en Firebase Auth. Se muestra el mismo mensaje en los tres casos para no revelar qué cuentas existen.',
  },
  'AUT-002': {
    codes: ['auth/too-many-requests'],
    es: { cause: 'Hubo demasiados intentos de inicio de sesión.', fix: 'Espera unos minutos e inténtalo de nuevo.' },
    en: { cause: 'There were too many sign-in attempts.', fix: 'Wait a few minutes and try again.' },
    why: 'Firebase Auth bloquea temporalmente el dispositivo o la cuenta tras varios intentos fallidos.',
  },
  'AUT-003': {
    codes: ['auth/network-request-failed'],
    es: { cause: 'No se pudo conectar para iniciar sesión.', fix: 'Revisa tu conexión a internet e inténtalo de nuevo.' },
    en: { cause: 'Unable to connect to sign in.', fix: 'Check your internet connection and try again.' },
    why: 'El dispositivo no tiene internet, o una red, VPN o firewall bloquea los servicios de Google.',
  },
  'AUT-004': {
    codes: ['auth/user-token-expired', 'auth/invalid-user-token', 'auth/requires-recent-login'],
    es: { cause: 'Tu sesión ya no es válida.', fix: 'Cierra sesión y vuelve a entrar.' },
    en: { cause: 'Your session is no longer valid.', fix: 'Sign out and sign in again.' },
    why: 'Un administrador cambió la contraseña o desactivó la cuenta, y Firebase revocó la sesión.',
  },
  'AUT-005': {
    es: { cause: 'No se pudo iniciar sesión.', fix: 'Inténtalo de nuevo. Si continúa, comparte este código con un administrador.' },
    en: { cause: 'Unable to sign in.', fix: 'Try again. If it continues, share this code with an administrator.' },
    why: 'Firebase Auth devolvió un error sin entrada propia en el catálogo.',
  },
  'AUT-006': {
    match: ['No se pudo comprobar tu huella.', 'La solicitud de huella venció.'],
    es: { cause: 'No se pudo comprobar tu huella o rostro.', fix: 'Inténtalo de nuevo o entra con tu contraseña.' },
    en: { cause: 'Unable to verify your fingerprint or face.', fix: 'Try again or sign in with your password.' },
    why: 'El equipo respondió con datos que no corresponden a la solicitud, o pasaron más de 5 minutos desde que se pidió la huella.',
  },
  'AUT-007': {
    match: ['La huella ya no está activa en este equipo.'],
    es: { cause: 'La huella ya no está activa en este equipo.', fix: 'Entra con tu contraseña y actívala de nuevo en Configuración.' },
    en: { cause: 'Fingerprint sign-in is no longer active on this computer.', fix: 'Sign in with your password and turn it on again in Settings.' },
    why: 'Se quitó desde Configuración, o un administrador cambió la contraseña del usuario, lo que borra todas sus huellas.',
  },
  'AUT-008': {
    match: ['Confirma tu contraseña para activar la huella.'],
    es: { cause: 'Hay que confirmar tu contraseña para activar la huella.', fix: 'Escríbela de nuevo e inténtalo otra vez.' },
    en: { cause: 'You must confirm your password to turn on fingerprint sign-in.', fix: 'Enter it again and retry.' },
    why: 'Pasaron más de 5 minutos desde que se confirmó la contraseña. Evita que alguien active su huella en una sesión que quedó abierta.',
  },
  'AUT-009': {
    match: ['Ya tienes el máximo de equipos con huella.'],
    es: { cause: 'Llegaste al máximo de 10 equipos con huella.', fix: 'Quita uno que ya no uses e inténtalo de nuevo.' },
    en: { cause: 'You reached the limit of 10 computers with fingerprint sign-in.', fix: 'Remove one you no longer use and try again.' },
    why: 'Cada usuario puede activar la huella en 10 equipos como máximo.',
  },

  // ─── Sesión y cuenta ────────────────────────────────────────────────────────
  'SES-001': {
    match: ['Debes iniciar sesion.'],
    codes: ['unauthenticated'],
    es: { cause: 'Tu sesión expiró o no has iniciado sesión.', fix: 'Vuelve a iniciar sesión.' },
    en: { cause: 'Your session expired or you are not signed in.', fix: 'Sign in again.' },
    why: 'La petición llegó sin credenciales válidas: sesión vencida o revocada. También ocurre si App Check rechaza el dispositivo.',
  },
  'SES-002': {
    match: [
      'No existe perfil del usuario autenticado.',
      'No se encontro el perfil del usuario.',
      'No se encontro el perfil del usuario autenticado.',
      'No se encontro tu perfil.',
    ],
    es: { cause: 'Tu cuenta no tiene un perfil en OMP.', fix: 'Pide a un administrador que revise tu usuario.' },
    en: { cause: 'Your account does not have an OMP profile.', fix: 'Ask an administrator to check your user.' },
    why: 'La cuenta existe en Firebase Auth, pero falta el documento /users/{uid}: se eliminó o el alta quedó incompleta.',
  },
  'SES-003': {
    match: [
      'Tu usuario esta inactivo.',
      'El usuario autenticado esta inactivo.',
      'Tu usuario no esta activo.',
      'Tu cuenta esta inactiva. Contacta a un administrador.',
    ],
    es: { cause: 'Tu cuenta está inactiva.', fix: 'Pide a un administrador que la active.' },
    en: { cause: 'Your account is inactive.', fix: 'Ask an administrator to activate it.' },
    why: 'El campo isActive del perfil es false porque un administrador desactivó la cuenta.',
  },
  'SES-004': {
    match: [
      'Tu cuenta no tiene una congregacion asignada.',
      'Tu cuenta no tiene congregacion asignada.',
      'Tu usuario no tiene congregacion asignada.',
      'No se encontro la congregacion del usuario actual.',
      'No se pudo identificar la congregacion del usuario.',
      'No se encontro tu congregacion.',
      'No hay congregacion activa.',
      'Necesitas una congregacion y usuario activo.',
    ],
    es: { cause: 'Tu cuenta no tiene una congregación asignada.', fix: 'Pide a un administrador que revise tu usuario.' },
    en: { cause: 'Your account has no congregation assigned.', fix: 'Ask an administrator to check your user.' },
    why: 'El perfil no tiene congregationId, o todavía no terminaba de cargar cuando se hizo la acción.',
  },
  'SES-005': {
    match: ['Perfil de usuario invalido.', 'Perfil de usuario invalido o inactivo.', 'Rol de usuario invalido.'],
    es: { cause: 'Tu perfil está inactivo o tiene datos incompletos.', fix: 'Pide a un administrador que revise tu estado, rol y congregación.' },
    en: { cause: 'Your profile is inactive or has incomplete data.', fix: 'Ask an administrator to check your status, role and congregation.' },
    why: 'Falta el rol o la congregación en el perfil, el rol no es admin, supervisor o user, o la cuenta está inactiva.',
  },
  'SES-006': {
    match: ['La cuenta activa cambió.', 'Account changed', 'Push account changed', 'Congregation changed'],
    es: { cause: 'La cuenta activa cambió mientras se guardaba.', fix: 'Verifica con qué usuario entraste y repite la acción.' },
    en: { cause: 'The active account changed while saving.', fix: 'Check which user is signed in and repeat the action.' },
    why: 'Se cerró sesión o entró otro usuario en el mismo dispositivo antes de que terminara la operación.',
  },
  'SES-007': {
    match: ['La congregacion {name} ({id}) esta desactivada. Motivo: {reason}.'],
    es: { cause: 'La congregación {name} está desactivada. Motivo: {reason}.', fix: 'Contacta al administrador de tu congregación.' },
    en: { cause: 'The congregation {name} is deactivated. Reason: {reason}.', fix: 'Contact your congregation administrator.' },
    why: 'La congregación fue bloqueada desde la administración general, por ejemplo por mantenimiento o por pago.',
  },
  'SES-008': {
    match: ['El acceso de la congregacion esta en pausa, bloqueado o en mantenimiento.'],
    es: { cause: 'El acceso de tu congregación está en pausa.', fix: 'Contacta al administrador de tu congregación e inténtalo más tarde.' },
    en: { cause: 'Your congregation’s access is paused.', fix: 'Contact your congregation administrator and try again later.' },
    why: 'La administración general pausó, bloqueó o archivó la congregación, o hay un mantenimiento activo. Cloud Functions aplica el mismo bloqueo que las reglas de Firestore.',
  },

  // ─── Permisos ───────────────────────────────────────────────────────────────
  'PER-001': {
    match: ['No tienes permisos para realizar esta operacion.'],
    codes: ['permission-denied', 'PERMISSION_DENIED'],
    es: { cause: 'No tienes permiso para realizar esta operación.', fix: 'Si la necesitas, pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have permission to do this.', fix: 'If you need it, ask an administrator to check your permissions.' },
    why: 'Las reglas de Firestore o Cloud Functions rechazaron la acción: falta el permiso, la cuenta está inactiva o la congregación tiene acceso restringido por pago.',
  },
  'PER-002': {
    match: [
      'No puedes gestionar otra congregacion.',
      'No puedes consultar otra congregacion.',
      'No puedes gestionar pagos de otra congregacion.',
      'No puedes ver pagos de otra congregacion.',
      'No puedes crear grupos en otra congregacion.',
      'No puedes gestionar grupos de otra congregacion.',
      'No puedes ver grupos de otra congregacion.',
      'No puedes gestionar reuniones de otra congregacion.',
      'No puedes modificar reuniones de otra congregacion.',
      'No puedes gestionar asignaciones de otra congregacion.',
      'No puedes gestionar salidas de otra congregacion.',
      'No puedes editar salidas de otra congregación.',
      'No puedes crear usuarios en otra congregacion.',
      'No puedes modificar usuarios de otra congregacion.',
      'No puedes desactivar usuarios de otra congregacion.',
      'No puedes eliminar usuarios de otra congregacion.',
      'La lista no pertenece a esta congregacion.',
    ],
    es: { cause: 'Ese registro pertenece a otra congregación.', fix: 'Solo puedes trabajar con datos de tu congregación. Actualiza la pantalla e inténtalo de nuevo.' },
    en: { cause: 'That record belongs to another congregation.', fix: 'You can only work with your own congregation. Refresh the screen and try again.' },
    why: 'El congregationId del registro no coincide con el de tu perfil. Es el aislamiento entre congregaciones; suele deberse a un enlace antiguo o a un cambio de congregación.',
  },
  'PER-003': {
    match: ['No tienes permisos para gestionar usuarios.', 'No tienes permisos para ver usuarios.', 'No tienes permisos para editar este usuario.'],
    es: { cause: 'No tienes permiso para ver o administrar usuarios.', fix: 'Pide a un administrador el permiso del área Usuarios.' },
    en: { cause: 'You do not have permission to view or manage users.', fix: 'Ask an administrator for the Users permission.' },
    why: 'El perfil no tiene la acción necesaria en el área Usuarios.',
  },
  'PER-004': {
    match: [
      'Los permisos delegados no permiten asignar rol, privilegios ni funciones.',
      'Los permisos delegados no permiten cambiar rol, permisos, privilegios ni funciones.',
    ],
    es: { cause: 'Tus permisos no permiten cambiar rol, permisos, privilegios ni funciones.', fix: 'Guarda solo los datos básicos o pide el cambio a un administrador.' },
    en: { cause: 'Your permissions do not allow changing roles, permissions, privileges or functions.', fix: 'Save only the basic details or ask an administrator to make the change.' },
    why: 'Solo un administrador puede cambiar estos campos. Así se evita que alguien amplíe sus propios permisos.',
  },
  'PER-005': {
    match: [
      'Solo un administrador puede modificar a otro administrador.',
      'Solo un administrador puede cambiar contrasenas.',
      'Solo un administrador puede desactivar a otro administrador.',
      'Solo un administrador puede eliminar a otro administrador.',
    ],
    es: { cause: 'Solo un administrador puede modificar a otro administrador.', fix: 'Pide el cambio a un administrador.' },
    en: { cause: 'Only an administrator can change another administrator.', fix: 'Ask an administrator to make the change.' },
    why: 'Un supervisor con permiso de Usuarios intentó cambiar, desactivar o eliminar una cuenta con rol admin.',
  },
  'PER-006': {
    match: [
      'Solo admin, supervisor o encargado de reuniones pueden crear, editar o eliminar reuniones.',
      'Solo admin, supervisor o encargado de reuniones pueden publicar reuniones.',
    ],
    es: { cause: 'No tienes permiso para administrar o publicar reuniones.', fix: 'Pide a un administrador el permiso del área Reuniones.' },
    en: { cause: 'You do not have permission to manage or publish meetings.', fix: 'Ask an administrator for the Meetings permission.' },
    why: 'El perfil no es administrador ni tiene asignada el área Reuniones con la acción necesaria.',
  },
  'PER-007': {
    match: ['No tienes acceso a esta reunion.'],
    es: { cause: 'Esta reunión todavía no está publicada.', fix: 'Espera a que el encargado la publique.' },
    en: { cause: 'This meeting has not been published yet.', fix: 'Wait until the person in charge publishes it.' },
    why: 'Los borradores solo los ve quien administra reuniones.',
  },
  'PER-008': {
    match: ['No tienes permisos para gestionar asignaciones.'],
    es: { cause: 'No tienes permiso para administrar asignaciones.', fix: 'Pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have permission to manage assignments.', fix: 'Ask an administrator to check your permissions.' },
    why: 'El perfil no puede administrar las asignaciones de esa reunión.',
  },
  'PER-009': {
    match: [
      'No tienes permisos para ver limpieza.',
      'No tienes permisos para gestionar limpieza.',
      'No tienes permisos para publicar limpieza.',
      'Solo un administrador puede eliminar grupos de limpieza.',
    ],
    es: { cause: 'No tienes permiso para esta acción de limpieza.', fix: 'Pide a un administrador el permiso del área Limpieza. Solo un administrador puede eliminar grupos.' },
    en: { cause: 'You do not have permission for this cleaning action.', fix: 'Ask an administrator for the Cleaning permission. Only an administrator can delete groups.' },
    why: 'Falta la acción correspondiente en el área Limpieza, o alguien que no es administrador intentó eliminar un grupo.',
  },
  'PER-010': {
    match: ['No tienes permisos para publicar acomodadores y microfonos.', 'No tienes permisos para editar acomodadores y microfonos.'],
    es: { cause: 'No tienes permiso para editar o publicar acomodadores y micrófonos.', fix: 'Pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have permission to edit or publish attendants and microphones.', fix: 'Ask an administrator to check your permissions.' },
    why: 'Falta el permiso de editar o de publicar en el área de acomodadores y micrófonos. Son permisos separados.',
  },
  'PER-011': {
    match: [
      'No tienes permisos para administrar eventos.',
      'No tienes permisos para editar este evento.',
      'No tienes permisos para eliminar este evento.',
      'Solo un administrador activo de la congregación puede modificar estos grupos.',
    ],
    es: { cause: 'No tienes permiso para modificar eventos o grupos de servicio.', fix: 'Pide el cambio a un administrador.' },
    en: { cause: 'You do not have permission to change events or service groups.', fix: 'Ask an administrator to make the change.' },
    why: 'La cuenta no puede administrar eventos, o no es un administrador activo de la congregación.',
  },
  'PER-012': {
    match: ['No tienes permisos para gestionar salidas a discursar.', 'No tienes permisos para editar los temas de discursos.'],
    es: { cause: 'No tienes permiso para administrar discursos.', fix: 'Pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have permission to manage talks.', fix: 'Ask an administrator to check your permissions.' },
    why: 'El perfil no tiene permiso para editar salidas a discursar ni temas de discursos.',
  },
  'PER-013': {
    match: ['No tienes permisos para ver la planificacion.', 'Solo un administrador activo puede refrescar el resumen.'],
    es: { cause: 'No tienes permiso para ver la planificación o actualizar el resumen.', fix: 'Pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have permission to view planning or refresh the summary.', fix: 'Ask an administrator to check your permissions.' },
    why: 'Los indicadores de planificación y el resumen general están reservados a responsables autorizados.',
  },
  'PER-014': {
    match: [
      'Solo el coordinador o el secretario pueden generar el organigrama.',
      'No tienes permisos para crear departamentos del organigrama.',
      'No tienes permisos para modificar el organigrama.',
    ],
    es: { cause: 'Solo el coordinador o el secretario pueden modificar el organigrama.', fix: 'Pide el cambio a uno de ellos.' },
    en: { cause: 'Only the coordinator or the secretary can change the organization chart.', fix: 'Ask one of them to make the change.' },
    why: 'El usuario no tiene el cargo de Coordinador ni de Secretario.',
  },
  'PER-015': {
    match: [
      'No tienes permiso para ver facturacion.',
      'Solo coordinador o tesorero puede gestionar cobros.',
      'Solo el administrador raiz puede gestionar exenciones de facturacion.',
    ],
    es: { cause: 'No tienes permiso para esta acción de pagos.', fix: 'Pide a un administrador que revise tu permiso de Pagos.' },
    en: { cause: 'You do not have permission for this billing action.', fix: 'Ask an administrator to check your Billing permission.' },
    why: 'Los pagos requieren el permiso o el cargo autorizado (coordinador o tesorería). Las exenciones son solo del administrador raíz.',
  },
  'PER-016': {
    match: ['No tienes acceso al organigrama congregacional.'],
    es: { cause: 'No tienes acceso al organigrama.', fix: 'Pide a un administrador que revise tus permisos.' },
    en: { cause: 'You do not have access to the organization chart.', fix: 'Ask an administrator to check your permissions.' },
    why: 'El perfil no tiene permiso para ver el organigrama.',
  },

  // ─── Usuarios ───────────────────────────────────────────────────────────────
  'USR-001': {
    match: ['Usuario no encontrado.', 'El usuario no existe.', 'El usuario {name} no existe.', 'Hermano no encontrado.'],
    es: { cause: 'No se encontró a la persona seleccionada.', fix: 'Actualiza la lista y vuelve a seleccionarla.' },
    en: { cause: 'The selected person was not found.', fix: 'Refresh the list and select them again.' },
    why: 'El usuario se eliminó o la lista en pantalla estaba desactualizada.',
  },
  'USR-002': {
    match: ['Faltan datos requeridos para crear usuario: {fields}.'],
    es: { cause: 'Faltan datos para crear el usuario: {fields}.', fix: 'Completa esos campos y guarda de nuevo.' },
    en: { cause: 'Some details are missing to create the user: {fields}.', fix: 'Fill in those fields and save again.' },
    why: 'El formulario se envió sin uno de los campos obligatorios.',
  },
  'USR-003': {
    match: ['La contrasena debe tener al menos 6 caracteres.', 'UID o contrasena invalida.'],
    es: { cause: 'La contraseña no es válida.', fix: 'Escribe una de al menos 6 caracteres.' },
    en: { cause: 'The password is not valid.', fix: 'Enter one with at least 6 characters.' },
    why: 'Firebase Auth exige un mínimo de 6 caracteres.',
  },
  'USR-004': {
    match: ['No se pudo generar un correo disponible para este usuario.'],
    es: { cause: 'No se pudo generar un correo disponible para este nombre.', fix: 'Agrega el segundo nombre o el segundo apellido y guarda de nuevo.' },
    en: { cause: 'No available email could be generated for this name.', fix: 'Add a middle name or second last name and save again.' },
    why: 'Ya existen demasiadas cuentas con el mismo nombre y apellido en ese dominio.',
  },
  'USR-005': {
    match: ['La congregación tiene {total} usuarios activos y su plan permite {limit}. No quedan lugares disponibles.'],
    es: { cause: 'La congregación tiene {total} usuarios activos y su plan permite {limit}.', fix: 'Desactiva usuarios que ya no participan o cambia a un plan mayor.' },
    en: { cause: 'The congregation has {total} active users and its plan allows {limit}.', fix: 'Deactivate users who no longer take part or move to a larger plan.' },
    why: 'Los planes permiten 100, 170 o 270 usuarios activos. Crear o reactivar a alguien superaría el límite.',
  },
  'USR-006': {
    match: ['No puedes cambiar tu propia contrasena desde este flujo.'],
    es: { cause: 'No puedes cambiar tu propia contraseña.', fix: 'Pide en persona a otro administrador que la cambie.' },
    en: { cause: 'You cannot change your own password.', fix: 'Ask another administrator in person to change it.' },
    why: 'Regla del producto: las contraseñas las cambia un administrador en persona.',
  },
  'USR-007': {
    match: ['No puedes desactivar tu propio usuario.', 'No puedes eliminar tu propio usuario.'],
    es: { cause: 'No puedes desactivar ni eliminar tu propio usuario.', fix: 'Pide a otro administrador que lo haga.' },
    en: { cause: 'You cannot deactivate or delete your own user.', fix: 'Ask another administrator to do it.' },
    why: 'Protección para que una congregación no se quede sin acceso por accidente.',
  },
  'USR-008': {
    match: ['Este usuario fue creado por el sistema principal y no se puede eliminar.'],
    es: { cause: 'Este usuario fue creado por el sistema principal y no se puede eliminar.', fix: 'Si ya no debe entrar, desactívalo.' },
    en: { cause: 'This user was created by the main system and cannot be deleted.', fix: 'If they should no longer have access, deactivate them.' },
    why: 'Es la cuenta inicial de la congregación y está protegida.',
  },
  'USR-009': {
    match: ['No se puede eliminar el usuario: tiene referencias activas que deben reasignarse.'],
    es: { cause: 'Este usuario tiene asignaciones o cargos activos.', fix: 'Reasígnalos a otra persona y vuelve a eliminarlo.' },
    en: { cause: 'This user has active assignments or positions.', fix: 'Reassign them to someone else and delete the user again.' },
    why: 'Eliminarlo dejaría reuniones, grupos o listas apuntando a alguien que no existe.',
  },
  'USR-010': {
    match: [
      'Ya existe un Coordinador activo en esta congregacion.',
      'Ya existe un Secretario activo en esta congregacion.',
      'Ya existe un {position} activo en esta congregacion.',
      'Esta funcion congregacional ya esta ocupada.',
    ],
    es: { cause: 'Ese cargo o función ya lo tiene otra persona activa.', fix: 'Quítaselo primero a esa persona y vuelve a guardar.' },
    en: { cause: 'Another active person already holds that position or function.', fix: 'Remove it from that person first and save again.' },
    why: 'Coordinador, Secretario y algunos cargos admiten una sola persona activa por congregación.',
  },
  'USR-011': {
    match: ['Una misma persona no puede ser Coordinador y Secretario a la vez.'],
    es: { cause: 'Una persona no puede ser Coordinador y Secretario a la vez.', fix: 'Deja solo uno de los dos cargos.' },
    en: { cause: 'One person cannot be both Coordinator and Secretary.', fix: 'Keep only one of the two positions.' },
    why: 'Se seleccionaron ambos cargos para el mismo usuario.',
  },
  'USR-012': {
    match: ['Solo usuarios con rol admin pueden ser Coordinador o Secretario.'],
    es: { cause: 'Coordinador y Secretario requieren el rol Administrador.', fix: 'Cambia el rol del usuario o elige otro cargo.' },
    en: { cause: 'Coordinator and Secretary require the Administrator role.', fix: 'Change the user’s role or choose another position.' },
    why: 'Se asignó uno de esos cargos a un usuario con rol Supervisor o Usuario.',
  },
  'USR-013': {
    match: ['El departamento es obligatorio para {position}.', 'Coordinador y Secretario no deben tener departamento.', 'Departamento de servicio invalido.', 'Asignacion de servicio invalida.'],
    es: { cause: 'El cargo y el departamento no son compatibles.', fix: 'Elige un departamento para Encargado, Auxiliar o Apoyo. Coordinador y Secretario no llevan departamento.' },
    en: { cause: 'The position and the department do not match.', fix: 'Choose a department for Lead, Assistant or Support. Coordinator and Secretary have no department.' },
    why: 'El cargo se guardó sin departamento, con uno desconocido o con uno que no le corresponde.',
  },
  'USR-014': {
    match: [
      'Un usuario no puede ser Precursor Regular y Auxiliar al mismo tiempo.',
      'Un usuario no puede ser Anciano y Siervo Ministerial al mismo tiempo.',
    ],
    es: { cause: 'Los privilegios seleccionados no pueden combinarse.', fix: 'Elige solo Anciano o Siervo Ministerial, y solo Precursor Regular o Auxiliar.' },
    en: { cause: 'The selected privileges cannot be combined.', fix: 'Choose either Elder or Ministerial Servant, and either Regular or Auxiliary Pioneer.' },
    why: 'Se marcaron dos privilegios que se excluyen entre sí.',
  },
  'USR-015': {
    match: [
      'No se permiten mas de 20 funciones congregacionales.',
      'Funciones congregacionales invalidas.',
      'No se permiten funciones congregacionales duplicadas.',
    ],
    es: { cause: 'Las funciones congregacionales no son válidas.', fix: 'Deja como máximo 20 y sin repetir.' },
    en: { cause: 'The congregation functions are not valid.', fix: 'Keep at most 20, with no duplicates.' },
    why: 'Hay más de 20 funciones, una repetida o una que el sistema no reconoce.',
  },
  'USR-016': {
    match: [
      'Permisos invalidos.',
      'Permisos contienen departamentos no permitidos.',
      'Permisos por departamento invalidos.',
      'Permisos contienen acciones no permitidas.',
      'Los permisos deben ser booleanos.',
      'Permisos de territorios invalidos.',
      'Permisos de territorios contienen acciones no permitidas.',
      'Los permisos de territorios deben ser booleanos.',
    ],
    es: { cause: 'Los permisos seleccionados no son válidos.', fix: 'Actualiza la app, vuelve a abrir el usuario y selecciona los permisos otra vez.' },
    en: { cause: 'The selected permissions are not valid.', fix: 'Update the app, reopen the user and select the permissions again.' },
    why: 'La versión de la app envió un área o acción que el servidor no reconoce, normalmente por estar desactualizada.',
  },
  'USR-017': {
    match: ['Rol invalido.', 'Genero invalido.', 'Perfil de participación inválido.', '{field} contiene campos no permitidos.', '{field} debe contener valores booleanos.'],
    es: { cause: 'Un dato del usuario no es válido.', fix: 'Revisa rol, género, privilegios y participación, y guarda de nuevo.' },
    en: { cause: 'One of the user’s details is not valid.', fix: 'Check role, gender, privileges and participation, then save again.' },
    why: 'El formulario envió un valor fuera de las opciones permitidas, normalmente desde una versión antigua de la app.',
  },
  'USR-018': {
    match: ['El perfil creado no pudo verificarse en Firestore.', 'No se pudo confirmar la creacion del usuario. Verifica que Cloud Functions este desplegado.', 'La funcion respondio, pero el perfil no quedo guardado en Firestore. Intenta de nuevo.'],
    es: { cause: 'No se pudo confirmar que el usuario se creó.', fix: 'Búscalo en la lista antes de volver a crearlo, para no duplicarlo.' },
    en: { cause: 'We could not confirm that the user was created.', fix: 'Look for them in the list before creating them again, to avoid a duplicate.' },
    why: 'El servidor respondió, pero el perfil no se pudo leer después: hubo un corte de red o el alta quedó incompleta.',
  },
  'USR-019': {
    match: [
      'La funcion respondio, pero no se pudo confirmar el usuario actualizado.',
      'La funcion respondio, pero Firestore no reflejo los nombramientos o cargos actualizados. Intenta de nuevo.',
    ],
    es: { cause: 'No se pudo confirmar que los cambios del usuario se guardaron.', fix: 'Vuelve a abrir el usuario, revisa sus datos y guarda de nuevo si falta algo.' },
    en: { cause: 'We could not confirm that the user’s changes were saved.', fix: 'Reopen the user, check their details and save again if something is missing.' },
    why: 'El perfil leído después de guardar no coincide con lo enviado, por red inestable o porque otra persona lo editó a la vez.',
  },
  'USR-020': {
    match: ['El usuario ya no pertenece a esta congregación.', 'El usuario no pertenece a la congregacion.', 'El usuario {name} no pertenece a esta congregacion.'],
    es: { cause: 'La persona seleccionada no pertenece a esta congregación.', fix: 'Actualiza la lista y elige a otra persona.' },
    en: { cause: 'The selected person does not belong to this congregation.', fix: 'Refresh the list and choose someone else.' },
    why: 'El usuario cambió de congregación o la lista en pantalla estaba desactualizada.',
  },
  'USR-021': {
    match: ['El usuario {name} esta inactivo.'],
    es: { cause: '{name} tiene la cuenta inactiva.', fix: 'Actívala o elige a otra persona.' },
    en: { cause: '{name} has an inactive account.', fix: 'Activate it or choose someone else.' },
    why: 'Se intentó asignar a una persona desactivada.',
  },
  'USR-022': {
    match: ['Esta cuenta esta protegida por el sistema principal.'],
    es: { cause: 'Esta cuenta está protegida y no se puede modificar.', fix: 'Contacta a la administración general de OMP.' },
    en: { cause: 'This account is protected and cannot be changed.', fix: 'Contact OMP’s general administration.' },
    why: 'Es una cuenta del sistema principal o de la administración general; un administrador de congregación no puede cambiarla.',
  },
  'USR-023': {
    match: ['Solo un administrador puede usar la carga masiva de usuarios.'],
    es: { cause: 'La carga masiva de usuarios es solo para administradores.', fix: 'Pide a un administrador que la haga.' },
    en: { cause: 'Bulk user upload is for administrators only.', fix: 'Ask an administrator to do it.' },
    why: 'La plantilla cambia roles, cargos y contraseñas iniciales; esos datos no se delegan a supervisores.',
  },
  'USR-024': {
    match: ['La plantilla de usuarios no es válida. Descárgala de nuevo.'],
    es: { cause: 'La plantilla de usuarios contiene datos que OMP no reconoce.', fix: 'Descarga una plantilla nueva, copia tus cambios y vuelve a cargarla.' },
    en: { cause: 'The user template contains data OMP does not recognize.', fix: 'Download a new template, copy your changes and upload it again.' },
    why: 'Una celda supera 200 caracteres, el archivo tiene más de 1000 filas o la versión de la app no coincide con la de Functions.',
  },
  'USR-025': {
    match: ['Otra carga de usuarios está en curso en esta congregación.'],
    es: { cause: 'Otra carga de usuarios está en curso en esta congregación.', fix: 'Espera unos minutos y vuelve a intentarlo.' },
    en: { cause: 'Another user upload is running in this congregation.', fix: 'Wait a few minutes and try again.' },
    why: 'Solo se permite una carga a la vez para no crear usuarios duplicados. Si una se interrumpe, el bloqueo vence en 6 minutos.',
  },

  // ─── Reuniones ──────────────────────────────────────────────────────────────
  'REU-001': {
    match: ['Reunion no encontrada.'],
    es: { cause: 'No se encontró la reunión.', fix: 'Actualiza la lista de reuniones.' },
    en: { cause: 'The meeting was not found.', fix: 'Refresh the meeting list.' },
    why: 'La reunión se eliminó o el enlace es antiguo.',
  },
  'REU-002': {
    match: ['La reunión cambió. Vuelve a abrirla antes de guardar o publicar.'],
    es: { cause: 'Otra persona cambió esta reunión mientras la editabas.', fix: 'Vuelve a abrirla para ver la versión actual y aplica tus cambios.' },
    en: { cause: 'Someone else changed this meeting while you were editing it.', fix: 'Reopen it to see the current version and apply your changes.' },
    why: 'Dos personas editaron la misma reunión. Se detiene el guardado para no borrar el trabajo de la otra.',
  },
  'REU-003': {
    match: ['No se pueden guardar reuniones con fechas que ya pasaron.', 'No se pueden crear reuniones con fechas que ya pasaron.'],
    es: { cause: 'La fecha de la reunión ya pasó.', fix: 'Elige una fecha de hoy en adelante.' },
    en: { cause: 'The meeting date has already passed.', fix: 'Choose today or a later date.' },
    why: 'La fecha elegida es anterior a hoy, o el reloj del dispositivo está mal configurado.',
  },
  'REU-004': {
    match: ['Solo se pueden programar reuniones dentro de los proximos 2 meses.'],
    es: { cause: 'La fecha está a más de 2 meses.', fix: 'Elige una fecha dentro de los próximos 2 meses.' },
    en: { cause: 'The date is more than 2 months away.', fix: 'Choose a date within the next 2 months.' },
    why: 'El sistema limita la programación anticipada a 2 meses.',
  },
  'REU-005': {
    match: [
      'Ya existe una reunion de {type} para ese rango ({start} al {end}).',
      'Ya existe otra reunion de {type} para ese rango ({start} al {end}).',
      'Ya existe una reunion de {type} para esa fecha.',
    ],
    es: { cause: 'Ya existe una reunión del mismo tipo en esa fecha.', fix: 'Edita la reunión existente o elige otra semana.' },
    en: { cause: 'There is already a meeting of the same type on that date.', fix: 'Edit the existing meeting or choose another week.' },
    why: 'Solo puede haber una reunión de entre semana y una de fin de semana por semana.',
  },
  'REU-006': {
    match: [
      'La reunion debe tener un tipo valido.',
      'La reunion debe tener un rango de fechas valido.', 'La reunion debe tener una fecha valida.', 'La fecha de reunion no es valida.'],
    es: { cause: 'La fecha de la reunión no es válida.', fix: 'Selecciona la fecha otra vez y guarda.' },
    en: { cause: 'The meeting date is not valid.', fix: 'Select the date again and save.' },
    why: 'Falta la fecha de inicio o fin, o el fin es anterior al inicio.',
  },
  'REU-007': {
    match: [
      'La reunion debe incluir al menos una seccion.',
      'La reunion de fin de semana no tiene sesiones validas.',
      'La reunion aun no esta lista para asignaciones.', 'La reunion debe tener al menos una seccion antes de pasar a asignaciones.'],
    es: { cause: 'La reunión aún no está lista para asignaciones.', fix: 'Agrega al menos una sección al programa y guarda antes de asignar.' },
    en: { cause: 'The meeting is not ready for assignments yet.', fix: 'Add at least one section to the program and save before assigning.' },
    why: 'La reunión sigue en borrador o no tiene secciones.',
  },
  'REU-008': {
    match: ['Transicion no permitida: {from} -> {to}.'],
    es: { cause: 'La reunión no puede pasar a ese estado desde el actual.', fix: 'Actualiza la reunión y sigue el orden: borrador, asignaciones y publicada.' },
    en: { cause: 'The meeting cannot move to that status from the current one.', fix: 'Refresh the meeting and follow the order: draft, assignments, published.' },
    why: 'Se saltó un paso de publicación, u otra persona ya cambió el estado.',
  },
  'REU-009': {
    match: ['{name} no esta disponible: salida a discursar esta semana.', '{name} no esta disponible el fin de semana de {date}: salida a discursar esta semana.'],
    es: { cause: '{name} sale a discursar esa semana.', fix: 'Elige a otra persona o cancela su salida.' },
    en: { cause: '{name} has an outgoing talk that week.', fix: 'Choose someone else or cancel their outgoing talk.' },
    why: 'Tiene una salida a discursar programada en la misma semana.',
  },
  'REU-010': {
    match: ['No se pudo confirmar la creacion de la reunion.', 'No se pudo guardar la reunion. Revisa los campos e intenta nuevamente.'],
    es: { cause: 'No se pudo confirmar que la reunión se guardó.', fix: 'Revisa los campos y la lista de reuniones antes de guardar otra vez.' },
    en: { cause: 'We could not confirm that the meeting was saved.', fix: 'Check the fields and the meeting list before saving again.' },
    why: 'El servidor no devolvió el identificador de la reunión, por un corte de red o datos incompletos.',
  },

  'REU-011': {
    match: ['La asignacion en la seccion "{section}" tiene titulo vacio.'],
    es: { cause: 'Hay una asignación sin título en la sección "{section}".', fix: 'Escribe el título o elimina la asignación y publica de nuevo.' },
    en: { cause: 'There is an untitled assignment in the section "{section}".', fix: 'Enter the title or remove the assignment and publish again.' },
    why: 'Se agregó una asignación al programa y quedó sin completar.',
  },
  'REU-012': {
    match: ['La asignacion "{title}" usa un nombre manual en una asignacion interna.', 'La asignacion interna "{title}" no permite nombres manuales.'],
    es: { cause: 'La asignación "{title}" tiene un nombre escrito a mano.', fix: 'Selecciona a la persona de la lista de usuarios.' },
    en: { cause: 'The assignment "{title}" has a name typed by hand.', fix: 'Select the person from the user list.' },
    why: 'Las asignaciones internas deben vincularse a un usuario para poder notificarle.',
  },
  'REU-013': {
    match: ['El usuario asignado en "{title}" no existe, esta inactivo o pertenece a otra congregacion.'],
    es: { cause: 'La persona asignada en "{title}" ya no está disponible.', fix: 'Asigna a otra persona activa y publica de nuevo.' },
    en: { cause: 'The person assigned to "{title}" is no longer available.', fix: 'Assign another active person and publish again.' },
    why: 'El usuario se eliminó, se desactivó o cambió de congregación después de asignarlo.',
  },
  'REU-014': {
    match: ['La asignacion "{title}" tiene un rol especial invalido.'],
    es: { cause: 'La asignación "{title}" tiene un responsable especial no válido.', fix: 'Vuelve a seleccionar al responsable.' },
    en: { cause: 'The assignment "{title}" has an invalid special assignee.', fix: 'Select the assignee again.' },
    why: 'Se guardó un tipo de responsable que el servidor no reconoce.',
  },
  'REU-015': {
    match: [
      'Sesion {n}: Falta seccion de Discurso Publico.',
      'Sesion {n}: El nombre del discurso publico es obligatorio.',
      'Sesion {n}: Debes asignar quien dara el discurso publico.',
      'Sesion {n}: El discursante debe ser un usuario activo de la congregacion.',
      'Sesion {n}: El nombre manual del discursante es obligatorio.',
      'Sesion {n}: El discursante debe ser manual o usuario del sistema.',
    ],
    es: { cause: 'Sesión {n}: el discurso público está incompleto.', fix: 'Escribe el tema y asigna a un discursante activo o escribe el nombre del visitante.' },
    en: { cause: 'Session {n}: the public talk is incomplete.', fix: 'Enter the theme and assign an active speaker or type the visitor’s name.' },
    why: 'Falta la sección, el tema o el discursante, o la persona asignada está inactiva.',
  },
  'REU-016': {
    match: [
      'Sesion {n}: Falta seccion de Estudio de La Atalaya.',
      'Sesion {n}: El tema del Estudio de La Atalaya es obligatorio.',
      'Sesion {n}: Debes asignar conductor del Estudio de La Atalaya.',
      'Sesion {n}: El conductor debe ser usuario del sistema.',
      'Sesion {n}: El conductor debe ser usuario activo de la congregacion.',
      'Sesion {n}: Debes asignar lector del Estudio de La Atalaya.',
      'Sesion {n}: El lector debe ser usuario del sistema.',
      'Sesion {n}: El lector debe ser usuario activo de la congregacion.',
    ],
    es: { cause: 'Sesión {n}: el Estudio de La Atalaya está incompleto.', fix: 'Escribe el tema y asigna un conductor y un lector activos de la lista de usuarios.' },
    en: { cause: 'Session {n}: the Watchtower Study is incomplete.', fix: 'Enter the theme and assign an active conductor and reader from the user list.' },
    why: 'Falta la sección, el tema, el conductor o el lector, o alguno está inactivo.',
  },
  'REU-017': {
    match: ['Corrige los campos marcados antes de guardar.'],
    es: { cause: 'Hay campos marcados con errores.', fix: 'Corrígelos antes de guardar.' },
    en: { cause: 'Some marked fields have errors.', fix: 'Correct them before saving.' },
    why: 'Falta un dato obligatorio en los datos básicos de la reunión.',
  },
  'REU-018': {
    match: ['{name} no puede dirigir "{title}": se requiere anciano o siervo ministerial.', 'La persona no puede dirigir "{title}": se requiere anciano o siervo ministerial.'],
    es: { cause: 'La parte "{title}" solo la dirige un anciano o siervo ministerial.', fix: 'Elige a otra persona o corrige el privilegio en su perfil.' },
    en: { cause: 'Only an elder or ministerial servant can conduct "{title}".', fix: 'Choose someone else or correct the privilege in their profile.' },
    why: 'El perfil de la persona elegida no tiene marcado ninguno de esos privilegios.',
  },

  // ─── Asignaciones ───────────────────────────────────────────────────────────
  'ASG-001': {
    match: ['Asignacion no encontrada.'],
    es: { cause: 'No se encontró la asignación.', fix: 'Actualiza la lista.' },
    en: { cause: 'The assignment was not found.', fix: 'Refresh the list.' },
    why: 'Se eliminó o sustituyó mientras la pantalla estaba abierta.',
  },
  'ASG-002': {
    match: ['La solicitud ya guardó una asignación con otros datos.'],
    es: { cause: 'El intento anterior ya guardó una asignación.', fix: 'Ábrela en la lista para aplicar tus cambios.' },
    en: { cause: 'The previous attempt already saved an assignment.', fix: 'Open it from the list to apply your changes.' },
    why: 'Se reintentó un guardado con datos distintos después de que el primero sí llegó al servidor.',
  },
  'ASG-003': {
    match: ['El titulo de la asignacion es obligatorio.', 'La persona asignada es obligatoria.', 'El grupo de limpieza es obligatorio.'],
    es: { cause: 'A la asignación le falta el título o el responsable.', fix: 'Completa el título y elige a la persona o el grupo.' },
    en: { cause: 'The assignment is missing its title or who is responsible.', fix: 'Enter the title and choose the person or group.' },
    why: 'El formulario se envió con un campo obligatorio vacío.',
  },
  'ASG-004': {
    match: ['No hay reunion vinculada a la asignacion.', 'La asignacion de limpieza requiere una reunion vinculada.'],
    es: { cause: 'La asignación no está vinculada a una reunión.', fix: 'Selecciona la reunión y guarda de nuevo.' },
    en: { cause: 'The assignment is not linked to a meeting.', fix: 'Select the meeting and save again.' },
    why: 'La reunión no se seleccionó o ya no existe.',
  },
  'ASG-005': {
    match: ['El rango de fechas de asignaciones no es válido.'],
    es: { cause: 'El rango de fechas de las asignaciones no es válido.', fix: 'Revisa la fecha inicial y la final.' },
    en: { cause: 'The assignment date range is not valid.', fix: 'Check the start and end dates.' },
    why: 'La fecha final es anterior a la inicial o falta una de ellas.',
  },

  // ─── Listas de planificación ────────────────────────────────────────────────
  'PLA-001': {
    match: ['Lista no encontrada.'],
    es: { cause: 'No se encontró la lista.', fix: 'Actualiza la pantalla y selecciónala otra vez.' },
    en: { cause: 'The schedule was not found.', fix: 'Refresh the screen and select it again.' },
    why: 'La lista se eliminó o el enlace es antiguo.',
  },
  'PLA-002': {
    match: ['Otro encargado guardó esta lista mientras la editabas. Recarga la lista para ver sus cambios antes de guardar.'],
    es: { cause: 'Otro encargado guardó esta lista mientras la editabas.', fix: 'Recárgala para ver sus cambios antes de guardar.' },
    en: { cause: 'Another person in charge saved this schedule while you were editing it.', fix: 'Reload it to see their changes before saving.' },
    why: 'Dos encargados editaron el mismo borrador. Se detiene el guardado para no perder cambios.',
  },
  'PLA-003': {
    match: ['Ya existe una lista publicada que se traslapa con ese rango.'],
    es: { cause: 'Ya hay una lista publicada en esas fechas.', fix: 'Archívala o elige otro rango.' },
    en: { cause: 'There is already a published schedule for those dates.', fix: 'Archive it or choose another range.' },
    why: 'Dos listas publicadas no pueden compartir días.',
  },
  'PLA-004': {
    match: [
      'El rango de fechas no es valido.',
      'La lista no tiene rango valido.',
      'El rango de la lista no es valido.',
      'La lista debe cubrir al menos un dia.',
      'La fecha inicial no es valida.',
      'La fecha final no es valida.',
      'La lista no puede cubrir un rango completamente anterior a hoy.',
      'La lista no puede cubrir mas de {days} dias.',
      'La lista no puede cubrir mas de dos meses calendario.',
      'La semana de salida no es valida.',
    ],
    es: { cause: 'Las fechas de la lista no son válidas.', fix: 'Usa un rango que incluya hoy o fechas futuras y que no toque más de dos meses.' },
    en: { cause: 'The schedule dates are not valid.', fix: 'Use a range that includes today or later and spans no more than two months.' },
    why: 'El rango está vacío, invertido, ya pasó o es demasiado largo.',
  },
  'PLA-005': {
    match: ['La lista no es un borrador.', 'Solo se pueden guardar borradores.'],
    es: { cause: 'Esta lista ya no es un borrador.', fix: 'Recárgala. Si ya está publicada, usa Sustituir para cambiar a una persona.' },
    en: { cause: 'This schedule is no longer a draft.', fix: 'Reload it. If it is already published, use Substitute to change a person.' },
    why: 'La lista se publicó o archivó desde otro dispositivo.',
  },
  'PLA-006': {
    match: ['La lista ya no esta publicada.', 'Solo se pueden sustituir asignaciones de listas publicadas.', 'Solo se pueden sustituir asignaciones activas.', 'La lista publicada no es valida para esta asignacion.'],
    es: { cause: 'La asignación o su lista ya no están activas.', fix: 'Actualiza la lista antes de sustituir a la persona.' },
    en: { cause: 'The assignment or its schedule is no longer active.', fix: 'Refresh the schedule before substituting the person.' },
    why: 'La lista se archivó o la asignación ya se había sustituido.',
  },
  'PLA-007': {
    match: [
      'El usuario sustituto no existe.',
      'El usuario sustituto no pertenece a esta congregacion.',
      'El usuario sustituto esta inactivo.',
      'El usuario sustituto no está autorizado para este puesto.',
      'El usuario sustituto ya no es elegible.',
      'El usuario no es elegible para esta asignacion.',
      'El usuario ya no es elegible para esta asignacion.',
      'Una persona asignada ya no es elegible.',
    ],
    es: { cause: 'La persona elegida no puede recibir esta asignación.', fix: 'Elige a otra persona, o revisa que esté activa y autorizada para ese puesto en su perfil.' },
    en: { cause: 'The chosen person cannot take this assignment.', fix: 'Choose someone else, or check that they are active and authorized for that role in their profile.' },
    why: 'La persona está inactiva, es de otra congregación o su perfil de participación no autoriza ese puesto.',
  },
  'PLA-008': {
    match: ['{name} no tiene autorización para {role} ({date}).', '{name} no es anciano ni siervo ministerial: no puede cumplir {role} ({date}).'],
    es: { cause: '{name} no está autorizado para {role} ({date}).', fix: 'Elige a otra persona o revisa su perfil de participación.' },
    en: { cause: '{name} is not authorized for {role} ({date}).', fix: 'Choose someone else or check their participation profile.' },
    why: 'El puesto exige un privilegio o una autorización que la persona no tiene.',
  },
  'PLA-009': {
    match: ['{name} no puede tener asignaciones el fin de semana: sale a discursar esa semana ({date}).'],
    es: { cause: '{name} sale a discursar esa semana ({date}).', fix: 'Elige a otra persona para el fin de semana.' },
    en: { cause: '{name} has an outgoing talk that week ({date}).', fix: 'Choose someone else for the weekend.' },
    why: 'Tiene una salida a discursar programada en la misma semana.',
  },
  'PLA-010': {
    match: [
      'La persona tiene una parte incompatible en esta reunión.',
      'La persona dirige esta reunion y no puede recibir otra asignacion operativa.',
      'La persona ya tiene una asignacion incompatible en esta reunion.',
    ],
    es: { cause: 'La persona ya tiene otra asignación incompatible en esa reunión.', fix: 'Elige a otra persona o cambia su otra asignación.' },
    en: { cause: 'The person already has an incompatible assignment in that meeting.', fix: 'Choose someone else or change their other assignment.' },
    why: 'No podría atender ambas asignaciones a la vez, por ejemplo dirigir la reunión y llevar un micrófono.',
  },
  'PLA-011': {
    match: ['La asignación supera la frecuencia autorizada ({date}).'],
    es: { cause: 'La asignación supera la frecuencia autorizada para esa persona ({date}).', fix: 'Elige a otra persona o ajusta la frecuencia en su perfil.' },
    en: { cause: 'The assignment exceeds how often that person can be assigned ({date}).', fix: 'Choose someone else or adjust the frequency in their profile.' },
    why: 'El perfil de participación limita cada cuánto puede participar.',
  },
  'PLA-012': {
    match: ['La asignacion ya existe; actualiza la lista antes de sustituirla.', 'La asignacion no tiene datos validos.', 'La fecha no pertenece al rango de la lista.', 'La reunion no coincide con la asignacion.', 'La reunion ya no coincide con la asignacion.'],
    es: { cause: 'La asignación en pantalla está desactualizada.', fix: 'Actualiza la lista y repite el cambio.' },
    en: { cause: 'The assignment on screen is out of date.', fix: 'Refresh the schedule and repeat the change.' },
    why: 'La reunión o la lista cambió de fecha, o alguien ya hizo la sustitución.',
  },
  'PLA-013': {
    match: ['Ningun elemento de la lista es valido.', 'items debe ser una lista.', 'items[{index}] tiene datos invalidos.', 'Los datos de la nueva asignacion no son validos.', 'El titulo no puede superar 120 caracteres.', 'Fecha de schedule invalida.'],
    es: { cause: 'La lista tiene datos vacíos o no válidos.', fix: 'Agrega al menos una asignación completa y usa un título de hasta 120 caracteres.' },
    en: { cause: 'The schedule has empty or invalid data.', fix: 'Add at least one complete assignment and use a title of up to 120 characters.' },
    why: 'Se envió una lista sin asignaciones, con una incompleta o con un título demasiado largo.',
  },
  'PLA-014': {
    match: ['Faltan datos para archivar la lista.', 'Faltan datos para sustituir la asignacion.'],
    es: { cause: 'Faltan datos para archivar la lista o sustituir la asignación.', fix: 'Vuelve a abrir la lista y repite la acción.' },
    en: { cause: 'Some data is missing to archive the schedule or substitute the assignment.', fix: 'Reopen the schedule and repeat the action.' },
    why: 'La pantalla perdió la selección antes de enviar la acción.',
  },
  'PLA-015': {
    match: ['El usuario {user} esta duplicado en la reunion {date}:{type}: {roles}.'],
    es: { cause: 'Una persona está asignada más de una vez en la reunión del {date}: {roles}.', fix: 'Deja a esa persona en un solo puesto y elige a otra para los demás.' },
    en: { cause: 'One person is assigned more than once in the meeting on {date}: {roles}.', fix: 'Keep that person in one role and choose someone else for the others.' },
    why: 'La misma persona se seleccionó en dos o más puestos de la misma reunión.',
  },
  'PLA-016': {
    match: ['{name} no está disponible en esa fecha ({date}).'],
    es: { cause: '{name} no está disponible el {date}.', fix: 'Elige a otra persona o corrige su ausencia en Fechas no disponibles.' },
    en: { cause: '{name} is not available on {date}.', fix: 'Choose someone else or correct the absence in Unavailable dates.' },
    why: 'La persona o un encargado registró un viaje o ausencia que incluye ese día.',
  },
  'PLA-017': {
    match: ['Las fechas de la ausencia no son válidas.', 'La ausencia debe terminar entre hoy y dentro de dos años.'],
    es: { cause: 'Las fechas de la ausencia no son válidas.', fix: 'Elige una fecha final igual o posterior a la inicial, que no haya pasado y dentro de los próximos dos años.' },
    en: { cause: 'The absence dates are not valid.', fix: 'Choose an end date on or after the start date, not in the past and within the next two years.' },
    why: 'El rango está invertido, ya terminó o queda demasiado lejos.',
  },
  'PLA-018': {
    match: ['La persona ya tiene el máximo de ausencias registradas.'],
    es: { cause: 'Esa persona ya tiene 20 ausencias registradas.', fix: 'Elimina una que ya no haga falta o une fechas cercanas.' },
    en: { cause: 'That person already has 20 absences registered.', fix: 'Delete one that is no longer needed or combine nearby dates.' },
    why: 'Se limita a 20 ausencias vigentes por persona.',
  },
  'PLA-019': {
    match: ['No tienes permisos para marcar ausencias de otras personas.', 'La persona no pertenece a tu congregación.'],
    es: { cause: 'No puedes cambiar las ausencias de esa persona.', fix: 'Pide a un administrador o a un encargado de asignaciones que lo haga.' },
    en: { cause: 'You cannot change that person’s absences.', fix: 'Ask an administrator or someone in charge of assignments to do it.' },
    why: 'Solo administradores y encargados de reuniones, asignaciones o acomodadores pueden marcar ausencias ajenas, y solo en su congregación.',
  },

  'PLA-020': {
    match: ['Hay asignaciones fuera del periodo de la lista. Vuelve a cargar las reuniones.'],
    es: { cause: 'Hay asignaciones fuera de las fechas de la lista.', fix: 'Vuelve a cargar las reuniones del periodo y guarda otra vez.' },
    en: { cause: 'Some assignments fall outside the schedule dates.', fix: 'Reload the meetings for the period and save again.' },
    why: 'Se cambiaron las fechas de la lista sin volver a cargar sus reuniones.',
  },
  'PLA-021': {
    match: ['Los puestos de una lista publicada solo se cambian con Sustituir, desde la lista.'],
    es: { cause: 'Ese puesto pertenece a una lista publicada.', fix: 'Abre la lista en el planificador y usa Sustituir.' },
    en: { cause: 'That role belongs to a published schedule.', fix: 'Open the schedule in the planner and use Substitute.' },
    why: 'El editor de la reunión no puede quitar a quien está confirmado en la lista publicada.',
  },
  'PLA-022': {
    match: [
      'La persona ya alcanzó su máximo de salidas a discursar del mes ({month}).',
      '{name} ya alcanzó su máximo de partes de la reunión del mes ({month}).',
    ],
    es: { cause: 'La persona ya alcanzó su máximo del mes ({month}).', fix: 'Elige a otra persona o sube su máximo mensual en su perfil.' },
    en: { cause: 'The person already reached their monthly limit ({month}).', fix: 'Choose someone else or raise the monthly limit in their profile.' },
    why: 'El perfil fija un máximo mensual para las salidas a discursar y otro para las partes de la reunión.',
  },

  // ─── Salidas a discursar ────────────────────────────────────────────────────
  'DIS-001': {
    match: ['Salida a discursar no encontrada.'],
    es: { cause: 'No se encontró la salida a discursar.', fix: 'Actualiza la lista.' },
    en: { cause: 'The outgoing talk was not found.', fix: 'Refresh the list.' },
    why: 'La salida se eliminó desde otro dispositivo.',
  },
  'DIS-002': {
    match: ['Faltan datos obligatorios para registrar la salida.'],
    es: { cause: 'Faltan datos para registrar la salida.', fix: 'Completa discursante, congregación de destino, fecha y hora.' },
    en: { cause: 'Some details are missing to register the outgoing talk.', fix: 'Enter the speaker, destination congregation, date and time.' },
    why: 'El formulario se envió con un campo obligatorio vacío.',
  },
  'DIS-003': {
    match: ['La fecha del discurso debe ser sabado o domingo.', 'Fecha de discurso invalida.', 'La fecha de discurso no es valida.', 'Rango de semana invalido.'],
    es: { cause: 'La fecha del discurso no es válida.', fix: 'Elige un sábado o un domingo.' },
    en: { cause: 'The talk date is not valid.', fix: 'Choose a Saturday or a Sunday.' },
    why: 'La fecha cae entre semana o está mal escrita.',
  },
  'DIS-004': {
    match: [
      'El discursante debe pertenecer a la congregacion actual.',
      'El discursante debe estar activo.',
      'El perfil no autoriza salidas a discursar.',
      'Solo ancianos y siervos ministeriales pueden salir a discursar.',
    ],
    es: { cause: 'La persona elegida no puede salir a discursar.', fix: 'Elige a un anciano o siervo ministerial activo cuyo perfil autorice salidas.' },
    en: { cause: 'The chosen person cannot give outgoing talks.', fix: 'Choose an active elder or ministerial servant whose profile allows outgoing talks.' },
    why: 'La persona está inactiva, no tiene el privilegio necesario o su perfil no autoriza salidas.',
  },
  'DIS-005': {
    match: ['Este hermano ya tiene una salida activa en esa misma semana.'],
    es: { cause: 'Este hermano ya tiene una salida esa semana.', fix: 'Cancela la otra salida o elige otra semana.' },
    en: { cause: 'This brother already has an outgoing talk that week.', fix: 'Cancel the other talk or choose another week.' },
    why: 'Solo se permite una salida activa por persona y semana.',
  },
  'DIS-006': {
    match: ['No se puede asignar. Este hermano ya tiene una asignacion en la reunion de fin de semana de esa semana.'],
    es: { cause: 'Este hermano ya tiene una asignación en la reunión de ese fin de semana.', fix: 'Quita primero esa asignación o elige a otra persona.' },
    en: { cause: 'This brother already has an assignment in that weekend’s meeting.', fix: 'Remove that assignment first or choose someone else.' },
    why: 'No puede estar en otra congregación y cumplir una asignación local el mismo fin de semana.',
  },
  'DIS-007': {
    match: ['El numero o el titulo ya esta en la lista: {topic}'],
    es: { cause: 'Ese número o título ya está en la lista: {topic}', fix: 'Edita el tema que ya existe o cambia el número. No se guardó ningún cambio.' },
    en: { cause: 'That number or title is already on the list: {topic}', fix: 'Edit the existing topic or change the number. No changes were saved.' },
    why: 'Cada tema de discurso tiene un número y un título únicos en la congregación.',
  },
  'DIS-008': {
    match: ['El titulo del tema debe tener entre 1 y {limit} caracteres.'],
    es: { cause: 'El título del tema debe tener entre 1 y {limit} caracteres.', fix: 'Corrige el título y guarda de nuevo.' },
    en: { cause: 'The topic title must have between 1 and {limit} characters.', fix: 'Correct the title and save again.' },
    why: 'El título está vacío o es demasiado largo.',
  },
  'DIS-009': {
    match: ['El numero del tema no es valido.'],
    es: { cause: 'El número del tema no es válido.', fix: 'Usa un número entero del 1 al 999 o déjalo vacío.' },
    en: { cause: 'The topic number is not valid.', fix: 'Use a whole number from 1 to 999 or leave it empty.' },
    why: 'El número tiene letras, decimales o está fuera del rango permitido.',
  },
  'DIS-010': {
    match: ['Tema de discurso no encontrado.'],
    es: { cause: 'Ese tema ya no está en la lista.', fix: 'Vuelve a abrir la pantalla para ver la lista actual.' },
    en: { cause: 'That topic is no longer on the list.', fix: 'Reopen the screen to see the current list.' },
    why: 'Otra persona eliminó el tema desde otro dispositivo.',
  },
  'DIS-011': {
    match: ['La lista no puede tener mas de {limit} temas.'],
    es: { cause: 'La lista no puede tener más de {limit} temas.', fix: 'Elimina los que ya no se usan y guarda de nuevo.' },
    en: { cause: 'The list cannot have more than {limit} topics.', fix: 'Delete the ones no longer in use and save again.' },
    why: 'La lista de temas de la congregación llegó a su máximo.',
  },

  // ─── Limpieza ───────────────────────────────────────────────────────────────
  'LIM-001': {
    match: ['El grupo no existe.', 'El grupo no fue encontrado.'],
    codes: ['GROUP_NOT_FOUND'],
    es: { cause: 'No se encontró el grupo.', fix: 'Actualiza la lista de grupos.' },
    en: { cause: 'The group was not found.', fix: 'Refresh the group list.' },
    why: 'El grupo se eliminó o el enlace es antiguo.',
  },
  'LIM-002': {
    match: ['El nombre del grupo es requerido.'],
    es: { cause: 'El grupo necesita un nombre.', fix: 'Escríbelo y guarda de nuevo.' },
    en: { cause: 'The group needs a name.', fix: 'Enter it and save again.' },
    why: 'El campo del nombre se envió vacío.',
  },
  'LIM-003': {
    match: ['El nombre no puede exceder {limit} caracteres.', 'La descripcion no puede exceder {limit} caracteres.'],
    es: { cause: 'El nombre o la descripción supera {limit} caracteres.', fix: 'Acorta el texto y guarda de nuevo.' },
    en: { cause: 'The name or description is longer than {limit} characters.', fix: 'Shorten the text and save again.' },
    why: 'El texto supera el límite del campo.',
  },
  'LIM-004': {
    match: ['Un grupo no puede exceder {limit} integrantes.'],
    es: { cause: 'Un grupo no puede tener más de {limit} integrantes.', fix: 'Quita integrantes o crea otro grupo.' },
    en: { cause: 'A group cannot have more than {limit} members.', fix: 'Remove members or create another group.' },
    why: 'Se alcanzó el máximo de integrantes por grupo.',
  },
  'LIM-005': {
    match: ['El usuario "{name}" ya pertenece a "{group}".'],
    es: { cause: '{name} ya pertenece al grupo {group}.', fix: 'Quítalo de ese grupo antes de agregarlo a otro.' },
    en: { cause: '{name} already belongs to the group {group}.', fix: 'Remove them from that group before adding them to another.' },
    why: 'Cada persona puede estar en un solo grupo de limpieza.',
  },
  'LIM-006': {
    match: ['El usuario "{name}" no pertenece a la congregacion.', 'El usuario "{name}" no pertenece a la congregacion del grupo.'],
    es: { cause: '{name} no pertenece a la congregación del grupo.', fix: 'Actualiza la lista y elige a otra persona.' },
    en: { cause: '{name} does not belong to the group’s congregation.', fix: 'Refresh the list and choose someone else.' },
    why: 'La persona cambió de congregación o la lista estaba desactualizada.',
  },
  'LIM-007': {
    match: ['El usuario no pertenece a este grupo.', 'El usuario pertenece a otro grupo.', 'El grupo contiene un usuario de otra congregacion.'],
    codes: ['USER_NOT_IN_GROUP'],
    es: { cause: 'Los integrantes del grupo cambiaron.', fix: 'Actualiza el grupo y repite la acción.' },
    en: { cause: 'The group’s members have changed.', fix: 'Refresh the group and repeat the action.' },
    why: 'Otra persona movió o quitó a un integrante mientras el grupo estaba abierto.',
  },
  'LIM-008': {
    match: ['La descripcion debe ser texto.', 'El tipo de grupo no es valido.', 'isActive debe ser booleano.', 'No hay cambios para guardar.'],
    es: { cause: 'No hay cambios válidos para guardar en el grupo.', fix: 'Modifica el nombre, la descripción o el tipo y guarda de nuevo.' },
    en: { cause: 'There are no valid changes to save in the group.', fix: 'Change the name, description or type and save again.' },
    why: 'Se guardó sin modificar nada, o un campo tenía un valor no permitido.',
  },
  'LIM-009': {
    match: ['No se pudo crear el grupo de limpieza.', 'No se pudo completar la operacion de limpieza.', 'Error al cargar el grupo.'],
    codes: ['TRANSACTION_FAILED'],
    es: { cause: 'No se pudo completar la operación de limpieza.', fix: 'Revisa tu conexión, actualiza los grupos e inténtalo de nuevo.' },
    en: { cause: 'The cleaning operation could not be completed.', fix: 'Check your connection, refresh the groups and try again.' },
    why: 'El servidor no confirmó el guardado o la red se interrumpió.',
  },

  // ─── Eventos y grupos de servicio ───────────────────────────────────────────
  'EVE-001': {
    match: ['Evento no encontrado.'],
    es: { cause: 'No se encontró el evento.', fix: 'Actualiza la lista de eventos.' },
    en: { cause: 'The event was not found.', fix: 'Refresh the event list.' },
    why: 'El evento se eliminó o el enlace es antiguo.',
  },
  'EVE-002': {
    match: ['Otra persona actualizó el evento. Vuelve a abrirlo antes de guardar.'],
    es: { cause: 'Otra persona actualizó el evento mientras lo editabas.', fix: 'Vuelve a abrirlo antes de guardar.' },
    en: { cause: 'Someone else updated the event while you were editing it.', fix: 'Reopen it before saving.' },
    why: 'Dos personas editaron el mismo evento. Se detiene el guardado para no perder cambios.',
  },
  'EVE-003': {
    match: ['La fecha inicial no puede estar en el pasado.', 'La fecha final no puede estar en el pasado.', 'La fecha final no puede ser menor que la fecha inicial.', 'La fecha inicial es requerida en formato YYYY-MM-DD.', 'La fecha final es requerida en formato YYYY-MM-DD.', '{field} debe usar formato YYYY-MM-DD.', 'Fecha invalida.'],
    es: { cause: 'Las fechas no son válidas.', fix: 'Elige una fecha inicial de hoy en adelante y una final igual o posterior.' },
    en: { cause: 'The dates are not valid.', fix: 'Choose a start date from today onward and an end date on or after it.' },
    why: 'Falta una fecha, la inicial ya pasó o la final es anterior a la inicial.',
  },
  'EVE-004': {
    match: ['El titulo del evento es requerido.', 'El nombre del superintendente es requerido.', 'Tipo de evento invalido.', 'Datos de evento invalidos.', 'Uno de los campos tiene formato invalido.', 'El texto del evento no puede superar 200 caracteres por campo.', 'El texto del anuncio es requerido.', 'El texto del anuncio no puede superar 1000 caracteres.'],
    es: { cause: 'Los datos del evento están incompletos o no son válidos.', fix: 'Revisa tipo, título o superintendente, y usa hasta 200 caracteres por campo (1000 en el texto de un anuncio).' },
    en: { cause: 'The event details are incomplete or not valid.', fix: 'Check the type, title or overseer, and use up to 200 characters per field (1000 in an announcement’s text).' },
    why: 'Falta el título, el nombre del superintendente en una visita o el texto de un anuncio, o un texto es demasiado largo.',
  },
  'EVE-005': {
    match: ['Selecciona categorías válidas.', 'Selecciona un alcance válido para el evento.', 'Selecciona un grupo.', 'Selecciona un grupo activo de la categoría indicada.'],
    es: { cause: 'La categoría o el grupo del evento no es válido.', fix: 'Selecciona una categoría y, si aplica, un grupo activo de esa categoría.' },
    en: { cause: 'The event category or group is not valid.', fix: 'Select a category and, if needed, an active group in it.' },
    why: 'No se eligió categoría o grupo, o el grupo se desactivó.',
  },
  'EVE-006': {
    match: ['Aplica los cambios de horario antes de publicar.'],
    es: { cause: 'Hay cambios de horario sin aplicar.', fix: 'Aplícalos antes de publicar.' },
    en: { cause: 'There are schedule changes that have not been applied.', fix: 'Apply them before publishing.' },
    why: 'Se cambió la hora de los turnos sin pulsar Aplicar.',
  },
  'EVE-007': {
    match: ['Revisa el nombre, horario, duración y cantidad de personas de cada lista.', 'La fecha de cada lista debe estar dentro del evento.', 'Los datos de planificación no son válidos.'],
    es: { cause: 'Una lista de turnos del evento no es válida.', fix: 'Revisa nombre, horario, duración y cantidad de personas, y que su fecha esté dentro del evento.' },
    en: { cause: 'One of the event’s shift lists is not valid.', fix: 'Check its name, hours, length and number of people, and that its date falls within the event.' },
    why: 'Hay un campo vacío, un horario invertido o una fecha fuera del evento.',
  },
  'EVE-008': {
    match: ['Completa todos los turnos con personas distintas en cada turno.'],
    es: { cause: 'Hay turnos incompletos o con una persona repetida.', fix: 'Completa todos los turnos con personas distintas.' },
    en: { cause: 'Some shifts are incomplete or repeat a person.', fix: 'Fill every shift with different people.' },
    why: 'Falta alguien en un turno o la misma persona aparece dos veces.',
  },
  'EVE-009': {
    match: ['Una persona tiene dos turnos que se traslapan.'],
    es: { cause: 'Una persona tiene dos turnos a la misma hora.', fix: 'Cambia a la persona en uno de los turnos.' },
    en: { cause: 'One person has two overlapping shifts.', fix: 'Change the person in one of the shifts.' },
    why: 'La misma persona está en dos listas del evento con horarios cruzados.',
  },
  'EVE-010': {
    match: ['Una persona ya tiene otro turno el {date}, de {start} a {end}.'],
    es: { cause: 'Una persona ya tiene otro turno el {date}, de {start} a {end}.', fix: 'Elige a otra persona o cambia el horario.' },
    en: { cause: 'One person already has another shift on {date}, from {start} to {end}.', fix: 'Choose someone else or change the hours.' },
    why: 'El otro turno está en un evento distinto de la misma congregación.',
  },
  'EVE-011': {
    match: ['El evento tiene demasiadas personas asignadas.', 'Se alcanzó el límite de turnos para ese día.'],
    es: { cause: 'El evento o el día alcanzó el límite de personas o turnos.', fix: 'Reduce turnos o divide el evento.' },
    en: { cause: 'The event or the day reached its limit of people or shifts.', fix: 'Reduce the shifts or split the event.' },
    why: 'Existe un máximo de personas por evento y de turnos por día.',
  },
  'EVE-012': {
    match: ['El grupo necesita dos responsables distintos.', 'El grupo debe tener integrantes.', 'Indica un nombre y dos responsables distintos.', 'El grupo tiene demasiados integrantes.', 'Selecciona únicamente personas activas de tu congregación.'],
    es: { cause: 'El grupo de servicio está incompleto o no es válido.', fix: 'Indica un nombre, dos responsables distintos e integrantes activos de tu congregación.' },
    en: { cause: 'The service group is incomplete or not valid.', fix: 'Enter a name, two different people in charge and active members of your congregation.' },
    why: 'Falta un responsable, no hay integrantes, son demasiados o alguno está inactivo.',
  },
  'EVE-013': {
    match: ['El grupo cambió. Vuelve a cargarlo antes de guardar.'],
    es: { cause: 'Otra persona cambió el grupo mientras lo editabas.', fix: 'Vuelve a cargarlo antes de guardar.' },
    en: { cause: 'Someone else changed the group while you were editing it.', fix: 'Reload it before saving.' },
    why: 'Dos personas editaron el mismo grupo.',
  },
  'EVE-014': {
    match: ['Ya existe un grupo de servicio con ese nombre.'],
    es: { cause: 'Ya existe un grupo de servicio con ese nombre.', fix: 'Usa otro nombre.' },
    en: { cause: 'There is already a service group with that name.', fix: 'Use another name.' },
    why: 'Los nombres de grupo no se pueden repetir en la congregación.',
  },

  // ─── Territorios ────────────────────────────────────────────────────────────
  'TER-001': {
    match: ['El numero de territorio debe ser un entero positivo.', 'La descripcion del territorio es obligatoria.', 'La descripcion no puede superar {limit} caracteres.'],
    es: { cause: 'Los datos del territorio no son válidos.', fix: 'Escribe un número entero mayor que 0 y una descripción breve.' },
    en: { cause: 'The territory details are not valid.', fix: 'Enter a whole number greater than 0 and a short description.' },
    why: 'Falta el número o la descripción, o el texto es demasiado largo.',
  },
  'TER-002': {
    match: ['Ya existe un territorio con ese numero.'],
    es: { cause: 'Ya existe un territorio con ese número.', fix: 'Usa otro número o edita el existente.' },
    en: { cause: 'There is already a territory with that number.', fix: 'Use another number or edit the existing one.' },
    why: 'El número identifica al territorio y no puede repetirse, aunque el otro esté inactivo.',
  },
  'TER-003': {
    match: ['No se puede cambiar el numero identificador del territorio.'],
    es: { cause: 'El número de un territorio no se puede cambiar.', fix: 'Crea otro territorio con el número correcto y desactiva este.' },
    en: { cause: 'A territory’s number cannot be changed.', fix: 'Create another territory with the right number and deactivate this one.' },
    why: 'El historial de asignaciones depende del número.',
  },
  'TER-004': {
    match: [
      'El numero del grupo debe ser positivo.',
      'El capitan del grupo es obligatorio.',
      'El capitan debe pertenecer al grupo.',
      'El auxiliar debe pertenecer al grupo.',
      'Todos los integrantes deben ser usuarios activos de la congregacion.',
    ],
    es: { cause: 'El grupo de predicación está incompleto o no es válido.', fix: 'Indica un número y un capitán, e incluye a capitán y auxiliar entre los integrantes activos.' },
    en: { cause: 'The preaching group is incomplete or not valid.', fix: 'Enter a number and a captain, and include the captain and assistant among the active members.' },
    why: 'Falta el capitán, no está entre los integrantes o hay alguien inactivo.',
  },
  'TER-005': {
    match: ['Un usuario no puede pertenecer a mas de un grupo activo.'],
    es: { cause: 'Una persona ya pertenece a otro grupo de predicación activo.', fix: 'Quítala del otro grupo antes de agregarla.' },
    en: { cause: 'One person already belongs to another active preaching group.', fix: 'Remove them from the other group before adding them.' },
    why: 'Cada persona puede estar en un solo grupo activo.',
  },
  'TER-006': {
    match: ['Selecciona un grupo activo para la asignacion.', 'No repitas territorios dentro de una asignacion.', 'Solo puedes asignar territorios activos.', 'Un territorio no puede repetirse dentro del mismo mes.'],
    es: { cause: 'La asignación de territorios no es válida.', fix: 'Usa un grupo activo y territorios activos, sin repetirlos en el mismo mes.' },
    en: { cause: 'The territory assignment is not valid.', fix: 'Use an active group and active territories, without repeating them in the same month.' },
    why: 'El territorio o el grupo está inactivo, o el territorio ya se asignó ese mes.',
  },
  'TER-007': {
    match: ['Selecciona un mes valido.'],
    es: { cause: 'El mes seleccionado no es válido.', fix: 'Selecciona el mes otra vez.' },
    en: { cause: 'The selected month is not valid.', fix: 'Select the month again.' },
    why: 'El mes no llegó en formato AAAA-MM.',
  },

  // ─── Informes de predicación ────────────────────────────────────────────────
  'INF-001': {
    match: ['{field} debe ser un numero entero mayor o igual a 0.', 'Total de horas debe ser un numero mayor o igual a 0.'],
    es: { cause: 'Una cantidad del informe no es válida.', fix: 'Usa números de 0 en adelante, sin letras.' },
    en: { cause: 'One of the report’s figures is not valid.', fix: 'Use numbers from 0 up, without letters.' },
    why: 'Se escribió un número negativo, con decimales o con texto.',
  },
  'INF-002': {
    match: ['Mes invalido. Usa el formato YYYY-MM.', 'Mes de informe invalido: {month}.'],
    es: { cause: 'El mes del informe no es válido.', fix: 'Selecciona el mes otra vez.' },
    en: { cause: 'The report month is not valid.', fix: 'Select the month again.' },
    why: 'El mes no llegó en formato AAAA-MM.',
  },
  'INF-003': {
    match: ['No se pudo enviar el informe mensual. Intenta nuevamente.'],
    es: { cause: 'No se pudo enviar el informe mensual.', fix: 'Revisa tu conexión e inténtalo de nuevo. Tus horas siguen guardadas en este dispositivo.' },
    en: { cause: 'The monthly report could not be sent.', fix: 'Check your connection and try again. Your hours are still saved on this device.' },
    why: 'Se perdió la conexión o el servidor rechazó el envío.',
  },
  'INF-004': {
    match: ['No se pudo cargar el contador de horas.'],
    es: { cause: 'No se pudo cargar el contador de horas.', fix: 'Cierra y vuelve a abrir la app.' },
    en: { cause: 'The hour counter could not be loaded.', fix: 'Close and reopen the app.' },
    why: 'Falló la lectura del almacenamiento del dispositivo, por falta de espacio o datos dañados.',
  },
  'INF-005': {
    match: ['Ingresa al menos 1 minuto'],
    es: { cause: 'No escribiste tiempo.', fix: 'Ingresa al menos 1 minuto.' },
    en: { cause: 'No time was entered.', fix: 'Enter at least 1 minute.' },
    why: 'Las horas y los minutos quedaron en cero.',
  },
  'INF-006': {
    match: ['La suma supera el máximo de 24 horas por día'],
    es: { cause: 'La suma supera 24 horas en el día.', fix: 'Reduce el tiempo o reemplaza el que ya estaba registrado.' },
    en: { cause: 'The total is more than 24 hours in a day.', fix: 'Reduce the time or replace what was already recorded.' },
    why: 'Se agregó tiempo a un día que ya tenía horas registradas.',
  },

  'INF-007': {
    es: { cause: 'El tiempo escrito no es válido.', fix: 'Usa hasta 24 horas y minutos entre 0 y 59, sin negativos.' },
    en: { cause: 'The time entered is not valid.', fix: 'Use up to 24 hours and minutes from 0 to 59, with no negatives.' },
    why: 'Se escribió texto, un número negativo, 60 minutos o más, o más de 24 horas.',
  },

  'INF-008': {
    match: ['No tienes permisos para recordar los informes.'],
    es: { cause: 'No puedes enviar recordatorios de informes.', fix: 'Pide al encargado de predicación que lo haga.' },
    en: { cause: 'You cannot send report reminders.', fix: 'Ask the person in charge of field service to do it.' },
    why: 'Solo el anciano encargado de predicación o territorios puede ver quién falta y recordárselo.',
  },
  'INF-009': {
    match: ['Solo se recuerda el informe del mes actual o del anterior.'],
    es: { cause: 'Ese mes ya no se puede recordar.', fix: 'Elige el mes actual o el anterior.' },
    en: { cause: 'Reminders are no longer available for that month.', fix: 'Choose the current or the previous month.' },
    why: 'La app solo permite enviar el informe del mes en curso y del anterior.',
  },

  // ─── Organigrama ────────────────────────────────────────────────────────────
  'ORG-001': {
    match: ['No se pudo leer el organigrama. Verifica que tu usuario este activo y pertenezca a esta congregacion.', 'No se pudo cargar el organigrama.'],
    es: { cause: 'No se pudo cargar el organigrama.', fix: 'Revisa tu conexión y reintenta. Si continúa, pide que revisen tu usuario.' },
    en: { cause: 'The organization chart could not be loaded.', fix: 'Check your connection and retry. If it continues, ask for your user to be checked.' },
    why: 'No hay conexión, o la cuenta está inactiva o pertenece a otra congregación.',
  },
  'ORG-002': {
    match: ['No se pudieron crear los departamentos base.'],
    es: { cause: 'No se pudieron crear los departamentos base.', fix: 'Revisa tu conexión e inténtalo de nuevo.' },
    en: { cause: 'The default departments could not be created.', fix: 'Check your connection and try again.' },
    why: 'La red se interrumpió mientras se guardaban los departamentos.',
  },

  // ─── Pagos ──────────────────────────────────────────────────────────────────
  'PAG-001': {
    match: ['La facturacion de la congregacion requiere atencion antes de realizar cambios administrativos.'],
    es: { cause: 'El pago de la congregación está pendiente y los cambios administrativos están en pausa.', fix: 'Pide a la persona encargada de pagos que lo regularice.' },
    en: { cause: 'The congregation’s payment is pending and administrative changes are paused.', fix: 'Ask the person in charge of billing to settle it.' },
    why: 'Terminó el periodo de gracia sin un pago confirmado.',
  },
  'PAG-002': {
    match: ['Solicitud de pago invalida.', 'Se requiere congregacion y plan valido.', 'Solicitud de portal invalida.'],
    es: { cause: 'La solicitud de pago no es válida.', fix: 'Vuelve a abrir Pagos y selecciona el plan otra vez.' },
    en: { cause: 'The payment request is not valid.', fix: 'Reopen Billing and select the plan again.' },
    why: 'No llegó un plan reconocido (omp_80, omp_150 u omp_250) o faltó la congregación.',
  },
  'PAG-003': {
    match: ['Esta congregacion esta exenta de cobro.'],
    es: { cause: 'Esta congregación está exenta de cobro.', fix: 'No necesitas realizar ningún pago.' },
    en: { cause: 'This congregation is exempt from billing.', fix: 'You do not need to make a payment.' },
    why: 'El administrador raíz activó la exención.',
  },
  'PAG-004': {
    match: ['Esta congregacion aun no tiene cliente Stripe.'],
    es: { cause: 'La congregación todavía no tiene un pago registrado.', fix: 'Contrata primero un plan; después podrás administrar el método de pago.' },
    en: { cause: 'The congregation has no payment on record yet.', fix: 'Choose a plan first; then you can manage the payment method.' },
    why: 'Se abrió el portal de Stripe antes de la primera suscripción.',
  },
  'PAG-005': {
    match: ['Stripe no devolvio URL de Checkout.', 'Stripe no devolvio URL de pago.', 'Stripe no devolvio URL de portal.'],
    es: { cause: 'No se pudo abrir la página de pago.', fix: 'Espera un momento e inténtalo de nuevo. No se realizó ningún cobro.' },
    en: { cause: 'The payment page could not be opened.', fix: 'Wait a moment and try again. You have not been charged.' },
    why: 'Stripe respondió sin enlace, normalmente por una interrupción temporal de su servicio.',
  },
  'PAG-006': {
    match: ['Falta configurar {secret}.'],
    es: { cause: 'Los pagos no están configurados en el servidor.', fix: 'Comparte este código con el equipo técnico de OMP.' },
    en: { cause: 'Payments are not configured on the server.', fix: 'Share this code with the OMP technical team.' },
    why: 'Falta un secreto de Stripe en Cloud Functions. Se resuelve con `firebase functions:secrets:set` y un despliegue.',
  },
  'PAG-007': {
    match: ['Congregacion no encontrada.'],
    es: { cause: 'No se encontró la congregación.', fix: 'Cierra sesión, vuelve a entrar y reintenta.' },
    en: { cause: 'The congregation was not found.', fix: 'Sign out, sign in again and retry.' },
    why: 'El documento de la congregación no existe o el perfil apunta a un identificador incorrecto.',
  },
  'PAG-008': {
    match: ['El campo "exempt" debe ser true o false.'],
    es: { cause: 'El valor de la exención no es válido.', fix: 'Actualiza la app y vuelve a cambiar la exención.' },
    en: { cause: 'The exemption value is not valid.', fix: 'Update the app and change the exemption again.' },
    why: 'La app envió un valor distinto de sí o no.',
  },
  'PAG-009': {
    match: ['La congregacion ya tiene una suscripcion vigente.'],
    es: { cause: 'La congregación ya tiene un plan contratado.', fix: 'En Pagos usa «Abrir portal de Stripe» para cambiar de plan, pagar un adeudo o actualizar la tarjeta.' },
    en: { cause: 'The congregation already has a plan.', fix: 'In Billing, open the Stripe portal to change plans, settle a debt or update the card.' },
    why: 'Contratar otro plan crearía una segunda suscripción y un cobro doble. No se hizo ningún cargo.',
  },

  // ─── Notificaciones ─────────────────────────────────────────────────────────
  'NOT-001': {
    match: ['Registro de notificaciones inválido.', 'El registro de notificaciones venció.', 'La instalación pertenece a otra sesión.'],
    es: { cause: 'El registro de notificaciones de este dispositivo ya no es válido.', fix: 'Cierra y vuelve a abrir la app. Si continúa, cierra sesión y entra otra vez.' },
    en: { cause: 'This device’s notification registration is no longer valid.', fix: 'Close and reopen the app. If it continues, sign out and sign in again.' },
    why: 'El registro caducó o el dispositivo se usó antes con otra cuenta.',
  },
  'NOT-002': {
    match: ['La cuenta no puede activar notificaciones.'],
    es: { cause: 'Tu cuenta no puede activar notificaciones.', fix: 'Pide a un administrador que revise si está activa.' },
    en: { cause: 'Your account cannot turn on notifications.', fix: 'Ask an administrator to check that it is active.' },
    why: 'La cuenta está inactiva o no tiene congregación.',
  },

  // ─── Datos enviados por la app ──────────────────────────────────────────────
  'DAT-001': {
    match: [
      'Payload invalido.',
      'Solicitud invalida.',
      'meetingData es obligatorio.',
      'assignmentData es obligatorio.',
      'sections es obligatorio para asignaciones.',
      'publicationStatus invalido.',
    ],
    codes: ['invalid-argument', 'out-of-range', 'INVALID_DATA'],
    es: { cause: 'Algunos datos enviados no son válidos.', fix: 'Revisa los campos y guarda de nuevo. Si continúa, actualiza la app.' },
    en: { cause: 'Some of the submitted data is not valid.', fix: 'Check the fields and save again. If it continues, update the app.' },
    why: 'El servidor no reconoce el formato de la solicitud, normalmente porque la app está desactualizada.',
  },
  'DAT-002': {
    match: [
      'No existe congregationId para cargar reuniones.',
      'No existe congregationId para cargar reuniones de entre semana.',
      
      'congregationId es requerido.',
      'congregationId es requerido para consultar grupos de limpieza.',
      'congregationId es requerido para acceder al grupo de limpieza.',
      'congregationId es obligatorio.',
      'Se requiere congregationId.',
      'No se encontro congregationId en el perfil actual.',
      'Falta la congregación.',
      'Congregación inválida.',
      'Identificador de congregación inválido.',
    ],
    es: { cause: 'No se pudo identificar tu congregación en esta operación.', fix: 'Actualiza la pantalla. Si continúa, cierra sesión y vuelve a entrar.' },
    en: { cause: 'Your congregation could not be identified for this operation.', fix: 'Refresh the screen. If it continues, sign out and sign in again.' },
    why: 'La acción se envió antes de cargar el perfil, o el perfil no tiene congregationId.',
  },
  'DAT-003': {
    match: [
      'groupId es requerido.',
      'userId es requerido.',
      'UID invalido.',
      'meetingId es obligatorio.',
      'outgoingTalkId es obligatorio.',
      'Se requiere congregationId y meetingId.',
      'congregationId y scheduleId son obligatorios.',
      'congregationId, scheduleId, itemId y newUserId son obligatorios.',
      'congregationId, startDate y endDate son obligatorios.',
      'congregationId, title, startDate y endDate son obligatorios.',
      'Identificador de evento inválido.',
    ],
    es: { cause: 'No se pudo identificar el registro seleccionado.', fix: 'Vuelve a la lista, ábrelo otra vez y repite la acción.' },
    en: { cause: 'The selected record could not be identified.', fix: 'Go back to the list, open it again and repeat the action.' },
    why: 'Faltó un identificador en la solicitud, por un enlace incompleto o una pantalla sin terminar de cargar.',
  },
  'DAT-004': {
    match: ['Parametros de paginacion invalidos.', 'Cursor de paginacion invalido.'],
    es: { cause: 'No se pudo cargar la siguiente página de la lista.', fix: 'Actualiza la lista desde el inicio.' },
    en: { cause: 'The next page of the list could not be loaded.', fix: 'Refresh the list from the start.' },
    why: 'El último registro cargado se eliminó o el cursor venció.',
  },
  'DAT-005': {
    match: ['El identificador de guardado no es válido.', 'El identificador de la solicitud no es válido.', 'La versión de la reunión no es válida.', 'expectedRevision invalido.'],
    es: { cause: 'No se pudo comprobar la versión de lo que estás guardando.', fix: 'Vuelve a abrir el registro y guarda de nuevo. Si continúa, actualiza la app.' },
    en: { cause: 'The version of what you are saving could not be checked.', fix: 'Reopen the record and save again. If it continues, update the app.' },
    why: 'La app no envió el control de versión que evita sobrescribir cambios ajenos.',
  },
  'DAT-006': {
    match: ['{field} es requerido.', '{field} invalido.', '{field} debe ser un entero entre 0 y 6.'],
    es: { cause: 'Falta un dato o no es válido: {field}.', fix: 'Corrígelo y guarda de nuevo.' },
    en: { cause: 'A detail is missing or not valid: {field}.', fix: 'Correct it and save again.' },
    why: 'El servidor validó un campo concreto y lo rechazó.',
  },
  'DAT-007': {
    match: ['No hay texto para copiar.'],
    es: { cause: 'No hay datos para copiar.', fix: 'Completa la información antes de copiarla.' },
    en: { cause: 'There is nothing to copy.', fix: 'Fill in the information before copying it.' },
    why: 'El campo está vacío.',
  },

  // ─── Sistema y conexión ─────────────────────────────────────────────────────
  'SIS-001': {
    es: { cause: 'Ocurrió un error inesperado.', fix: 'Inténtalo de nuevo. Si continúa, comparte este código y lo que estabas haciendo con un administrador.' },
    en: { cause: 'An unexpected error occurred.', fix: 'Try again. If it continues, share this code and what you were doing with an administrator.' },
    why: 'Fallo sin causa identificada en la app. Hay que reproducirlo en desarrollo para ver el detalle en consola.',
  },
  'SIS-002': {
    codes: ['unavailable'],
    es: { cause: 'No hay conexión con el servidor.', fix: 'Revisa tu internet e inténtalo de nuevo.' },
    en: { cause: 'There is no connection to the server.', fix: 'Check your internet and try again.' },
    why: 'El dispositivo está sin red o Firebase tiene una interrupción temporal.',
  },
  'SIS-003': {
    codes: ['deadline-exceeded'],
    es: { cause: 'La operación tardó demasiado.', fix: 'Actualiza la pantalla para ver si se guardó antes de repetirla.' },
    en: { cause: 'The operation took too long.', fix: 'Refresh the screen to see whether it was saved before repeating it.' },
    why: 'La red es lenta o la función superó su tiempo máximo. El cambio pudo haberse guardado.',
  },
  'SIS-004': {
    codes: ['internal', 'unknown', 'data-loss'],
    es: { cause: 'Ocurrió un error en el servidor.', fix: 'Inténtalo de nuevo en unos minutos. Si continúa, comparte este código y la hora con un administrador.' },
    en: { cause: 'A server error occurred.', fix: 'Try again in a few minutes. If it continues, share this code and the time with an administrator.' },
    why: 'Una Cloud Function falló sin controlar el error. El detalle está en los registros de Cloud Functions a esa hora. También ocurre si la web no puede llegar a la función.',
  },
  'SIS-005': {
    match: [
      'La creacion de reuniones requiere Cloud Functions ({fn}).',
      'La edicion de reuniones requiere Cloud Functions ({fn}).',
      'La eliminacion de reuniones requiere Cloud Functions ({fn}).',
      'La asignacion de limpieza por reunion requiere Cloud Functions ({fn}).',
      'Publicar reuniones requiere Cloud Functions desplegadas ({fn}).',
      'La operacion de {action} requiere Cloud Functions ({fn}) y no esta disponible.',
    ],
    es: { cause: 'El servicio {fn} no está disponible o el registro ya no existe.', fix: 'Actualiza la lista. Si continúa, comparte este código con el equipo técnico de OMP.' },
    en: { cause: 'The service {fn} is not available or the record no longer exists.', fix: 'Refresh the list. If it continues, share this code with the OMP technical team.' },
    why: 'La función no está desplegada. La app también llega aquí cuando el servidor responde "no encontrado" porque el registro se eliminó.',
  },
  'SIS-006': {
    codes: ['unimplemented'],
    es: { cause: 'Esta función todavía no está disponible en el servidor.', fix: 'Comparte este código con el equipo técnico de OMP.' },
    en: { cause: 'This feature is not available on the server yet.', fix: 'Share this code with the OMP technical team.' },
    why: 'La app es más nueva que las Cloud Functions desplegadas.',
  },
  'SIS-007': {
    codes: ['resource-exhausted'],
    es: { cause: 'Se alcanzó un límite de uso del servicio.', fix: 'Espera unos minutos e inténtalo de nuevo.' },
    en: { cause: 'A service usage limit was reached.', fix: 'Wait a few minutes and try again.' },
    why: 'Se agotó una cuota de Firebase. Revisa el uso y la facturación del proyecto en la consola.',
  },
  'SIS-008': {
    codes: ['not-found'],
    es: { cause: 'No se encontró el registro.', fix: 'Actualiza la pantalla; es posible que lo hayan eliminado.' },
    en: { cause: 'The record was not found.', fix: 'Refresh the screen; it may have been deleted.' },
    why: 'El documento ya no existe, o se llamó a una función que no está desplegada.',
  },
  'SIS-009': {
    codes: ['already-exists'],
    es: { cause: 'Ese registro ya existe.', fix: 'Actualiza la lista y edita el existente.' },
    en: { cause: 'That record already exists.', fix: 'Refresh the list and edit the existing one.' },
    why: 'Se intentó crear dos veces el mismo registro.',
  },
  'SIS-010': {
    codes: ['failed-precondition'],
    es: { cause: 'La operación no se puede completar en el estado actual.', fix: 'Actualiza la pantalla y repite la acción.' },
    en: { cause: 'The operation cannot be completed in the current state.', fix: 'Refresh the screen and repeat the action.' },
    why: 'El registro cambió de estado o no cumple una condición previa.',
  },
  'SIS-011': {
    codes: ['aborted'],
    es: { cause: 'Otra persona modificó estos datos al mismo tiempo.', fix: 'Actualiza la pantalla y repite el cambio.' },
    en: { cause: 'Someone else changed this data at the same time.', fix: 'Refresh the screen and repeat the change.' },
    why: 'Dos guardados chocaron y Firestore canceló uno para proteger los datos.',
  },
  'SIS-012': {
    codes: ['cancelled'],
    es: { cause: 'La operación se canceló.', fix: 'Inténtalo de nuevo si todavía la necesitas.' },
    en: { cause: 'The operation was cancelled.', fix: 'Try again if you still need it.' },
    why: 'Se salió de la pantalla o se interrumpió la red antes de terminar.',
  },
  'SIS-013': {
    es: { cause: 'Falta una configuración de la base de datos para esta consulta.', fix: 'Comparte este código con el equipo técnico de OMP.' },
    en: { cause: 'A database setting is missing for this query.', fix: 'Share this code with the OMP technical team.' },
    why: 'Firestore pide un índice que no está desplegado o sigue construyéndose. Revisa firestore.indexes.json y despliega los índices.',
  },
  'APP-BOOT-104': {
    es: { cause: 'No se pudo iniciar OMP.', fix: 'Pulsa Reintentar. Si continúa, cierra la app, actualízala y vuelve a abrirla.' },
    en: { cause: 'OMP could not start.', fix: 'Tap Retry. If it continues, close the app, update it and open it again.' },
    why: 'Una pantalla falló al dibujarse o falta la configuración de Firebase en la compilación.',
  },
});

export type ErrorCode = keyof typeof ERROR_CATALOG;
