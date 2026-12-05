# Asistencia Colegio — prototipo

App web de asistencia escolar que funciona **sin internet**. Se guarda todo
en el teléfono/computador (IndexedDB) y se sincroniza con Google Sheets
cuando hay señal.

Trae datos de ejemplo (2 cursos, 2 materias, horario y estudiantes
simulados) para que la pruebes de una vez. Usuarios de prueba:
`admin / 1234` (administrador) y `profe1 / 1234` (profesor).

## 1. Publicar la app en GitHub Pages (gratis)

1. Crea un repositorio nuevo en GitHub (puede ser privado o público), por
   ejemplo `asistencia-colegio`.
2. Sube todos los archivos de esta carpeta (menos `backend/`, ese va aparte)
   a la raíz del repositorio.
3. Ve a **Settings > Pages**, en "Source" elige la rama `main` y carpeta `/ (root)`.
4. En un par de minutos tu app queda en
   `https://TU-USUARIO.github.io/asistencia-colegio/`.
5. Ábrela en el celular y, si tu navegador lo ofrece, usa "Agregar a
   pantalla de inicio" para que quede como una app normal (así funciona
   offline sin abrir el navegador).

## 2. Crear el backend en Google Sheets (gratis, con tu cuenta educativa)

1. Crea una hoja de cálculo nueva en Google Sheets, llámala por ejemplo
   "Base Asistencia".
2. Ve a **Extensiones > Apps Script**.
3. Borra el contenido de `Code.gs` que aparece por defecto y pega el
   contenido de `backend/Code.gs` (de este proyecto).
4. Guarda, y en la hoja crea estas pestañas con estos encabezados exactos
   en la fila 1 (los nombres de columna deben coincidir):
   - **Usuarios**: `usuario | nombre | rol | hash`
   - **Cursos**: `id | nombre`
   - **Materias**: `id | nombre`
   - **Horario**: `id | dia | horaInicio | horaFin | curso | materia | profesor`
   - **Estudiantes**: `id | curso | nombre`
   - **Asistencia** se crea sola la primera vez que se sincronice.
5. En Apps Script, clic en **Implementar > Nueva implementación**.
   - Tipo: "Aplicación web".
   - "Ejecutar como": tu cuenta (quien implementa).
   - "Quién puede acceder": "Cualquier usuario" (necesario para que la app
     pueda llamarla sin que cada profesor inicie sesión en Google).
6. Copia la URL que termina en `/exec`. Esa es la URL del backend.
7. Abre la app, entra como `admin`, ve a **Configurar > Sincronización**,
   pega esa URL y dale **Guardar** y luego **Sincronizar ahora**.

A partir de ahí, lo que edites en "Configurar" (cursos, materias, horario,
estudiantes, usuarios) y la asistencia que tomen los profesores se van a
sincronizar con esa hoja cada vez que haya internet. Mientras no haya
señal, todo sigue funcionando guardado localmente y se sincroniza solo
cuando vuelva la conexión (o al tocar "Sincronizar ahora").

## 3. Cómo se usa el día a día

- **Asistencia**: muestra las clases del horario de hoy (o todas, si hoy
  no hay ninguna); se elige la clase, aparecen los estudiantes y se marca
  P / A / T / E por cada uno.
- **Informes**: por periodo académico, por mes, por materia o por
  estudiante, con % de asistencia y exportación a CSV (se puede abrir en
  Excel/Sheets).
- **Configurar**: solo lo ve el administrador. Ahí se agregan/eliminan
  cursos, materias, horario, estudiantes, periodos y usuarios — sin tocar
  código. Esto es lo que reemplazas por tu información real.

## 4. Qué falta ajustar con tus datos reales

- Borrar los datos de ejemplo desde "Configurar" (o decirme tu horario y
  cursos reales y los dejo precargados).
- Definir las fechas exactas de tus periodos académicos de este año.
- Si quieres, puedo agregar: notificación de inasistencia reiterada,
  firma del profesor, o reporte consolidado para coordinación.

## Nota sobre seguridad del login

La contraseña se compara con un hash (SHA-256) guardado en el propio
dispositivo y en la hoja de Google, nunca en texto plano. Es un nivel de
seguridad razonable para uso interno de colegio, pero no equivalente a un
sistema bancario — evita usar la misma contraseña que en otras cuentas
importantes.
