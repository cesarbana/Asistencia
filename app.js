/* ===================== Asistencia Colegio — app.js =====================
   App offline-first. Todo vive en IndexedDB (clave/valor simple).
   Cuando hay internet y se configura la URL de Apps Script (pestaña
   Configurar > Sincronización), sincroniza con Google Sheets.
   ======================================================================= */

const DB_NAME = 'asistencia_db';
const STORE = 'kv';

function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
let _dbp = abrirDB();

async function kvGet(key, porDefecto) {
  const db = await _dbp;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result === undefined ? porDefecto : req.result);
    req.onerror = () => reject(req.error);
  });
}
async function kvSet(key, value) {
  const db = await _dbp;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function sha256(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ------------------------- Datos de ejemplo (simulados) ------------------------- */
async function sembrarSiVacio() {
  const yaExiste = await kvGet('sembrado', false);
  if (yaExiste) return;

  await kvSet('usuarios', [
    { usuario: 'admin', hash: await sha256('1234'), rol: 'admin', nombre: 'César Barahona' },
    { usuario: 'profe1', hash: await sha256('1234'), rol: 'profesor', nombre: 'Profesor Ejemplo' }
  ]);
  await kvSet('cursos', [
    { id: '10-1', nombre: 'Décimo 1' },
    { id: '11-1', nombre: 'Once 1' }
  ]);
  await kvSet('materias', [
    { id: 'mat', nombre: 'Matemáticas' },
    { id: 'est', nombre: 'Estadística' }
  ]);
  await kvSet('horario', [
    { id: 'h1', dia: 'Lunes', horaInicio: '07:00', horaFin: '08:00', curso: '10-1', materia: 'mat', profesor: 'profe1' },
    { id: 'h2', dia: 'Lunes', horaInicio: '08:00', horaFin: '09:00', curso: '11-1', materia: 'est', profesor: 'profe1' },
    { id: 'h3', dia: 'Martes', horaInicio: '07:00', horaFin: '08:00', curso: '10-1', materia: 'mat', profesor: 'profe1' },
    { id: 'h4', dia: 'Miércoles', horaInicio: '07:00', horaFin: '08:00', curso: '11-1', materia: 'est', profesor: 'profe1' }
  ]);
  await kvSet('estudiantes', [
    { id: 'e1', curso: '10-1', nombre: 'Ana Gómez' },
    { id: 'e2', curso: '10-1', nombre: 'Luis Pérez' },
    { id: 'e3', curso: '10-1', nombre: 'Marta Ruiz' },
    { id: 'e4', curso: '11-1', nombre: 'Juan Torres' },
    { id: 'e5', curso: '11-1', nombre: 'Sofía Díaz' }
  ]);
  await kvSet('periodos', [
    { id: 'p1', nombre: 'Periodo 1', inicio: '2026-01-26', fin: '2026-04-10' },
    { id: 'p2', nombre: 'Periodo 2', inicio: '2026-04-13', fin: '2026-06-30' },
    { id: 'p3', nombre: 'Periodo 3', inicio: '2026-07-14', fin: '2026-09-25' },
    { id: 'p4', nombre: 'Periodo 4', inicio: '2026-09-28', fin: '2026-11-27' }
  ]);
  await kvSet('asistencia', []);
  await kvSet('cola_sync', []);
  await kvSet('config', { urlBackend: '' });
  await kvSet('sembrado', true);
}

/* ------------------------------ Estado global ------------------------------ */
let SESION = null; // {usuario, nombre, rol}
let VISTA_ACTUAL = 'tomar';
let HORARIO_SELECCIONADO = null;

const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $estado = document.getElementById('estado-conexion');

function actualizarEstadoConexion() {
  $estado.textContent = navigator.onLine ? 'En línea' : 'Sin conexión';
  $estado.className = navigator.onLine ? 'online' : 'offline';
}
window.addEventListener('online', actualizarEstadoConexion);
window.addEventListener('offline', actualizarEstadoConexion);

/* --------------------------------- Login --------------------------------- */
async function vistaLogin() {
  $tabs.classList.add('oculto');
  $app.innerHTML = `
    <div class="card" style="margin-top:40px;">
      <h2>Iniciar sesión</h2>
      <label>Usuario</label>
      <input id="in-usuario" autocomplete="username">
      <label>Contraseña</label>
      <input id="in-clave" type="password" autocomplete="current-password">
      <button class="btn-primario" id="btn-entrar">Entrar</button>
      <div class="msg-error oculto" id="err-login"></div>
      <small class="ayuda">Usuarios de ejemplo: admin/1234 (administrador) o profe1/1234 (profesor).</small>
    </div>`;
  document.getElementById('btn-entrar').onclick = intentarLogin;
  document.getElementById('in-clave').addEventListener('keydown', e => { if (e.key === 'Enter') intentarLogin(); });
}

async function intentarLogin() {
  const usuario = document.getElementById('in-usuario').value.trim();
  const clave = document.getElementById('in-clave').value;
  const usuarios = await kvGet('usuarios', []);
  const hash = await sha256(clave);
  const u = usuarios.find(x => x.usuario === usuario && x.hash === hash);
  const $err = document.getElementById('err-login');
  if (!u) {
    $err.textContent = 'Usuario o contraseña incorrectos.';
    $err.classList.remove('oculto');
    return;
  }
  SESION = { usuario: u.usuario, nombre: u.nombre, rol: u.rol };
  await kvSet('sesion', SESION);
  VISTA_ACTUAL = 'tomar';
  render();
}

async function cerrarSesion() {
  SESION = null;
  await kvSet('sesion', null);
  render();
}

/* ------------------------------ Navegación ------------------------------ */
$tabs.querySelectorAll('button').forEach(b => {
  b.onclick = () => {
    if (b.dataset.vista === 'salir') { cerrarSesion(); return; }
    VISTA_ACTUAL = b.dataset.vista;
    render();
  };
});

function marcarTabActiva() {
  $tabs.querySelectorAll('button').forEach(b => {
    b.classList.toggle('activo', b.dataset.vista === VISTA_ACTUAL);
  });
}

/* --------------------------- Vista: Tomar asistencia --------------------------- */
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

async function vistaTomar() {
  const horario = await kvGet('horario', []);
  const cursos = await kvGet('cursos', []);
  const materias = await kvGet('materias', []);
  const hoy = new Date();
  const diaHoy = DIAS[hoy.getDay()];

  const propios = horario.filter(h =>
    (SESION.rol === 'admin' || h.profesor === SESION.usuario)
  );
  const deHoy = propios.filter(h => h.dia === diaHoy);
  const lista = (deHoy.length ? deHoy : propios);

  const opciones = lista.map(h => {
    const curso = cursos.find(c => c.id === h.curso);
    const materia = materias.find(m => m.id === h.materia);
    return `<option value="${h.id}">${h.dia} ${h.horaInicio}-${h.horaFin} · ${curso?.nombre || h.curso} · ${materia?.nombre || h.materia}</option>`;
  }).join('');

  $app.innerHTML = `
    <div class="card">
      <h2>Clase a registrar</h2>
      ${lista.length === 0 ? '<p>No tienes horario configurado todavía. Ve a "Configurar".</p>' : `
        <label>Selecciona la clase</label>
        <select id="sel-horario">${opciones}</select>
        <label>Fecha</label>
        <input type="date" id="fecha-asistencia" value="${hoy.toISOString().slice(0,10)}">
        <button class="btn-primario" id="btn-cargar">Cargar estudiantes</button>
      `}
    </div>
    <div id="zona-lista"></div>`;

  if (lista.length === 0) return;
  document.getElementById('btn-cargar').onclick = () => cargarListaEstudiantes(lista);
}

async function cargarListaEstudiantes(lista) {
  const horarioId = document.getElementById('sel-horario').value;
  const fecha = document.getElementById('fecha-asistencia').value;
  const h = lista.find(x => x.id === horarioId);
  HORARIO_SELECCIONADO = h;
  const estudiantes = (await kvGet('estudiantes', [])).filter(e => e.curso === h.curso);
  const asistenciaExistente = (await kvGet('asistencia', []))
    .filter(a => a.horarioId === h.id && a.fecha === fecha);

  const estadoPrevio = {};
  asistenciaExistente.forEach(a => estadoPrevio[a.estudianteId] = a.estado);

  const filas = estudiantes.map(e => `
    <div class="fila-estudiante" data-estudiante="${e.id}">
      <span>${e.nombre}</span>
      <div class="estados">
        ${['P','A','T','E'].map(cod => `<button class="estado-btn ${estadoPrevio[e.id]===cod?'sel-'+cod:''}" data-cod="${cod}">${cod}</button>`).join('')}
      </div>
    </div>`).join('');

  document.getElementById('zona-lista').innerHTML = `
    <div class="card">
      <h2>${estudiantes.length} estudiantes — P=Presente A=Ausente T=Tarde E=Excusa</h2>
      ${filas || '<p>Este curso no tiene estudiantes cargados.</p>'}
      ${estudiantes.length ? '<button class="btn-primario" id="btn-guardar-asist">Guardar asistencia</button>' : ''}
      <div id="msg-guardado"></div>
    </div>`;

  document.querySelectorAll('.fila-estudiante').forEach(fila => {
    fila.querySelectorAll('.estado-btn').forEach(btn => {
      btn.onclick = () => {
        fila.querySelectorAll('.estado-btn').forEach(b => b.className = 'estado-btn');
        btn.classList.add('sel-' + btn.dataset.cod);
      };
    });
  });

  const btnGuardar = document.getElementById('btn-guardar-asist');
  if (btnGuardar) btnGuardar.onclick = () => guardarAsistencia(h, fecha);
}

async function guardarAsistencia(h, fecha) {
  const filas = document.querySelectorAll('.fila-estudiante');
  const registros = [];
  filas.forEach(fila => {
    const sel = fila.querySelector('.estado-btn[class*="sel-"]');
    registros.push({
      id: `${h.id}_${fecha}_${fila.dataset.estudiante}`,
      horarioId: h.id,
      curso: h.curso,
      materia: h.materia,
      fecha,
      estudianteId: fila.dataset.estudiante,
      estado: sel ? sel.dataset.cod : 'P',
      profesor: SESION.usuario,
      actualizado: new Date().toISOString()
    });
  });

  let asistencia = await kvGet('asistencia', []);
  registros.forEach(r => {
    asistencia = asistencia.filter(a => a.id !== r.id);
    asistencia.push(r);
  });
  await kvSet('asistencia', asistencia);

  const cola = await kvGet('cola_sync', []);
  registros.forEach(r => cola.push({ tipo: 'asistencia', dato: r }));
  await kvSet('cola_sync', cola);

  document.getElementById('msg-guardado').textContent = '✅ Guardado localmente. Se sincronizará cuando haya internet.';
  intentarSincronizar(); // intenta en silencio si hay red
}

/* --------------------------------- Informes --------------------------------- */
async function vistaInformes() {
  const periodos = await kvGet('periodos', []);
  const materias = await kvGet('materias', []);
  const cursos = await kvGet('cursos', []);

  $app.innerHTML = `
    <div class="card">
      <h2>Informes</h2>
      <label>Agrupar por</label>
      <select id="tipo-informe">
        <option value="periodo">Periodo académico</option>
        <option value="mes">Mes</option>
        <option value="materia">Materia</option>
        <option value="estudiante">Estudiante</option>
      </select>

      <div id="filtro-extra"></div>

      <label>Curso</label>
      <select id="filtro-curso"><option value="">Todos</option>${cursos.map(c=>`<option value="${c.id}">${c.nombre}</option>`).join('')}</select>

      <button class="btn-primario" id="btn-generar">Generar informe</button>
    </div>
    <div id="zona-informe"></div>`;

  const $tipo = document.getElementById('tipo-informe');
  const $extra = document.getElementById('filtro-extra');
  function pintarExtra() {
    if ($tipo.value === 'periodo') {
      $extra.innerHTML = `<label>Periodo</label><select id="filtro-periodo">${periodos.map(p=>`<option value="${p.id}">${p.nombre} (${p.inicio} a ${p.fin})</option>`).join('')}</select>`;
    } else if ($tipo.value === 'mes') {
      const hoy = new Date();
      $extra.innerHTML = `<label>Mes</label><input type="month" id="filtro-mes" value="${hoy.toISOString().slice(0,7)}">`;
    } else if ($tipo.value === 'materia') {
      $extra.innerHTML = `<label>Materia</label><select id="filtro-materia">${materias.map(m=>`<option value="${m.id}">${m.nombre}</option>`).join('')}</select>`;
    } else {
      $extra.innerHTML = '';
    }
  }
  pintarExtra();
  $tipo.onchange = pintarExtra;
  document.getElementById('btn-generar').onclick = generarInforme;
}

async function generarInforme() {
  const tipo = document.getElementById('tipo-informe').value;
  const cursoFiltro = document.getElementById('filtro-curso').value;
  const asistencia = await kvGet('asistencia', []);
  const estudiantes = await kvGet('estudiantes', []);
  const materias = await kvGet('materias', []);
  const periodos = await kvGet('periodos', []);

  let filtrados = asistencia.slice();
  if (cursoFiltro) filtrados = filtrados.filter(a => a.curso === cursoFiltro);

  let tituloRango = '';
  if (tipo === 'periodo') {
    const p = periodos.find(x => x.id === document.getElementById('filtro-periodo').value);
    filtrados = filtrados.filter(a => a.fecha >= p.inicio && a.fecha <= p.fin);
    tituloRango = p.nombre;
  } else if (tipo === 'mes') {
    const mes = document.getElementById('filtro-mes').value; // YYYY-MM
    filtrados = filtrados.filter(a => a.fecha.startsWith(mes));
    tituloRango = mes;
  } else if (tipo === 'materia') {
    const materiaId = document.getElementById('filtro-materia').value;
    filtrados = filtrados.filter(a => a.materia === materiaId);
    tituloRango = materias.find(m => m.id === materiaId)?.nombre || '';
  }

  // Agrupar por estudiante
  const porEstudiante = {};
  filtrados.forEach(a => {
    if (!porEstudiante[a.estudianteId]) porEstudiante[a.estudianteId] = { P: 0, A: 0, T: 0, E: 0, total: 0 };
    porEstudiante[a.estudianteId][a.estado] = (porEstudiante[a.estudianteId][a.estado] || 0) + 1;
    porEstudiante[a.estudianteId].total++;
  });

  const filas = Object.keys(porEstudiante).map(id => {
    const e = estudiantes.find(x => x.id === id);
    const d = porEstudiante[id];
    const pct = d.total ? Math.round((d.P / d.total) * 100) : 0;
    return { nombre: e?.nombre || id, ...d, pct };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre));

  const filasHtml = filas.map(f => `
    <tr><td>${f.nombre}</td><td>${f.P}</td><td>${f.A}</td><td>${f.T}</td><td>${f.E}</td><td>${f.pct}%</td></tr>
  `).join('');

  document.getElementById('zona-informe').innerHTML = `
    <div class="card">
      <h2>${tituloRango || 'Informe'}</h2>
      ${filas.length ? `
      <table>
        <tr><th>Estudiante</th><th>P</th><th>A</th><th>T</th><th>E</th><th>% Asist.</th></tr>
        ${filasHtml}
      </table>
      <button class="btn-secundario btn-pequeno" id="btn-exportar" style="margin-top:12px;">Exportar CSV</button>
      ` : '<p>No hay registros de asistencia para este filtro todavía.</p>'}
    </div>`;

  const btnExp = document.getElementById('btn-exportar');
  if (btnExp) btnExp.onclick = () => exportarCSV(filas, tituloRango || 'informe');
}

function exportarCSV(filas, nombre) {
  const encabezado = 'Estudiante,Presente,Ausente,Tarde,Excusa,% Asistencia\n';
  const cuerpo = filas.map(f => `${f.nombre},${f.P},${f.A},${f.T},${f.E},${f.pct}%`).join('\n');
  const blob = new Blob([encabezado + cuerpo], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombre.replace(/\s+/g, '_')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------------------------------- Admin ---------------------------------- */
async function vistaAdmin() {
  if (SESION.rol !== 'admin') {
    $app.innerHTML = `<div class="card"><p>Configurar es solo para el administrador. Habla con ${await nombreAdmin()}.</p></div>`;
    return;
  }
  const config = await kvGet('config', { urlBackend: '' });
  $app.innerHTML = `
    <div class="card">
      <h2>Sincronización (Google Sheets)</h2>
      <label>URL de la app de Apps Script</label>
      <input id="in-url-backend" value="${config.urlBackend || ''}" placeholder="https://script.google.com/macros/s/.../exec">
      <button class="btn-secundario btn-pequeno" id="btn-guardar-url" style="margin-top:8px;">Guardar</button>
      <button class="btn-primario" id="btn-sync-ahora">Sincronizar ahora</button>
      <div id="msg-sync"></div>
      <small class="ayuda" id="cola-info"></small>
    </div>

    <div class="card">
      <h2>Cursos</h2>
      <ul class="lista-admin" id="lista-cursos"></ul>
      <label>Nuevo curso (id, nombre)</label>
      <div style="display:flex;gap:6px;">
        <input id="nuevo-curso-id" placeholder="10-1" style="flex:1;">
        <input id="nuevo-curso-nombre" placeholder="Décimo 1" style="flex:2;">
      </div>
      <button class="btn-secundario btn-pequeno" id="btn-add-curso" style="margin-top:8px;">Agregar curso</button>
    </div>

    <div class="card">
      <h2>Materias</h2>
      <ul class="lista-admin" id="lista-materias"></ul>
      <div style="display:flex;gap:6px;">
        <input id="nueva-materia-id" placeholder="mat" style="flex:1;">
        <input id="nueva-materia-nombre" placeholder="Matemáticas" style="flex:2;">
      </div>
      <button class="btn-secundario btn-pequeno" id="btn-add-materia" style="margin-top:8px;">Agregar materia</button>
    </div>

    <div class="card">
      <h2>Horario</h2>
      <ul class="lista-admin" id="lista-horario"></ul>
      <label>Nueva clase</label>
      <select id="nh-dia">${DIAS.slice(1).concat(['Domingo']).map(d=>`<option>${d}</option>`).join('')}</select>
      <div style="display:flex;gap:6px;margin-top:6px;">
        <input id="nh-inicio" placeholder="07:00" style="flex:1;">
        <input id="nh-fin" placeholder="08:00" style="flex:1;">
      </div>
      <div id="nh-selects" style="margin-top:6px;"></div>
      <button class="btn-secundario btn-pequeno" id="btn-add-horario" style="margin-top:8px;">Agregar clase</button>
    </div>

    <div class="card">
      <h2>Estudiantes</h2>
      <ul class="lista-admin" id="lista-estudiantes"></ul>
      <label>Curso</label>
      <select id="ne-curso"></select>
      <label>Nombre del estudiante</label>
      <input id="ne-nombre" placeholder="Nombre completo">
      <button class="btn-secundario btn-pequeno" id="btn-add-estudiante" style="margin-top:8px;">Agregar estudiante</button>
    </div>

    <div class="card">
      <h2>Periodos académicos</h2>
      <ul class="lista-admin" id="lista-periodos"></ul>
      <div style="display:flex;gap:6px;">
        <input id="np-nombre" placeholder="Periodo 1" style="flex:1;">
        <input id="np-inicio" type="date" style="flex:1;">
        <input id="np-fin" type="date" style="flex:1;">
      </div>
      <button class="btn-secundario btn-pequeno" id="btn-add-periodo" style="margin-top:8px;">Agregar periodo</button>
    </div>

    <div class="card">
      <h2>Usuarios (profesores)</h2>
      <ul class="lista-admin" id="lista-usuarios"></ul>
      <div style="display:flex;gap:6px;">
        <input id="nu-usuario" placeholder="usuario" style="flex:1;">
        <input id="nu-nombre" placeholder="Nombre" style="flex:1;">
      </div>
      <div style="display:flex;gap:6px;margin-top:6px;">
        <input id="nu-clave" type="password" placeholder="contraseña" style="flex:1;">
        <select id="nu-rol" style="flex:1;"><option value="profesor">Profesor</option><option value="admin">Administrador</option></select>
      </div>
      <button class="btn-secundario btn-pequeno" id="btn-add-usuario" style="margin-top:8px;">Agregar usuario</button>
    </div>
  `;
  await pintarAdmin();
  document.getElementById('btn-guardar-url').onclick = async () => {
    const url = document.getElementById('in-url-backend').value.trim();
    await kvSet('config', { urlBackend: url });
    document.getElementById('msg-sync').textContent = 'URL guardada.';
  };
  document.getElementById('btn-sync-ahora').onclick = () => intentarSincronizar(true);
  document.getElementById('btn-add-curso').onclick = agregarCurso;
  document.getElementById('btn-add-materia').onclick = agregarMateria;
  document.getElementById('btn-add-horario').onclick = agregarHorario;
  document.getElementById('btn-add-estudiante').onclick = agregarEstudiante;
  document.getElementById('btn-add-periodo').onclick = agregarPeriodo;
  document.getElementById('btn-add-usuario').onclick = agregarUsuario;
}

async function nombreAdmin() {
  const usuarios = await kvGet('usuarios', []);
  const a = usuarios.find(u => u.rol === 'admin');
  return a ? a.nombre : 'el administrador';
}

async function pintarAdmin() {
  const cursos = await kvGet('cursos', []);
  const materias = await kvGet('materias', []);
  const horario = await kvGet('horario', []);
  const estudiantes = await kvGet('estudiantes', []);
  const periodos = await kvGet('periodos', []);
  const usuarios = await kvGet('usuarios', []);
  const cola = await kvGet('cola_sync', []);

  document.getElementById('cola-info').textContent = `${cola.length} cambio(s) pendientes por sincronizar.`;

  document.getElementById('lista-cursos').innerHTML = cursos.map(c =>
    `<li><span>${c.id} — ${c.nombre}</span><button data-id="${c.id}" data-tipo="cursos">✕</button></li>`).join('');
  document.getElementById('lista-materias').innerHTML = materias.map(m =>
    `<li><span>${m.id} — ${m.nombre}</span><button data-id="${m.id}" data-tipo="materias">✕</button></li>`).join('');
  document.getElementById('lista-horario').innerHTML = horario.map(h => {
    const c = cursos.find(x => x.id === h.curso); const m = materias.find(x => x.id === h.materia);
    return `<li><span>${h.dia} ${h.horaInicio}-${h.horaFin} · ${c?.nombre||h.curso} · ${m?.nombre||h.materia}</span><button data-id="${h.id}" data-tipo="horario">✕</button></li>`;
  }).join('');
  document.getElementById('lista-estudiantes').innerHTML = estudiantes.map(e =>
    `<li><span>${e.nombre} (${e.curso})</span><button data-id="${e.id}" data-tipo="estudiantes">✕</button></li>`).join('');
  document.getElementById('lista-periodos').innerHTML = periodos.map(p =>
    `<li><span>${p.nombre}: ${p.inicio} a ${p.fin}</span><button data-id="${p.id}" data-tipo="periodos">✕</button></li>`).join('');
  document.getElementById('lista-usuarios').innerHTML = usuarios.map(u =>
    `<li><span>${u.usuario} — ${u.nombre} (${u.rol})</span><button data-id="${u.usuario}" data-tipo="usuarios">✕</button></li>`).join('');

  document.getElementById('ne-curso').innerHTML = cursos.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
  document.getElementById('nh-selects').innerHTML = `
    <select id="nh-curso">${cursos.map(c=>`<option value="${c.id}">${c.nombre}</option>`).join('')}</select>
    <select id="nh-materia" style="margin-top:6px;">${materias.map(m=>`<option value="${m.id}">${m.nombre}</option>`).join('')}</select>
    <select id="nh-profesor" style="margin-top:6px;">${usuarios.map(u=>`<option value="${u.usuario}">${u.nombre}</option>`).join('')}</select>`;

  document.querySelectorAll('.lista-admin button').forEach(btn => {
    btn.onclick = () => eliminarItem(btn.dataset.tipo, btn.dataset.id);
  });
}

async function eliminarItem(tipo, id) {
  const clave = tipo === 'usuarios' ? 'usuario' : 'id';
  let lista = await kvGet(tipo, []);
  lista = lista.filter(x => x[clave] !== id);
  await kvSet(tipo, lista);
  await pintarAdmin();
}

async function agregarCurso() {
  const id = document.getElementById('nuevo-curso-id').value.trim();
  const nombre = document.getElementById('nuevo-curso-nombre').value.trim();
  if (!id || !nombre) return;
  const cursos = await kvGet('cursos', []);
  cursos.push({ id, nombre });
  await kvSet('cursos', cursos);
  await pintarAdmin();
}
async function agregarMateria() {
  const id = document.getElementById('nueva-materia-id').value.trim();
  const nombre = document.getElementById('nueva-materia-nombre').value.trim();
  if (!id || !nombre) return;
  const materias = await kvGet('materias', []);
  materias.push({ id, nombre });
  await kvSet('materias', materias);
  await pintarAdmin();
}
async function agregarHorario() {
  const dia = document.getElementById('nh-dia').value;
  const horaInicio = document.getElementById('nh-inicio').value.trim();
  const horaFin = document.getElementById('nh-fin').value.trim();
  const curso = document.getElementById('nh-curso').value;
  const materia = document.getElementById('nh-materia').value;
  const profesor = document.getElementById('nh-profesor').value;
  if (!horaInicio || !horaFin) return;
  const horario = await kvGet('horario', []);
  horario.push({ id: 'h' + Date.now(), dia, horaInicio, horaFin, curso, materia, profesor });
  await kvSet('horario', horario);
  await pintarAdmin();
}
async function agregarEstudiante() {
  const curso = document.getElementById('ne-curso').value;
  const nombre = document.getElementById('ne-nombre').value.trim();
  if (!nombre) return;
  const estudiantes = await kvGet('estudiantes', []);
  estudiantes.push({ id: 'e' + Date.now(), curso, nombre });
  await kvSet('estudiantes', estudiantes);
  document.getElementById('ne-nombre').value = '';
  await pintarAdmin();
}
async function agregarPeriodo() {
  const nombre = document.getElementById('np-nombre').value.trim();
  const inicio = document.getElementById('np-inicio').value;
  const fin = document.getElementById('np-fin').value;
  if (!nombre || !inicio || !fin) return;
  const periodos = await kvGet('periodos', []);
  periodos.push({ id: 'p' + Date.now(), nombre, inicio, fin });
  await kvSet('periodos', periodos);
  await pintarAdmin();
}
async function agregarUsuario() {
  const usuario = document.getElementById('nu-usuario').value.trim();
  const nombre = document.getElementById('nu-nombre').value.trim();
  const clave = document.getElementById('nu-clave').value;
  const rol = document.getElementById('nu-rol').value;
  if (!usuario || !nombre || !clave) return;
  const usuarios = await kvGet('usuarios', []);
  usuarios.push({ usuario, nombre, rol, hash: await sha256(clave) });
  await kvSet('usuarios', usuarios);
  await pintarAdmin();
}

/* ------------------------------ Sincronización ------------------------------ */
async function intentarSincronizar(mostrarMensaje) {
  const config = await kvGet('config', { urlBackend: '' });
  const $msg = document.getElementById('msg-sync');
  if (!config.urlBackend) {
    if (mostrarMensaje && $msg) $msg.textContent = 'Primero guarda la URL de Apps Script.';
    return;
  }
  if (!navigator.onLine) {
    if (mostrarMensaje && $msg) $msg.textContent = 'Sin conexión, se reintentará automáticamente.';
    return;
  }
  const cola = await kvGet('cola_sync', []);
  try {
    if (cola.length) {
      const resp = await fetch(config.urlBackend, {
        method: 'POST',
        body: JSON.stringify({ accion: 'subir', registros: cola }),
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }
      });
      if (resp.ok) await kvSet('cola_sync', []);
    }
    // Baja datos maestros (cursos, materias, horario, estudiantes, usuarios) del Sheet
    const respDatos = await fetch(config.urlBackend + '?accion=descargar');
    if (respDatos.ok) {
      const datos = await respDatos.json();
      if (datos.cursos) await kvSet('cursos', datos.cursos);
      if (datos.materias) await kvSet('materias', datos.materias);
      if (datos.horario) await kvSet('horario', datos.horario);
      if (datos.estudiantes) await kvSet('estudiantes', datos.estudiantes);
      if (datos.usuarios) await kvSet('usuarios', datos.usuarios);
    }
    if (mostrarMensaje && $msg) $msg.textContent = '✅ Sincronizado correctamente.';
    if (VISTA_ACTUAL === 'admin') await pintarAdmin();
  } catch (err) {
    if (mostrarMensaje && $msg) $msg.textContent = '⚠️ No se pudo sincronizar (revisa la URL o la conexión).';
  }
}

/* --------------------------------- Render general --------------------------------- */
async function render() {
  actualizarEstadoConexion();
  if (!SESION) { await vistaLogin(); return; }
  $tabs.classList.remove('oculto');
  marcarTabActiva();
  if (VISTA_ACTUAL === 'tomar') await vistaTomar();
  else if (VISTA_ACTUAL === 'informes') await vistaInformes();
  else if (VISTA_ACTUAL === 'admin') await vistaAdmin();
}

async function iniciar() {
  await sembrarSiVacio();
  SESION = await kvGet('sesion', null);
  render();
  intentarSincronizar(); // sync silenciosa al abrir si hay internet

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
iniciar();
