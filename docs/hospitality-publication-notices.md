# Avisos de listas publicadas

Una lista de hospitalidad puede publicarse sin publicar la reunión completa. El trigger nuevo `notifyHospitalitySchedulePublished` solo procesa la transición de borrador a publicada. Es independiente de las notificaciones del programa completo.

Crea un aviso interno por usuario asignado y lista, mediante transacciones idempotentes con ID estable. Revalida el estado de la lista, el ítem vigente, perfil activo, congregación y preferencias. Reutiliza el trigger existente de avisos internos para el envío Expo; no llama directamente a Expo ni cambia tokens, permisos, credenciales, configuración o plantillas de Push. El deep link abre exactamente la lista publicada, incluida una futura, dentro de la congregación activa. Un aviso ya leído no se reinicia al repetir el evento.

No se envían avisos por generar o guardar borradores, ni por simples ediciones. Publicaciones de reuniones pueden producir sus propios avisos por asignación; son un evento distinto del aviso agregado de lista.

Al cambiar una asignación de una lista ya publicada, la función que guarda el cambio avisa a la persona sustituida y, si la reunión no está publicada, también a la nueva. Con la reunión publicada, la persona nueva recibe el aviso de la reunión y no se duplica. Si una parte de la reunión cambia desde su editor, el aviso de retiro lo envía el trigger de reuniones, y solo a quien ya había recibido el de asignación. Se respetan las mismas preferencias; un aviso que falla no revierte el cambio.

Validar transición real en staging aislado, roles, preferencias, dos cuentas y dos dispositivos, lista futura, ausencia de avisos en borrador, repetición de evento y archivo. La función nueva no está desplegada ni habilitada en producción por este PR. Requiere aprobación explícita antes de desplegar.