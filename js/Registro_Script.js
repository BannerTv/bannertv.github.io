/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Registro_Script.html
ESPEJO GITHUB:   github/js/Registro_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Pantalla del TV sin registrar: SOLO LECTURA — muestra el ICONO de BannerTv (GitHub) o el nombre de la app (modelo GAS), el token grande con el COLOR OFICIAL de la BD, la hora viva con segundos; botón «Crear acceso directo» (instalación PWA) cuando el navegador lo ofrece y pista de pantalla completa al primer toque. El registro lo hace el técnico desde el admin con ese token. El refresco de 60 s del Core detecta el registro y monta la programación.
VERSIÓN:         1.3
DEPENDENCIAS:    Core_CSS.html (estilos del registro), index.html (Pages: define window.BANNERTV_DATA_URL y carga este espejo), backend resolverPorToken() por JSONP
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var CLAVE_TOKEN = 'bannertv_token';
  var relojTimer = null;
  var instalacionLista = false;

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
  // ── COLOR OFICIAL (Setup.ROOTJSON.app.colorOficial): se aplica como
  //    variable ANTES de pintar la pantalla (sin parpadeo) y con
  //    respaldo en el CSS si la BD no trae nada.
  function colorOficial(setup) {
    var c = null;
    try {
      c = (setup && setup.app && setup.app.colorOficial) ? String(setup.app.colorOficial) : null;
    } catch (e) { c = null; }
    return c;
  }

  function iniciar(callback, setup) {
    var vieja = document.getElementById('registro');
    if (vieja) return;   // ya está pintada; el reloj sigue corriendo

    document.documentElement.style.setProperty(
      '--color-oficial',
      colorOficial(setup) || getComputedStyle(document.documentElement).getPropertyValue('--color-oficial') || 'hsl(217, 91%, 60%)'
    );

    var caja = document.createElement('div');
    caja.id = 'registro';

    // ── IDENTIDAD: en GitHub Pages (producción) la marca es el ICONO
    //    de BannerTv; en el modelo GAS de pruebas el icono no existe
    //    como archivo servido y se muestra el nombre (orden del dueño:
    //    el cambio aplica solo en el caso GitHub).
    if (window.BANNERTV_DATA_URL) {
      var icono = document.createElement('img');
      icono.className = 'registro-icono';
      icono.src = 'icon-512.png';
      icono.alt = 'BannerTv';
      caja.appendChild(icono);
    } else {
      var app = document.createElement('div');
      app.className = 'registro-app';
      app.textContent = 'BannerTv';
      caja.appendChild(app);
    }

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

    // ── PISTA de pantalla completa (el navegador normal exige un
    //    gesto; kiosco y PWA standalone ya están en grande y no la ven)
    function yaGrande() {
      if (document.fullscreenElement || document.webkitFullscreenElement) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
      return false;
    }
    if (!yaGrande()) {
      var pista = document.createElement('div');
      pista.className = 'registro-pista';
      pista.textContent = 'Toca la pantalla para verla en grande';
      caja.appendChild(pista);
    }

    // ── BOTÓN PWA «Crear acceso directo» (texto del Setup botonPWA):
    //    solo si el navegador lo ofrece; se pinta con el COLOR OFICIAL
    //    y desaparece al instalarse.
    function pintarBotonPWA() {
      if (!window.BannerTvInstallEvt || document.getElementById('btn-pwa')) return;
      var btnPwa = document.createElement('button');
      btnPwa.type = 'button';
      btnPwa.className = 'btn-pwa';
      btnPwa.id = 'btn-pwa';
      var textoBoton = (setup && setup.app && setup.app.botonPWA) ? setup.app.botonPWA : 'Crear acceso directo';
      btnPwa.textContent = textoBoton;
      btnPwa.addEventListener('click', function () {
        if (!window.BannerTvInstallEvt) return;
        window.BannerTvInstallEvt.prompt();
        window.BannerTvInstallEvt = null;
        btnPwa.parentNode.removeChild(btnPwa);
      });
      caja.appendChild(btnPwa);
    }
    pintarBotonPWA();
    window.BannerTvPWAListo = pintarBotonPWA;
    window.BannerTvPWAInstalado = function () {
      var b = document.getElementById('btn-pwa');
      if (b) b.parentNode.removeChild(b);
    };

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

  function ocultarPistas() {
    var pista = document.querySelector('.registro-pista');
    if (pista) pista.parentNode.removeChild(pista);
  }

  window.BannerTvRegistro = { token: token, tokenCorto: tokenCorto, iniciar: iniciar, ocultarPistas: ocultarPistas };
})();
