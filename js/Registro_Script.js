/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Registro_Script.html
ESPEJO GITHUB:   github/js/Registro_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerGo
RESPONSABILIDAD: Registro del TV (la URL de producción entra sin
                 terminación y cada TV se identifica solo): genera y
                 guarda el TOKEN del TV en su localStorage, muestra el
                 token corto para verificar el TV físico antes de
                 guardar y registra con la CEDULARIF del cliente + el
                 NOMBRE del TV. Core llama a iniciar() solo cuando la
                 BD no reconoce al TV.
VERSIÓN:         1.0
DEPENDENCIAS:    Core_CSS.html (estilos del registro), index.html
                 (Pages: define window.BANNERGO_DATA_URL y carga este
                 espejo), backend registrarTV() por JSONP
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var CLAVE_TOKEN = 'bannergo_tv_token';

  // ── TOKEN del TV: se genera UNA vez y vive en el localStorage del
  //    navegador del TV (sobrevive reinicios; solo se pierde si borran
  //    los datos del navegador y se vuelve a registrar en un minuto)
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

  // ── Token corto para que el técnico verifique el TV físico
  function tokenCorto() {
    return token().slice(-6).toUpperCase();
  }

  // ── JSONP de registro (GET universal: funciona en cualquier
  //    navegador de TV viejo, igual que el resto de la API)
  function registrar(cedularif, nombre, tok, ok, fallo) {
    var nombreFn = 'BANNERGO_JSONP_' + String(Date.now());
    window[nombreFn] = ok;
    var script = document.createElement('script');
    script.src = window.BANNERGO_DATA_URL +
      (window.BANNERGO_DATA_URL.indexOf('?') === -1 ? '?' : '&') +
      'callback=' + nombreFn +
      '&registrar=1' +
      '&cedularif=' + encodeURIComponent(cedularif) +
      '&nombre=' + encodeURIComponent(nombre) +
      '&token=' + encodeURIComponent(tok);
    script.onerror = function () { fallo(new Error('No responde el /exec')); };
    document.body.appendChild(script);
    setTimeout(function () {
      if (script.parentNode) script.parentNode.removeChild(script);
      try { delete window[nombreFn]; } catch (e) { window[nombreFn] = null; }
    }, 15000);
  }

  // ── Pantalla de registro: token corto visible + CEDULARIF + NOMBRE.
  //    onListo() lo llama Core cuando el TV queda registrado.
  function iniciar(onListo) {
    var vieja = document.getElementById('registro');
    if (vieja) vieja.parentNode.removeChild(vieja);

    var caja = document.createElement('div');
    caja.id = 'registro';
    var inner = document.createElement('div');
    inner.className = 'registro-caja';

    var h2 = document.createElement('h2');
    h2.textContent = 'Registrar este TV';
    inner.appendChild(h2);

    var tokenLinea = document.createElement('div');
    tokenLinea.className = 'registro-token';
    tokenLinea.textContent = 'Token de este TV: ' + tokenCorto();
    inner.appendChild(tokenLinea);

    var ayuda = document.createElement('p');
    ayuda.className = 'registro-ayuda';
    ayuda.textContent = 'Verifica que el token coincida con el TV físico. Escribe la CEDULARIF del cliente y el NOMBRE con el que este TV se verá en el pipeline.';
    inner.appendChild(ayuda);

    var inputRif = document.createElement('input');
    inputRif.className = 'registro-input';
    inputRif.type = 'text';
    inputRif.placeholder = 'CEDULARIF del cliente';
    inner.appendChild(inputRif);

    var inputNombre = document.createElement('input');
    inputNombre.className = 'registro-input';
    inputNombre.type = 'text';
    inputNombre.placeholder = 'NOMBRE del TV (ej: Barra 6)';
    inner.appendChild(inputNombre);

    var error = document.createElement('div');
    error.className = 'registro-error';
    inner.appendChild(error);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'registro-btn';
    btn.textContent = 'Registrar TV';
    btn.addEventListener('click', function () {
      var rif = inputRif.value;
      var nom = inputNombre.value;
      if (!rif) { error.textContent = 'Escribe la CEDULARIF del cliente.'; return; }
      if (!nom) { error.textContent = 'Escribe el NOMBRE del TV.'; return; }
      btn.disabled = true;
      btn.textContent = 'Registrando…';
      error.textContent = '';
      registrar(rif, nom, token(), function (resp) {
        btn.disabled = false;
        btn.textContent = 'Registrar TV';
        if (resp && resp.status === 'ok') {
          caja.parentNode.removeChild(caja);
          onListo();
        } else {
          error.textContent = (resp && resp.message) || 'No se pudo registrar';
        }
      }, function (err) {
        btn.disabled = false;
        btn.textContent = 'Registrar TV';
        error.textContent = 'Sin conexión: ' + (err && err.message ? err.message : '');
      });
    });
    inner.appendChild(btn);

    caja.appendChild(inner);
    document.body.appendChild(caja);
  }

  window.BannerGoRegistro = { token: token, tokenCorto: tokenCorto, iniciar: iniciar };
})();
