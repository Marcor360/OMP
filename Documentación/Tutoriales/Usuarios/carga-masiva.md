# Crear o cambiar muchos usuarios con Excel

**Quién puede hacerlo:** un administrador, desde la web.

## Pasos

1. Entra a **Usuarios** → **Carga masiva** → **Descargar plantilla**.
2. Abre el archivo. Trae a las personas actuales y filas vacías al final.
3. Escribe a las personas nuevas en las filas vacías. Necesitan primer nombre, apellido paterno, género y contraseña inicial.
4. Para cambiar a alguien, edita su fila. No toques la columna **ID**.
5. Guarda el archivo.
6. Vuelve a **Carga masiva**, toca **Cargar/Actualizar** y después **Elegir archivo Excel**.
7. Revisa la lista de nuevos, cambios, eliminados y errores. Todavía no se aplica nada.
8. Toca **Aplicar cambios** y no cierres la página hasta que termine.
9. Borra el archivo: contiene datos personales y contraseñas.

**Resultado:** verás cuántos cambios se aplicaron y el correo de cada persona nueva.

## Qué debes saber

- Quitar una fila no elimina a nadie. Para eso, cambia **Estado** a **Eliminar**, que es permanente.
- Si una fila tiene errores, no se aplica ninguna.
- La contraseña solo sirve para personas nuevas.
- Los permisos de cada supervisor se eligen en su perfil.

## Problemas comunes

| Qué pasa | Qué hacer |
| --- | --- |
| Un dato cambió en OMP después de descargar la plantilla | Descarga una nueva y repite el cambio. |
| Se supera el límite del plan | Deja a alguien inactivo o cambia de plan. |
| La carga se interrumpió | Toca **Revisar pendientes**. Lo aplicado no se repite. |
