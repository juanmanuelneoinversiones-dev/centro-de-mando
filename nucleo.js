/**
 * Sitio del centro de mando · páginas del núcleo: entrada, Inicio con el menú de áreas, obras, actividad,
 * Mi usuario y administración (usuarios y permisos, áreas, obras, copias, importación de Personal).
 * Sin datos guardados en el navegador salvo la sesión. Todo el texto que viene del servidor se pone con textContent.
 */
(function () {
  var C = Conexion;
  var estado = { yo: null, adm: null, obras: null };

  // ---------- Utilidades de pantalla ----------
  function $(id) { return document.getElementById(id); }
  /** h('tag.clase', {atributos}, hijos...) — los textos se ponen como texto, nunca como HTML. */
  function h(sel, attrs) {
    var p = sel.split('.'), el = document.createElement(p[0] || 'div');
    if (p.length > 1) el.className = p.slice(1).join(' ');
    var hijos = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { hijos.unshift(attrs); attrs = null; }
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function poner(lista) {
      lista.forEach(function (x) {
        if (x === null || x === undefined || x === false) return;
        if (Array.isArray(x)) poner(x);
        else el.appendChild(x.nodeType ? x : document.createTextNode(String(x)));
      });
    })(hijos);
    return el;
  }
  function vaciar(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  /** Mensaje arriba de la pantalla; si es un error y quedó fuera de la vista, se sube hasta él. */
  function mensaje(cont, texto, tipo) {
    vaciar(cont);
    if (!texto) return;
    cont.appendChild(h('div.mensaje.' + (tipo || 'error'), { role: tipo === 'ok' ? 'status' : 'alert' }, texto));
    if (cont.getBoundingClientRect().top < 70) window.scrollTo({ top: Math.max(0, window.scrollY + cont.getBoundingClientRect().top - 90), behavior: 'smooth' });
  }
  function campo(rotulo, control, ayuda) {
    if (!control.id) control.id = 'c' + Math.random().toString(36).slice(2, 9);
    return h('div.campo', h('label', { for: control.id }, rotulo), control, ayuda ? h('span.ayuda', ayuda) : null);
  }
  function seleccion(opciones, valor) {
    return h('select', null, Object.keys(opciones).map(function (k) { return h('option', { value: k, selected: k === valor ? 'selected' : null }, opciones[k]); }));
  }
  function ocupado(boton, promesa) {
    boton.disabled = true;
    return promesa.then(function (r) { boton.disabled = false; return r; }, function (e) { boton.disabled = false; throw e; });
  }
  function guardadas(n) { return n + (n === 1 ? ' guardada' : ' guardadas'); }
  function fechaCorta(t) { return t ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) + ' ' + t.slice(11, 16) : ''; }
  var NOMBRES_AREA = { nucleo: 'Núcleo' };
  function nombreArea(id) { return NOMBRES_AREA[id] || id; }

  // ---------- Entrada ----------
  function pantallaEntrada(aviso, tipo) {
    $('pantalla-app').hidden = true;
    $('pantalla-entrada').hidden = false;
    mensaje($('entrada-mensaje'), aviso || '', tipo);
    var sel = vaciar($('entrada-nombre'));
    sel.appendChild(h('option', { value: '' }, 'Cargando…'));
    C.entrada().then(function (r) {
      vaciar(sel);
      sel.appendChild(h('option', { value: '' }, 'Elegí tu nombre'));
      r.usuarios.forEach(function (u) { sel.appendChild(h('option', { value: u.id, 'data-con-clave': u.conClave ? '1' : '0' }, u.nombre)); });
      actualizarAyudaEntrada();
    }).catch(function (e) { vaciar(sel); mensaje($('entrada-mensaje'), e.message); });
    $('entrada-clave').value = '';
  }
  function actualizarAyudaEntrada() {
    var o = $('entrada-nombre').selectedOptions[0];
    $('entrada-ayuda').textContent = o && o.getAttribute('data-con-clave') === '0'
      ? 'Primera vez: elegí tu contraseña (al menos 8 caracteres, con mayúscula, minúscula, número y un carácter especial).' : '';
  }
  $('entrada-nombre').addEventListener('change', actualizarAyudaEntrada);
  $('form-entrada').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var id = $('entrada-nombre').value, clave = $('entrada-clave').value;
    if (!id) { mensaje($('entrada-mensaje'), 'Elegí tu nombre.'); return; }
    mensaje($('entrada-mensaje'), '');
    ocupado($('entrada-boton'), C.entrar(id, clave)).then(function (r) {
      $('entrada-clave').value = '';
      iniciar(r.cambiar ? 'mi-usuario' : null);
    }).catch(function (e) { mensaje($('entrada-mensaje'), e.message); });
  });
  C.alPerderSesion(function (m) { pantallaEntrada(m); });

  $('boton-salir').addEventListener('click', function () { C.salir(); estado = { yo: null, adm: null, obras: null }; pantallaEntrada('Saliste del centro de mando.', 'ok'); });

  // ---------- Marco y menú ----------
  var SECCIONES = [
    { id: 'inicio', nombre: 'Inicio', pantalla: inicio },
    { id: 'obras', nombre: 'Obras', pantalla: obras },
    { id: 'actividad', nombre: 'Actividad', pantalla: actividad },
    { id: 'mi-usuario', nombre: 'Mi usuario', pantalla: miUsuario },
    { id: 'usuarios', nombre: 'Usuarios y permisos', pantalla: usuarios, admin: true },
    { id: 'areas', nombre: 'Áreas', pantalla: areas, admin: true },
    { id: 'copias', nombre: 'Copias de seguridad', pantalla: copias, admin: true },
    { id: 'importar', nombre: 'Importar de Personal', pantalla: importar, admin: true }
  ];

  function iniciar(irA) {
    if (!C.sesion()) { pantallaEntrada(); return; }
    C.llamar('yo').then(function (yo) {
      estado.yo = yo;
      $('pantalla-entrada').hidden = true;
      $('pantalla-app').hidden = false;
      $('quien').textContent = yo.nombre + ' · ' + { administrador: 'Administración', direccion: 'Dirección', usuario: 'Usuario' }[yo.rol];
      armarLateral();
      if (irA) location.hash = irA;
      mostrar();
    }).catch(function (e) { if (!e.sesion) pantallaEntrada(e.message); });
  }

  function armarLateral() {
    var nav = vaciar($('lateral')), esAdmin = estado.yo.rol === 'administrador';
    SECCIONES.forEach(function (s, i) {
      if (s.admin && !esAdmin) return;
      if (s.admin && !SECCIONES[i - 1].admin) nav.appendChild(h('div.rotulo', 'Administración'));
      nav.appendChild(h('a', { href: '#' + s.id, 'data-seccion': s.id }, s.nombre));
    });
  }

  function mostrar() {
    if (!estado.yo) return;
    var id = (location.hash || '#inicio').slice(1);
    var s = SECCIONES.filter(function (x) { return x.id === id && (!x.admin || estado.yo.rol === 'administrador'); })[0] || SECCIONES[0];
    if (estado.yo.requiereCambio && s.id !== 'mi-usuario') s = SECCIONES.filter(function (x) { return x.id === 'mi-usuario'; })[0];
    Array.prototype.forEach.call(document.querySelectorAll('#lateral a'), function (a) { a.classList.toggle('activo', a.getAttribute('data-seccion') === s.id); });
    var cont = vaciar($('contenido'));
    document.title = s.nombre + ' · Centro de mando · NEO';
    s.pantalla(cont);
  }
  window.addEventListener('hashchange', mostrar);

  function encabezado(titulo, bajada, acciones) {
    return h('div.encabezado', h('div', h('h1', titulo), bajada ? h('p.sutil', bajada) : null), acciones || null);
  }
  function cargando(cont) { cont.appendChild(h('p.sutil', 'Cargando…')); }
  function fallo(cont, e) { mensaje(cont, e.message); }

  // ---------- Inicio ----------
  function inicio(cont) {
    var yo = estado.yo;
    cont.appendChild(encabezado('Hola, ' + yo.nombre.split(' ')[0], 'Elegí un área para trabajar.'));
    var t = h('div.tarjeta', h('h2', 'Áreas'));
    if (!yo.menu.length) t.appendChild(h('p.sutil', 'Todavía no tenés áreas habilitadas. Pedile al administrador que te dé permiso en el área que necesitás.'));
    else t.appendChild(h('div.grilla-areas', yo.menu.map(function (a) {
      var externo = /^https:/.test(a.enlace);
      return h('a.area', { href: a.enlace || '#inicio', target: externo ? '_blank' : null, rel: externo ? 'noopener' : null },
        h('b', a.nombre),
        h('span', 'Tu rol: ' + a.rol.replace(/_/g, ' ') + (a.obras === 'todas' ? ' · todas las obras' : ' · ' + a.obras.length + ' obra(s)')),
        a.estado === 'en_prueba' ? h('div', { style: 'margin-top:8px' }, h('span.etiqueta.atencion', 'En prueba: solo administración')) : null,
        avisoServidor(a));
    })));
    cont.appendChild(t);
    if (yo.copias) {
      cont.appendChild(h('div.tarjeta', h('h2', 'Copias de seguridad del núcleo'),
        h('p', yo.copias.ultima ? 'Última copia: ' + yo.copias.ultima + ' · ' + guardadas(yo.copias.cantidad) + '.' : 'Todavía no hay copias.'),
        h('a.btn', { href: '#copias' }, 'Ver copias')));
    }
  }

  /** En Inicio, solo para la administración: «El servidor no responde» en la tarjeta del área (respuesta 4 de Juanma). */
  function avisoServidor(a) {
    if (estado.yo.rol !== 'administrador' || !a.servidor || !window.EstadoServidor) return null;
    var e = EstadoServidor.estado({ estado: a.estado, direccion_exec: 'https://', conClave: true, servidor: a.servidor });
    if (e.clave !== 'no_responde') return null;
    return h('div.aviso-servidor', h('span.etiqueta.atencion', 'El servidor no responde'), h('span', 'Revisado ' + e.debajo + '. Detalle en Administración → Áreas.'));
  }

  // ---------- Obras ----------
  function obras(cont) {
    var esAdmin = estado.yo.rol === 'administrador';
    var nueva = esAdmin ? h('button.btn.primario', { type: 'button', onclick: function () { editarObra(cont, null); } }, 'Nueva obra') : null;
    cont.appendChild(encabezado('Obras', 'Lista única de la empresa. Los alias sirven para buscar y para reconocer una obra que llega con otro nombre.', nueva));
    var msg = h('div'), buscar = h('input', { type: 'search', placeholder: 'Buscar por nombre, alias o dirección' });
    var tabla = h('div');
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta', campo('Buscar', buscar), tabla));
    cargando(tabla);
    var pedido = esAdmin ? cargarAdmin().then(function (a) { return a.obras; }) : C.llamar('obras');
    pedido.then(function (lista) {
      estado.obras = lista;
      var pintar = function () {
        var k = normal(buscar.value);
        var filas = lista.filter(function (o) { return !k || [o.nombre, o.direccion].concat(o.alias).some(function (t) { return normal(t).indexOf(k) >= 0; }); });
        vaciar(tabla).appendChild(filas.length ? h('table', h('thead', h('tr', h('th', 'Obra'), h('th', 'Estado'), h('th', 'Alias'), h('th', 'Dirección'), h('th', 'Vínculos'))),
          h('tbody', filas.map(function (o) {
            return h('tr' + (esAdmin ? '.clic' : ''), { onclick: esAdmin ? function () { editarObra(cont, o); } : null },
              h('td', h('b', o.nombre)), h('td', etiquetaObra(o.estado)), h('td', o.alias.join(' · ')), h('td', o.direccion),
              h('td.sutil', o.vinculos.map(function (v) { return v.area + ' ' + v.id_en_el_area; }).join(' · ')));
          }))) : h('p.sutil', lista.length ? 'Ninguna obra coincide.' : 'Todavía no hay obras cargadas.'));
      };
      buscar.addEventListener('input', pintar);
      pintar();
    }).catch(function (e) { fallo(msg, e); vaciar(tabla); });
  }
  function normal(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function etiquetaObra(e) {
    var n = { por_comenzar: 'Por comenzar', en_curso: 'En curso', terminada: 'Terminada', archivada: 'Archivada' }[e] || e;
    return h('span.etiqueta' + (e === 'en_curso' ? '.ok' : ''), n);
  }

  function editarObra(cont, o) {
    var adm = estado.adm;
    vaciar(cont);
    cont.appendChild(encabezado(o ? 'Obra: ' + o.nombre : 'Nueva obra', 'El nombre es el que ve la dirección. El vínculo con cada área es por su identificador, no por el nombre.'));
    var msg = h('div');
    var nombre = h('input', { type: 'text', value: o ? o.nombre : '', maxlength: 120 });
    var direccion = h('input', { type: 'text', value: o ? o.direccion : '', maxlength: 160 });
    var est = seleccion(adm.estadosObra, o ? o.estado : 'por_comenzar');
    var alias = h('textarea', { placeholder: 'Uno por renglón' }, o ? o.alias.join('\n') : '');
    var obs = h('textarea', null, o ? o.observaciones : '');
    var areasSel = adm.areas.reduce(function (m, a) { m[a.id] = a.nombre; return m; }, {});
    var vinculos = h('div');
    var agregarVinculo = function (v) {
      var a = seleccion(Object.assign({ '': 'Área…' }, areasSel), v ? v.area : ''), id = h('input', { type: 'text', value: v ? v.id_en_el_area : '', placeholder: 'Identificador en el área' });
      var fila = h('div.acciones', { style: 'margin-bottom:8px' }, a, id, h('button.btn-quitar', { type: 'button', 'aria-label': 'Quitar vínculo', onclick: function () { fila.remove(); } }, '✕'));
      fila._leer = function () { return { area: a.value, id_en_el_area: id.value }; };
      vinculos.appendChild(fila);
    };
    (o ? o.vinculos : []).forEach(agregarVinculo);
    var guardar = h('button.btn.primario', { type: 'button' }, 'Guardar');
    guardar.addEventListener('click', function () {
      var d = { id: o ? o.id : 0, nombre: nombre.value, direccion: direccion.value, estado: est.value, observaciones: obs.value,
        alias: alias.value.split('\n'), vinculos: Array.prototype.map.call(vinculos.children, function (f) { return f._leer(); }) };
      ocupado(guardar, C.llamar('guardarObra', d)).then(function () { estado.adm = null; location.hash = 'obras'; mostrar(); })
        .catch(function (e) { mensaje(msg, e.message); });
    });
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta',
      h('div.fila', campo('Nombre', nombre), campo('Estado', est)),
      campo('Dirección', direccion),
      campo('Alias', alias, 'Otros nombres con que se la conoce (por ejemplo, el de las planillas de Personal).'),
      h('h3', 'Vínculos con las áreas'), vinculos,
      adm.areas.length ? h('button.btn', { type: 'button', onclick: function () { agregarVinculo(null); } }, 'Agregar vínculo') : h('p.sutil', 'Registrá un área para poder vincularla.'),
      h('div', { style: 'height:14px' }),
      campo('Observaciones', obs),
      h('div.acciones', guardar, h('a.btn', { href: '#obras', onclick: function () { setTimeout(mostrar); } }, 'Cancelar'))));
  }

  // ---------- Actividad ----------
  function actividad(cont) {
    var esAdmin = estado.yo.rol === 'administrador';
    cont.appendChild(encabezado('Actividad', esAdmin ? 'Toda la empresa: una línea resumida por cambio. El detalle queda en la auditoría de cada área.' : 'Lo que pasó en tus obras.'));
    var msg = h('div'), tabla = h('div');
    var opcionesArea = { '': 'Todas' };
    if (esAdmin) opcionesArea.nucleo = 'Núcleo';
    estado.yo.menu.forEach(function (m) { opcionesArea[m.id] = m.nombre; NOMBRES_AREA[m.id] = m.nombre; });
    var area = seleccion(opcionesArea, ''), desde = h('input', { type: 'date' }), hasta = h('input', { type: 'date' });
    var obra = h('select', null, h('option', { value: '' }, 'Todas'));
    var buscar = h('button.btn.primario', { type: 'button' }, 'Filtrar');
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta', h('div.fila', campo('Área', area), campo('Obra', obra), campo('Desde', desde), campo('Hasta', hasta)), buscar));
    cont.appendChild(h('div.tarjeta', tabla));
    var nombresObra = {};
    (esAdmin ? cargarAdmin().then(function (a) { return a.obras; }) : C.llamar('obras')).then(function (l) {
      l.forEach(function (o) { nombresObra[o.id] = o.nombre; obra.appendChild(h('option', { value: o.id }, o.nombre)); });
      if (esAdmin) estado.adm.areas.forEach(function (x) { NOMBRES_AREA[x.id] = x.nombre; if (!opcionesArea[x.id]) area.appendChild(h('option', { value: x.id }, x.nombre)); });
      cargar();
    }).catch(function (e) { fallo(msg, e); });
    function cargar() {
      vaciar(tabla); cargando(tabla);
      ocupado(buscar, C.llamar('actividad', { area: area.value, obra_id: Number(obra.value) || 0, desde: desde.value, hasta: hasta.value })).then(function (l) {
        vaciar(tabla).appendChild(l.length ? h('table', h('thead', h('tr', h('th', 'Cuándo'), h('th', 'Quién'), h('th', 'Área'), h('th', 'Obra'), h('th', 'Qué'))),
          h('tbody', l.map(function (x) {
            return h('tr', h('td.num', fechaCorta(x.fecha)), h('td', x.quien), h('td', nombreArea(x.area)), h('td', x.obra_id ? (nombresObra[x.obra_id] || 'Obra ' + x.obra_id) : ''), h('td', x.resumen));
          }))) : h('p.sutil', 'No hay actividad con esos filtros.'));
      }).catch(function (e) { vaciar(tabla); fallo(msg, e); });
    }
    buscar.addEventListener('click', cargar);
  }

  // ---------- Mi usuario ----------
  function miUsuario(cont) {
    var yo = estado.yo;
    cont.appendChild(encabezado('Mi usuario', yo.nombre));
    var msg = h('div');
    if (yo.requiereCambio) mensaje(msg, 'Antes de seguir, cambiá la contraseña que te dieron por una tuya.');
    var actual = h('input', { type: 'password', autocomplete: 'current-password' }), nueva = h('input', { type: 'password', autocomplete: 'new-password' }), otra = h('input', { type: 'password', autocomplete: 'new-password' });
    var boton = h('button.btn.primario', { type: 'button' }, 'Cambiar mi contraseña');
    boton.addEventListener('click', function () {
      if (nueva.value !== otra.value) { mensaje(msg, 'La contraseña nueva y su repetición no coinciden.'); return; }
      ocupado(boton, C.llamar('cambiarClave', actual.value, nueva.value)).then(function (r) {
        C.guardarSesion(r.sesion);
        actual.value = nueva.value = otra.value = '';
        return C.llamar('yo').then(function (yo2) { estado.yo = yo2; mensaje(msg, 'Listo: tu contraseña cambió. En las otras PC donde habías entrado te la van a volver a pedir.', 'ok'); });
      }).catch(function (e) { mensaje(msg, e.message); });
    });
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta', h('h2', 'Cambiar mi contraseña'),
      campo('Contraseña actual', actual), campo('Contraseña nueva', nueva, 'Al menos 8 caracteres, con mayúscula, minúscula, número y un carácter especial (por ejemplo ! ? # $ % & *).'),
      campo('Repetí la contraseña nueva', otra), boton));
  }

  // ---------- Administración ----------
  function cargarAdmin() {
    if (estado.adm) return Promise.resolve(estado.adm);
    return C.llamar('administracion').then(function (a) { estado.adm = a; return a; });
  }

  function usuarios(cont) {
    var nuevo = h('button.btn.primario', { type: 'button', onclick: function () { editarUsuario(cont, null); } }, 'Agregar usuario');
    cont.appendChild(encabezado('Usuarios y permisos', 'Un rol en el núcleo y uno por área, cada uno con sus obras. Los usuarios no se borran: se les quita el acceso.', nuevo));
    var msg = h('div'), tabla = h('div.tarjeta');
    cont.appendChild(msg); cont.appendChild(tabla); cargando(tabla);
    estado.adm = null;
    cargarAdmin().then(function (a) {
      vaciar(tabla).appendChild(h('table', h('thead', h('tr', h('th', 'Nombre'), h('th', 'Correo'), h('th', 'Estado'), h('th', 'Núcleo'), h('th', 'Áreas'))),
        h('tbody', a.usuarios.map(function (u) {
          var n = u.permisos.filter(function (p) { return p.area === 'nucleo'; })[0];
          return h('tr.clic', { onclick: function () { editarUsuario(cont, u); } },
            h('td', h('b', u.nombre)), h('td.sutil', u.correo),
            h('td', u.bloqueado ? h('span.etiqueta.atencion', 'Bloqueado') : u.estado === 'activo' ? h('span.etiqueta.ok', 'Activo') : h('span.etiqueta', 'Sin acceso'),
              !u.conClave ? h('span.etiqueta', { style: 'margin-left:6px' }, 'Sin contraseña') : null),
            h('td', n ? a.rolesNucleo[n.rol] : 'Usuario'),
            h('td', u.permisos.filter(function (p) { return p.area !== 'nucleo'; }).map(function (p) {
              var area = a.areas.filter(function (x) { return x.id === p.area; })[0];
              return (area ? area.nombre : p.area) + ': ' + p.rol.replace(/_/g, ' ');
            }).join(' · ')));
        }))));
    }).catch(function (e) { vaciar(tabla); fallo(msg, e); });
  }

  function editarUsuario(cont, u) {
    var a = estado.adm;
    vaciar(cont);
    cont.appendChild(encabezado(u ? u.nombre : 'Agregar usuario', u ? 'El correo identifica a la persona en la actividad de todas las áreas: no se cambia.' : 'El correo identifica a la persona; no se muestra al entrar.'));
    var msg = h('div');
    var correo = h('input', { type: 'email', value: u ? u.correo : '', disabled: u ? true : null });
    var nombre = h('input', { type: 'text', value: u ? u.nombre : '', maxlength: 80 });
    var est = seleccion(a.estadosUsuario, u ? u.estado : 'activo');
    var clave = h('input', { type: 'password', autocomplete: 'new-password' });
    var requiere = h('input', { type: 'checkbox', checked: true });
    var pn = u && u.permisos.filter(function (p) { return p.area === 'nucleo'; })[0];
    var rolN = seleccion(a.rolesNucleo, pn ? pn.rol : 'usuario');
    var filasArea = a.areas.map(function (ar) {
      var p = u && u.permisos.filter(function (x) { return x.area === ar.id; })[0];
      var roles = { '': 'Sin acceso' };
      ar.roles.split(',').forEach(function (r) { roles[r] = r.replace(/_/g, ' '); });
      var rol = seleccion(roles, p ? p.rol : '');
      var todas = h('input', { type: 'checkbox', checked: !p || !p.obras || p.obras === 'todas' });
      var elegidas = p && p.obras && p.obras !== 'todas' ? p.obras.split(',').map(Number) : [];
      var cajas = a.obras.map(function (o) { var c = h('input', { type: 'checkbox', value: o.id, checked: elegidas.indexOf(o.id) >= 0 }); return h('label.casilla', c, o.nombre); });
      var lista = h('div', { style: 'margin-top:6px' }, cajas.length ? cajas : h('span.sutil', 'No hay obras cargadas.'));
      var sinc = function () { lista.hidden = todas.checked || !rol.value; todas.parentNode.hidden = !rol.value; };
      var bloque = h('div', { style: 'padding:12px 0;border-top:1px solid var(--linea)' },
        h('div.fila', campo(ar.nombre + (ar.estado !== 'activa' ? ' (' + a.estadosArea[ar.estado].toLowerCase() + ')' : ''), rol)),
        h('label.casilla', todas, 'Todas las obras'), lista);
      rol.addEventListener('change', sinc); todas.addEventListener('change', sinc); setTimeout(sinc);
      bloque._leer = function () {
        if (!rol.value) return null;
        return { area: ar.id, rol: rol.value, obras: todas.checked ? 'todas' : cajas.map(function (l) { return l.firstChild; }).filter(function (c) { return c.checked; }).map(function (c) { return Number(c.value); }) };
      };
      return bloque;
    });
    var guardar = h('button.btn.primario', { type: 'button' }, 'Guardar');
    guardar.addEventListener('click', function () {
      var permisos = [{ area: 'nucleo', rol: rolN.value }].concat(filasArea.map(function (b) { return b._leer(); }).filter(Boolean));
      var d = { nuevo: !u, correo: u ? u.correo : correo.value, nombre: nombre.value, estado: est.value, clave: clave.value, requiere_cambio: requiere.checked, permisos: permisos };
      ocupado(guardar, C.llamar('guardarUsuario', d)).then(function () { location.hash = 'usuarios'; mostrar(); })
        .catch(function (e) { mensaje(msg, e.message); window.scrollTo(0, 0); });
    });
    cont.appendChild(msg);
    if (u && u.bloqueado) mensaje(msg, 'Este usuario está bloqueado por intentos fallidos. Se desbloquea al ponerle una contraseña nueva.');
    cont.appendChild(h('div.tarjeta', h('h2', 'Datos'),
      h('div.fila', campo('Correo', correo), campo('Nombre', nombre, 'Es el que elige al entrar.'), campo('Estado', est)),
      h('div.fila', campo(u ? 'Contraseña nueva (vacía: sin cambios)' : 'Contraseña', clave, 'Al menos 8 caracteres, con mayúscula, minúscula, número y un carácter especial. Pasásela en mano.')),
      h('label.casilla', requiere, 'Que la cambie al entrar')));
    cont.appendChild(h('div.tarjeta', h('h2', 'Permisos'),
      h('div.fila', campo('Rol en el núcleo', rolN, 'Administración: usuarios, áreas, obras y copias. Dirección: todas las obras, sin editar. Usuario: lo que le den sus áreas.')),
      filasArea.length ? filasArea : h('p.sutil', 'Todavía no hay áreas registradas.')));
    cont.appendChild(h('div.acciones', guardar, h('a.btn', { href: '#usuarios', onclick: function () { setTimeout(mostrar); } }, 'Cancelar')));
  }

  function areas(cont) {
    var nueva = h('button.btn.primario', { type: 'button', onclick: function () { editarArea(cont, null); } }, 'Registrar área');
    cont.appendChild(encabezado('Áreas', 'Cada área es un proyecto propio, con su hoja y su clave. «En prueba»: solo la ve la administración.', nueva));
    var msg = h('div'), tabla = h('div.tarjeta');
    cont.appendChild(msg); cont.appendChild(tabla); cargando(tabla);
    estado.adm = null;
    cargarAdmin().then(function (a) {
      var ahora = new Date(), estados = a.areas.map(function (ar) { return EstadoServidor.estado(ar, ahora); });
      var viejo = estados.filter(function (e) { return e.clave === 'sin_dato'; })[0];
      if (viejo) mensaje(msg, viejo.avisoLista);
      vaciar(tabla).appendChild(a.areas.length ? h('div', h('table', h('thead', h('tr', h('th', 'Área'), h('th', 'Estado'), h('th', 'Servidor'), h('th', 'Enlace'), h('th', 'Roles'), h('th', 'Clave'))),
        h('tbody', a.areas.map(function (ar, i) {
          return h('tr.clic', { onclick: function () { editarArea(cont, ar); } }, h('td', h('b', ar.nombre), h('div.sutil', ar.id)),
            h('td', h('span.etiqueta' + (ar.estado === 'activa' ? '.ok' : ar.estado === 'en_prueba' ? '.atencion' : ''), a.estadosArea[ar.estado])),
            celdaServidor(estados[i]),
            h('td.sutil', ar.enlace), h('td', ar.roles.split(',').join(' · ')),
            h('td', ar.conClave ? 'Generada' : h('span.etiqueta.atencion', 'Falta')));
        }))), h('p.sutil.nota-tabla', 'El núcleo revisa los servidores cada 15 minutos. Tocá un área para ver el detalle.')) : h('p.sutil', 'Todavía no hay áreas registradas.'));
    }).catch(function (e) { vaciar(tabla); fallo(msg, e); });
  }

  function etiquetaServidor(e) {
    return e.color ? h('span.etiqueta' + (e.color === 'gris' ? '' : '.' + e.color), e.palabra) : h('span.sutil', e.palabra);
  }
  function celdaServidor(e) { return h('td.servidor', etiquetaServidor(e), e.debajo ? h('div.sutil', e.debajo) : null); }
  function tarjetaServidor(ar) {
    var e = EstadoServidor.estado(ar);
    return h('div.tarjeta', h('h2', 'Servidor del área'),
      h('div.servidor-estado', etiquetaServidor(e), h('span', e.detalle)),
      e.pasos ? h('div', h('p', h('b', 'Qué revisar, en este orden:')), h('ol.pasos', e.pasos.map(function (t) { return h('li', t); }))) : null,
      h('p.sutil', e.consejo));
  }
  /** Botón que copia un texto y avisa: «✓ Copiada» 4 s; si el navegador no deja, marca el texto para Ctrl+C. */
  function botonCopiar(texto, rotulo, hecho, clase, alCopiar, marcar) {
    var b = h('button.btn' + (clase || ''), { type: 'button' }, rotulo);
    b.addEventListener('click', function () {
      var ok = function () {
        b.textContent = '✓ ' + hecho; b.classList.add('copiado');
        setTimeout(function () { b.textContent = rotulo; b.classList.remove('copiado'); }, 4000);
        if (alCopiar) alCopiar(true);
      };
      var mal = function () {
        if (marcar) { var r = document.createRange(); r.selectNodeContents(marcar); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }
        if (alCopiar) alCopiar(false);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, mal); else mal();
    });
    return b;
  }

  function editarArea(cont, ar) {
    var a = estado.adm;
    vaciar(cont);
    cont.appendChild(encabezado(ar ? 'Área: ' + ar.nombre : 'Registrar área', 'Los roles son los que acepta el área (sección 5.2 de la arquitectura).'));
    var msg = h('div');
    var id = h('input', { type: 'text', value: ar ? ar.id : '', disabled: ar ? true : null, placeholder: 'planificacion' });
    var nombre = h('input', { type: 'text', value: ar ? ar.nombre : '' });
    var est = seleccion(a.estadosArea, ar ? ar.estado : 'en_prueba');
    var orden = h('input', { type: 'number', value: ar ? ar.orden_menu : 1, min: 0 });
    var enlace = h('input', { type: 'text', value: ar ? ar.enlace : '', placeholder: 'planificacion/  o  https://…' });
    var exec = h('input', { type: 'text', value: ar ? ar.direccion_exec : '', placeholder: 'https://script.google.com/macros/s/…/exec' });
    var roles = h('input', { type: 'text', value: ar ? ar.roles : '', placeholder: 'planificacion, jefe_obra, compras, solo_lectura' });
    var guardar = h('button.btn.primario', { type: 'button' }, 'Guardar');
    var zonaClave = h('div');
    guardar.addEventListener('click', function () {
      var d = { nueva: !ar, id: ar ? ar.id : id.value, nombre: nombre.value, estado: est.value, orden_menu: orden.value, enlace: enlace.value, direccion_exec: exec.value, roles: roles.value };
      ocupado(guardar, C.llamar('guardarArea', d)).then(function () { location.hash = 'areas'; estado.adm = null; mostrar(); })
        .catch(function (e) { mensaje(msg, e.message); });
    });
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta', h('div.fila', campo('Identificador', id, 'Minúsculas, sin espacios. No se cambia.'), campo('Nombre', nombre), campo('Estado', est), campo('Orden en el menú', orden)),
      campo('Enlace de su página', enlace, 'Carpeta del sitio (por ejemplo «planificacion/») o una dirección https.'),
      campo('Dirección del servidor del área', exec, 'La dirección /exec de su aplicación web. Vacía mientras no exista.'),
      campo('Roles', roles, 'Separados por coma.'),
      h('div.acciones', guardar, h('a.btn', { href: '#areas', onclick: function () { setTimeout(mostrar); } }, 'Cancelar'))));
    if (ar) {
      var gen = h('button.btn', { type: 'button' }, ar.conClave ? 'Cambiar la clave' : 'Generar la clave');
      gen.addEventListener('click', function () {
        if (ar.conClave && !confirm('La clave nueva deja sin valor los pases emitidos y hay que ponerla en el área. ¿Seguir?')) return;
        ocupado(gen, C.llamar('claveArea', ar.id)).then(function (r) {
          var copiada = false, renglon = h('p.renglon-copia'), clave = h('div.clave-unica', r.clave), confirmar = h('div');
          var copiar = botonCopiar(r.clave, 'Copiar la clave', 'Copiada', '.primario', function (ok) {
            if (ok) { copiada = true; vaciar(confirmar); var d = new Date(); renglon.textContent = 'Copiada a las ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + '. Pegala en el área antes de salir de esta pantalla.'; }
            else renglon.textContent = 'No se pudo copiar sola: la clave quedó marcada, copiala con Ctrl+C.';
          }, clave);
          var ocultar = h('button.btn', { type: 'button' }, 'Listo, ocultar la clave');
          ocultar.addEventListener('click', function () {
            if (copiada) { vaciar(zonaClave); return; }
            vaciar(confirmar).appendChild(h('div.mensaje.error', { role: 'alert' }, h('b', 'Todavía no copiaste la clave.'), ' Si la ocultás, para volver a tenerla hay que generar otra.',
              h('div.acciones', { style: 'margin-top:10px' },
                h('button.btn', { type: 'button', onclick: function () { vaciar(zonaClave); } }, 'Ocultarla igual'),
                h('button.btn', { type: 'button', onclick: function () { vaciar(confirmar); } }, 'Volver'))));
          });
          vaciar(zonaClave).appendChild(h('div',
            h('div.mensaje.ok', { role: 'status' }, h('b', 'Clave nueva generada.'), ' Copiala ahora: no se vuelve a mostrar.'),
            h('div.clave-fila', clave, copiar), renglon,
            h('ol.pasos',
              h('li', 'Copiá la clave.'),
              h('li', 'En el editor del área: Configuración del proyecto → Propiedades del script → ', h('code', 'CLAVE_AREA'), ' ',
                botonCopiar('CLAVE_AREA', 'Copiar', 'Copiado', '.chico'), ' (si ya existe, reemplazá el valor) y guardá.'),
              h('li', 'En unos 15 minutos, «Servidor del área» de esta ficha tiene que decir «Responde».')),
            confirmar,
            h('div.acciones', { style: 'margin-top:10px' }, ocultar)));
          ar.conClave = true; estado.adm = null; gen.textContent = 'Cambiar la clave';
        }).catch(function (e) { mensaje(msg, e.message); });
      });
      var probar = h('button.btn', { type: 'button' }, 'Probar el pase');
      probar.addEventListener('click', function () {
        ocupado(probar, C.llamar('pase', ar.id)).then(function (r) {
          mensaje(msg, 'Pase emitido para ' + ar.nombre + '. Vence ' + new Date(r.vence).toLocaleString('es-AR', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '.', 'ok');
        }).catch(function (e) { mensaje(msg, e.message); });
      });
      cont.appendChild(tarjetaServidor(ar));
      cont.appendChild(h('div.tarjeta', h('h2', 'Clave del área'),
        h('p.sutil', 'El núcleo firma los pases de esta área con su clave propia; el área la guarda en sus propiedades del script, nunca en el código.'),
        h('div.acciones', gen, probar), zonaClave));
    }
  }

  function copias(cont) {
    var hacer = h('button.btn.primario', { type: 'button' }, 'Hacer copia ahora');
    cont.appendChild(encabezado('Copias de seguridad', 'Del núcleo: una por día a las 07:00; se guardan 30 diarias y la primera de cada mes de los últimos 12 meses.', hacer));
    var msg = h('div'), tabla = h('div.tarjeta');
    cont.appendChild(msg); cont.appendChild(tabla);
    function cargar() {
      vaciar(tabla); cargando(tabla);
      C.llamar('copias').then(function (r) {
        vaciar(tabla).appendChild(h('div', h('p', r.estado.ultima ? 'Última: ' + r.estado.ultima + ' · ' + guardadas(r.estado.cantidad) + '.' : 'Todavía no hay copias.'),
          r.lista.length ? h('table', h('thead', h('tr', h('th', 'Fecha'), h('th', 'Archivo'))), h('tbody', r.lista.map(function (c) { return h('tr', h('td.num', c.fecha), h('td.sutil', c.nombre)); }))) : null));
      }).catch(function (e) { vaciar(tabla); fallo(msg, e); });
    }
    hacer.addEventListener('click', function () {
      ocupado(hacer, C.llamar('copiaAhora')).then(function () { mensaje(msg, 'Copia hecha.', 'ok'); cargar(); }).catch(function (e) { mensaje(msg, e.message); });
    });
    cargar();
  }

  function importar(cont) {
    cont.appendChild(encabezado('Importar usuarios de Personal', 'Con la exportación de la pestaña «usuarios» de Personal (CSV: correo, nombre, rol, activo, pin). Primero se muestra el plan; nada se aplica sin confirmar.'));
    var msg = h('div'), plan = h('div');
    var archivo = h('input', { type: 'file', accept: '.csv,text/csv' });
    var texto = '';
    var analizar = h('button.btn.primario', { type: 'button', disabled: true }, 'Ver el plan');
    archivo.addEventListener('change', function () {
      var f = archivo.files[0];
      if (!f) return;
      var lector = new FileReader();
      lector.onload = function () { texto = String(lector.result || ''); analizar.disabled = false; vaciar(plan); };
      lector.readAsText(f, 'utf-8');
    });
    analizar.addEventListener('click', function () {
      ocupado(analizar, C.llamar('importarAnalizar', texto)).then(function (p) {
        var aplicar = h('button.btn.primario', { type: 'button', disabled: p.errores.length ? true : null }, 'Importar');
        aplicar.addEventListener('click', function () {
          if (!confirm('¿Importar? ' + p.resumen + '. Las personas que ya existen toman la contraseña de Personal y tienen que volver a entrar.')) return;
          ocupado(aplicar, C.llamar('importarAplicar', texto)).then(function (r) { texto = ''; archivo.value = ''; vaciar(plan); mensaje(msg, 'Importación hecha: ' + r.resumen + '.', 'ok'); estado.adm = null; })
            .catch(function (e) { mensaje(msg, e.message); });
        });
        vaciar(plan).appendChild(h('div.tarjeta', h('h2', 'Plan'), h('p', p.resumen + '.'),
          p.errores.length ? h('div', h('h3', 'Filas con errores (corregilas en la exportación)'), h('ul', p.errores.map(function (e) { return h('li', 'Fila ' + e.fila + ': ' + e.motivo); }))) : null,
          p.nuevos.length ? h('div', h('h3', 'Nuevos'), h('ul', p.nuevos.map(function (x) { return h('li', x.nombre + ' · Personal: ' + x.rolPersonal + (x.estado === 'activo' ? '' : ' · sin acceso') + (x.conClave ? '' : ' · sin contraseña')); }))) : null,
          p.actualizados.length ? h('div', h('h3', 'Actualizados'), h('ul', p.actualizados.map(function (x) { return h('li', x.nombre + (x.cambiaClave ? ' · toma la contraseña de Personal' : '') + (x.cambiaRol ? ' · Personal: ' + x.rolPersonal : '')); }))) : null,
          aplicar));
      }).catch(function (e) { mensaje(msg, e.message); });
    });
    cont.appendChild(msg);
    cont.appendChild(h('div.tarjeta', campo('Exportación de Personal (CSV)', archivo, 'El archivo no se guarda en el navegador: se manda al núcleo solo para armar el plan y para importar.'), analizar));
    cont.appendChild(plan);
  }

  iniciar();
})();
