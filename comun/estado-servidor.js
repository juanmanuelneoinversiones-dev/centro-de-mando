/**
 * Estado del servidor de un área, para la administración (mejora 2 de la prueba, aprobada por Juanma el 18.12.2026).
 * El núcleo revisa cada 15 minutos el servidor de cada área y guarda {ok, fecha, ms, pendientes, error} (`ESTADO_AREA:<id>`);
 * esto lo convierte en palabra, color y textos. Sin DOM: lo usan la página del núcleo y las pruebas de Node.
 * `fecha` es la hora del núcleo, 'aaaa-mm-ddThh:mm:ss' sin zona; se compara con la hora de la PC (las dos en Argentina).
 */
(function (raiz) {
  var LIMITE_MIN = 40;   // más de dos revisiones salteadas → «Sin dato reciente» (respuesta 2 de Juanma)
  var CADA_MIN = 15;

  function aFecha(t) {
    var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(t || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
  }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function hora(d) { return dos(d.getHours()) + ':' + dos(d.getMinutes()); }
  function mismoDia(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  /** «hoy 10:45», «ayer 10:45» o «16/12 10:45». */
  function cuando(d, ahora) {
    var ayer = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1);
    if (mismoDia(d, ahora)) return 'hoy ' + hora(d);
    if (mismoDia(d, ayer)) return 'ayer ' + hora(d);
    return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + ' ' + hora(d);
  }
  function hace(min) {
    if (min < 1) return 'recién';
    if (min < 60) return 'hace ' + min + ' min';
    var h = Math.floor(min / 60);
    return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
  }
  function segundos(ms) { return (Math.round((Number(ms) || 0) / 100) / 10).toLocaleString('es-AR') + ' s'; }
  function motivo(error) {
    var e = String(error || '');
    return e === 'no responde' || !e ? 'no responde' : e;
  }

  /**
   * area: {estado, direccion_exec, conClave, servidor}; ahora: Date (por defecto, la hora de la PC).
   * Devuelve {clave, palabra, color, debajo, detalle, consejo, horaProxima} — clave: responde | no_responde |
   * sin_revisar | sin_dato | sin_servidor. color: ok | atencion | gris | ''.
   */
  function estado(area, ahora) {
    ahora = ahora || new Date();
    var s = area && area.servidor, exec = area && area.direccion_exec;
    if (!area || area.estado === 'retirada' || !String(exec || '').trim()) {
      return { clave: 'sin_servidor', palabra: '—', color: '', debajo: '', detalle: 'Esta área no tiene servidor propio.',
        consejo: 'Cuando tenga, poné su dirección /exec arriba y generá su clave: el núcleo empieza a revisarla sola.' };
    }
    if (!area.conClave || (s && !s.ok && s.error === 'sin clave')) {
      return { clave: 'sin_servidor', palabra: 'Sin servidor', color: '', debajo: 'falta la clave', detalle: 'Falta generar la clave del área.',
        consejo: 'Generala abajo, en «Clave del área», y pegala en las propiedades del script del área.' };
    }
    var f = s && aFecha(s.fecha);
    if (!f) {
      return { clave: 'sin_revisar', palabra: 'Sin revisar', color: 'gris', debajo: 'todavía no', detalle: 'Todavía no se revisó.',
        consejo: 'El núcleo revisa cada 15 minutos las áreas que tienen dirección y clave. Si pasaron más de 15 minutos desde que las cargaste, fijate en el editor del núcleo → Activadores que exista «revisarAreas».' };
    }
    var min = Math.max(0, Math.floor((ahora - f) / 60000)), c = cuando(f, ahora);
    var proxima = new Date(f.getTime() + CADA_MIN * 60000);
    if (min > LIMITE_MIN) {
      return { clave: 'sin_dato', palabra: 'Sin dato reciente', color: 'gris', debajo: c,
        detalle: 'Última revisión ' + c + ' · ' + (s.ok ? 'respondió' : 'no respondió') + '.',
        consejo: 'La revisión automática del núcleo no corre desde esa hora: no se sabe si el área responde ahora. En el editor del núcleo → Activadores, fijate que exista «revisarAreas» y si tiene errores.',
        avisoLista: 'La revisión automática de las áreas no corre desde ' + (/^(hoy|ayer) /.test(c) ? c.replace(' ', ' a las ') : 'el ' + c) + '. No se sabe si sus servidores responden. En el editor del núcleo → Activadores, fijate que exista «revisarAreas» y si tiene errores.' };
    }
    if (s.ok) {
      var n = Number(s.pendientes) || 0;
      return { clave: 'responde', palabra: 'Responde', color: 'ok', debajo: c + ' · ' + segundos(s.ms),
        detalle: 'Revisado ' + c + ' (' + hace(min) + ') · respondió en ' + segundos(s.ms) + ' · ' + (n ? n + (n === 1 ? ' envío' : ' envíos') + ' en cola' : 'sin envíos en cola') + '.',
        consejo: 'El núcleo lo revisa cada 15 minutos. No hay nada que hacer.' };
    }
    return { clave: 'no_responde', palabra: 'No responde', color: 'atencion', debajo: c,
      detalle: 'Revisado ' + c + ' (' + hace(min) + ') · motivo: ' + motivo(s.error) + '.',
      pasos: ['Que la dirección del servidor de arriba sea la /exec vigente del área.',
        'Que CLAVE_AREA, en las propiedades del script del área, sea la última clave generada acá. Si no estás seguro, generá otra y pegala.',
        'En el editor del área, «Ejecuciones»: si hay errores, anotá el mensaje.'],
      consejo: 'Si nada de eso cambió, puede ser una falla momentánea de Google: la próxima revisión es a las ' + hora(proxima) + '.' };
  }

  var api = { estado: estado, LIMITE_MIN: LIMITE_MIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.EstadoServidor = api;
})(this);
