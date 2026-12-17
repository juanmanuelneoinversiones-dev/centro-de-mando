/**
 * Conexión del navegador con el núcleo (pieza común: la usan el núcleo y, desde la etapa 2, las páginas de cada área).
 * fetch sin cookies a la dirección /exec (como Personal, D38): no importa qué cuentas de Google tenga abiertas el navegador.
 * La sesión del núcleo se guarda en este navegador 90 días. Los pases de área se piden al núcleo y se recuerdan
 * mientras valen, solo en la pestaña (sessionStorage).
 */
var Conexion = (function () {
  var VERSION = 1;
  var CLAVE = 'neo-cm-sesion';
  var alPerderSesion = null;

  function sesion() { try { return localStorage.getItem(CLAVE) || ''; } catch (e) { return ''; } }
  function guardarSesion(t) { try { if (t) localStorage.setItem(CLAVE, t); else localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ } }

  function pedir(cuerpo) {
    if (!window.URL_NUCLEO) return Promise.reject(new Error('Falta la dirección del núcleo en esta página.'));
    cuerpo.v = VERSION;
    return fetch(window.URL_NUCLEO, { method: 'POST', credentials: 'omit', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo) })
      .catch(function () { throw new Error('No hay conexión con el centro de mando. Revisá internet y probá de nuevo.'); })
      .then(function (res) {
        if (!res.ok) throw new Error('El centro de mando no respondió (error ' + res.status + '). Probá de nuevo en unos segundos.');
        return res.json().catch(function () { throw new Error('El centro de mando respondió algo inesperado. Probá de nuevo en unos segundos.'); });
      })
      .then(function (r) {
        if (r.error) {
          var e = new Error(r.error);
          if (r.sesion) { e.sesion = true; guardarSesion(''); if (alPerderSesion) alPerderSesion(r.error); }
          throw e;
        }
        return r.ok;
      });
  }

  function entrada() { return pedir({ fn: 'entrada' }); }
  function entrar(id, clave) { return pedir({ fn: 'entrar', args: [id, clave] }).then(function (r) { guardarSesion(r.sesion); return r; }); }
  function llamar(op) { return pedir({ fn: 'llamar', sesion: sesion(), op: op, args: Array.prototype.slice.call(arguments, 1) }); }
  function salir() { guardarSesion(''); try { sessionStorage.clear(); } catch (e) { /* nada */ } }

  /** Pase para un área: se reutiliza mientras le quede más de una hora. */
  function pase(area) {
    var k = 'neo-cm-pase:' + area, g = null;
    try { g = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { g = null; }
    if (g && g.vence - Date.now() > 36e5) return Promise.resolve(g);
    return llamar('pase', area).then(function (r) { try { sessionStorage.setItem(k, JSON.stringify(r)); } catch (e) { /* nada */ } return r; });
  }

  return { VERSION: VERSION, sesion: sesion, guardarSesion: guardarSesion, entrada: entrada, entrar: entrar, llamar: llamar, salir: salir, pase: pase,
    alPerderSesion: function (f) { alPerderSesion = f; } };
})();
