/* ===================================================================
   Backend para "Asistencia Colegio" — Google Apps Script
   Se pega dentro de un Google Sheet (Extensiones > Apps Script).
   El Sheet debe tener estas pestañas con estos encabezados exactos
   en la fila 1 (crea las que falten, con esos mismos nombres):

   Usuarios:    usuario | nombre | rol | hash
   Cursos:      id | nombre
   Materias:    id | nombre
   Horario:     id | dia | horaInicio | horaFin | curso | materia | profesor
   Estudiantes: id | curso | nombre
   Asistencia:  id | horarioId | curso | materia | fecha | estudianteId | estado | profesor | actualizado
   =================================================================== */

function doGet(e) {
  const accion = e.parameter.accion;
  if (accion === 'descargar') {
    const datos = {
      cursos: hojaAObjetos('Cursos'),
      materias: hojaAObjetos('Materias'),
      horario: hojaAObjetos('Horario'),
      estudiantes: hojaAObjetos('Estudiantes'),
      usuarios: hojaAObjetos('Usuarios')
    };
    return salidaJSON(datos);
  }
  return salidaJSON({ ok: true, mensaje: 'Backend de asistencia activo' });
}

function doPost(e) {
  const cuerpo = JSON.parse(e.postData.contents);
  if (cuerpo.accion === 'subir' && Array.isArray(cuerpo.registros)) {
    cuerpo.registros.forEach(function (r) {
      if (r.tipo === 'asistencia') {
        guardarAsistencia(r.dato);
      }
    });
    return salidaJSON({ ok: true, recibidos: cuerpo.registros.length });
  }
  return salidaJSON({ ok: false, error: 'Acción no reconocida' });
}

function guardarAsistencia(registro) {
  const hoja = obtenerOhCrearHoja('Asistencia',
    ['id', 'horarioId', 'curso', 'materia', 'fecha', 'estudianteId', 'estado', 'profesor', 'actualizado']);
  const datos = hoja.getDataRange().getValues();
  const encabezados = datos[0];
  const colId = encabezados.indexOf('id');

  for (let i = 1; i < datos.length; i++) {
    if (datos[i][colId] === registro.id) {
      // ya existe: actualizar la fila
      const fila = encabezados.map(function (campo) { return registro[campo] !== undefined ? registro[campo] : datos[i][encabezados.indexOf(campo)]; });
      hoja.getRange(i + 1, 1, 1, fila.length).setValues([fila]);
      return;
    }
  }
  // no existe: agregar fila nueva
  const filaNueva = encabezados.map(function (campo) { return registro[campo] !== undefined ? registro[campo] : ''; });
  hoja.appendRow(filaNueva);
}

function hojaAObjetos(nombre) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!hoja) return [];
  const datos = hoja.getDataRange().getValues();
  if (datos.length < 2) return [];
  const encabezados = datos[0];
  const filas = datos.slice(1).filter(function (fila) { return fila.join('') !== ''; });
  return filas.map(function (fila) {
    const obj = {};
    encabezados.forEach(function (campo, i) { obj[campo] = fila[i]; });
    return obj;
  });
}

function obtenerOhCrearHoja(nombre, encabezados) {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = libro.getSheetByName(nombre);
  if (!hoja) {
    hoja = libro.insertSheet(nombre);
    hoja.appendRow(encabezados);
  }
  return hoja;
}

function salidaJSON(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
