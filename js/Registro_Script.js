/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Registro_Script.html
ESPEJO GITHUB:   github/js/Registro_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Pantalla del TV sin registrar: SOLO LECTURA — muestra el token grande, la hora viva con segundos y el nombre de la app; el registro lo hace el técnico desde el admin con ese token. El refresco de 60 s del Core detecta el registro y monta la programación.
VERSIÓN:         1.1
DEPENDENCIAS:    Core_CSS.html (estilos del registro), index.html (Pages: define window.BANNERTV_DATA_URL y carga este espejo), backend resolverPorToken() por JSONP
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var CLAVE_TOKEN = 'bannertv_token';
  var relojTimer = null;

  // ── TOKEN del TV: se genera UNA vez y vive en el localStorage del
  //    navegador del TV (sobrevive reinicios; solo se pierde si borran
  //    los datos del navegador y se vuelve a registrar desde el admin)
  function token() {
    var t = '';
    try { t = localStorage.getItem(CLAVE_TOKEN) || ''; } catch (e) {}
    if (!t) {
      t = 'tv-' + Date.now().toString(36) + '-' +
        Math.random().toString(36).slice(2, 10) +
        Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(CLAVE_TOKEN, t); } catch (e) {}
    }
    return t;
  }

  function tokenCorto() {
    return token().slice(-6).toUpperCase();
  }

  // ── Pantalla del TV sin registrar: los 3 datos en tamaño grande
  //    (app, hora viva con segundos, token) y la instrucción. Sin
  //    formulario: el registro vive en el admin — el TV es SOLO
  //    LECTURA y su refresco de 60 s detecta el registro solo.
  function iniciar() {
    var vieja = document.getElementById('registro');
    if (vieja) return;   // ya está pintada; el reloj sigue corriendo

    var caja = document.createElement('div');
    caja.id = 'registro';

    var app = document.createElement('div');
    app.className = 'registro-app';
    app.textContent = 'BannerTv';
    caja.appendChild(app);

    var reloj = document.createElement('div');
    reloj.className = 'registro-hora';
    reloj.id = 'registro-hora';
    caja.appendChild(reloj);

    var tokenNodo = document.createElement('div');
    tokenNodo.className = 'registro-token';
    tokenNodo.textContent = tokenCorto();
    tokenNodo.title = token();
    caja.appendChild(tokenNodo);

    var ayuda = document.createElement('div');
    ayuda.className = 'registro-ayuda';
    ayuda.textContent = 'Registra este TV desde el panel admin con el token en pantalla.';
    caja.appendChild(ayuda);

    document.body.appendChild(caja);

    function tic() {
      var nodo = document.getElementById('registro-hora');
      if (!nodo) { clearInterval(relojTimer); return; }
      var ahora = new Date();
      var dos = function (n) { return (n < 10 ? '0' : '') + n; };
      nodo.textContent = dos(ahora.getHours()) + ':' + dos(ahora.getMinutes()) +
        ':' + dos(ahora.getSeconds());
    }
    tic();
    relojTimer = setInterval(tic, 1000);
  }

  window.BannerTvRegistro = { token: token, tokenCorto: tokenCorto, iniciar: iniciar };
})();
