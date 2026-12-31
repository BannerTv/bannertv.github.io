/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Core_Script.html
ESPEJO GITHUB:   github/js/Core_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerGo
RESPONSABILIDAD: CONTROL CENTRALIZADO del lado TV: en producción la
                 URL entra sin terminación, el TV se identifica con su
                 TOKEN (Registro_Script) y el backend devuelve su
                 programación filtrada por cliente con miTv; en el
                 modelo de pruebas GAS el ?tv=N elige el TV por
                 posición. Resuelve el ciclo (pasos con SLOTS
                 simultáneos de la PIZARRAJSON que lo incluyen, en
                 orden) y reproduce sus piezas Imagen/Video/Marquesina
                 — pieza de grupo (más de 1 TV) como banda continua
                 sincronizada por reloj global y pieza individual como
                 diapositiva con crossfade 0.8 s — más marquesina de
                 texto grande y cintillo inferior por pieza. Refresco
                 cada 60 s por hash comparado + respaldo offline en
                 localStorage. WakeLock para no dormir la pantalla.
                 ES5 puro (navegadores viejos de Smart TV).
VERSIÓN:         1.6
DEPENDENCIAS:    Core_CSS.html (estilos), Index.html (GAS: inyecta
                 window.BANNERGO_TV) o index.html (Pages: URL raíz sin
                 terminación + window.BANNERGO_DATA_URL),
                 Registro_Script.html (el token y la pantalla de
                 registro), backend obtenerDatosBannerGo() /
                 resolverPorToken() por google.script.run (modelo GAS)
                 o JSONP del /exec (producción).
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var REFRESH_MS = 60000;                      // refresco por hash (semilla: 60 s)
  var CLAVE_RESPALDO = 'gas_cached_campaigns'; // respaldo offline (semilla)
  var PASO_SEG = 10;        // slot de un paso sin duración propia (la BD ya no trae DURACIONSEG)
  var VIDEO_SEG_TOPE = 60;  // techo del slot de vídeo por si 'ended' no llega
  var VEL_DEFECTO = 100;    // px/s si la pieza no trae VELOCIDADMAX
  var CINTILLO_VEL = 150;   // px/s del cintillo inferior (lectura cómoda, análisis)
  var ESPACIO_TILE = 300;   // px de respiro entre repeticiones de la marquesina

  var RAW_TV = parseInt(window.BANNERGO_TV, 10) || 1;
  var TV_ETIQUETA = window.BANNERGO_TV ? String(RAW_TV) : 'TV';

  var hashActual = '';
  var acento = '#EA580C';   // color del énfasis *así*; setup.app.colorPrimario si existe
  var hbPendiente = true;   // el heartbeat de carga se dispara UNA vez
  var pasos = [];           // el ciclo de ESTE TV: {post, grupo, indiceEnGrupo}
  var indicePaso = 0;
  var pasoTimer = null;
  var bandaAnim = null;
  var cintilloAnim = null;
  var bandaNodos = [];      // clones de la banda activa (imagen, vídeo o texto)

  var $badge = document.getElementById('status-badge');
  var $slides = document.getElementById('slide-container');
  var $panoBox = document.getElementById('pano-container');
  var $panoImg = document.getElementById('pano-img');
  var $cintillo = document.getElementById('cintillo');

  // ── Badge de estado: etiqueta del TV (su NOMBRE en producción) +
  //    mensaje; fijo = no se apaga solo
  function avisar(mensaje, fijo) {
    $badge.textContent = TV_ETIQUETA + ' | ' + mensaje;
    $badge.style.opacity = '1';
    clearTimeout(avisar.timer);
    if (!fijo) {
      avisar.timer = setTimeout(function () { $badge.style.opacity = '0'; }, 5000);
    }
  }

  // ── DATOS: google.script.run (modelo GAS) o JSONP (producción: la
  //    URL raíz sin terminación + el TOKEN del TV; el heartbeat va
  //    SOLO en la primera llamada de la carga)
  function cargarDatos(ok, fallo) {
    if (window.google && google.script && google.script.run) {
      google.script.run.withSuccessHandler(ok).withFailureHandler(fallo).obtenerDatosBannerGo();
      return;
    }
    var nombre = 'BANNERGO_JSONP_' + String(Date.now());
    window[nombre] = ok;
    var extra = '';
    if (!window.BANNERGO_TV && window.BannerGoRegistro) {
      extra += '&token=' + encodeURIComponent(window.BannerGoRegistro.token());
      if (hbPendiente) { extra += '&hb=1'; hbPendiente = false; }
    }
    var script = document.createElement('script');
    script.src = window.BANNERGO_DATA_URL +
      (window.BANNERGO_DATA_URL.indexOf('?') === -1 ? '?' : '&') +
      'callback=' + nombre + extra;
    script.onerror = function () { fallo(new Error('No responde el /exec')); };
    document.body.appendChild(script);
    setTimeout(function () {
      if (script.parentNode) script.parentNode.removeChild(script);
      try { delete window[nombre]; } catch (e) { window[nombre] = null; }
    }, 15000);
  }

  // ── Ciclo: si el hash no cambió, ni un píxel se remonta (semilla)
  function recibirDatos(datos) {
    if (!datos || datos.status !== 'ok') {
      if (datos && datos.status === 'no_registrado' && window.BannerGoRegistro) {
        avisar('TV sin registrar', true);
        window.BannerGoRegistro.iniciar(function () {
          cargarDatos(recibirDatos, respaldoOffline);
        });
        return;
      }
      if (datos && datos.status === 'tv_inactivo') {
        avisar('TV ' + (datos.message || 'inactivo en la BD'), true);
        return;
      }
      avisar('BD: ' + ((datos && datos.message) || 'respuesta inválida'), true);
      return;
    }
    var seccion = {
      partner: datos.partner,
      tvs: datos.tvs,
      posts: datos.posts,
      pizarra: datos.pizarra,
      setup: datos.setup,
      miTv: datos.miTv || null
    };
    var nuevoHash = JSON.stringify(seccion);
    if (nuevoHash === hashActual) return;
    hashActual = nuevoHash;
    try { localStorage.setItem(CLAVE_RESPALDO, nuevoHash); } catch (e) {}
    montar(seccion);
  }

  // ── Respaldo offline: localStorage si el /exec no responde; un
  //    cache de formato viejo se descarta por su forma
  function respaldoOffline() {
    if (hashActual) return;
    var cache = null;
    try { cache = localStorage.getItem(CLAVE_RESPALDO); } catch (e) {}
    if (cache) {
      try {
        var seccion = JSON.parse(cache);
        if (seccion && seccion.posts && seccion.pizarra) {
          hashActual = cache;
          montar(seccion);
          avisar('Modo offline (respaldo local)', true);
          return;
        }
      } catch (e) {}
    }
    avisar('Sin conexión con la BD', true);
  }

  // ── Montaje: resuelve ESTE TV en la Pizarra y arma su ciclo
  function montar(seccion) {
    clearTimeout(pasoTimer);
    pasoTimer = null;
    pararBanda();
    pararCintillo();
    limpiarBandaNodos();
    $cintillo.style.display = 'none';

    if (seccion.setup && seccion.setup.app && seccion.setup.app.colorPrimario) {
      acento = seccion.setup.app.colorPrimario;
    }

    var tv = null;
    if (seccion.miTv && seccion.miTv.id) {
      tv = seccion.miTv;   // producción: el backend resolvió el TOKEN
    } else {
      var lista = seccion.tvs || [];
      var idxTv = RAW_TV - 1;
      if (idxTv >= 0 && idxTv < lista.length) tv = lista[idxTv];
    }
    if (!tv) {
      avisar('Este TV no está en la tabla TVs de la BD', true);
      return;
    }
    TV_ETIQUETA = tv.nombre || ('TV ' + RAW_TV);

    var pizarra = seccion.pizarra;
    if (!pizarra || !pizarra.ciclo || !pizarra.ciclo.length) {
      avisar('Pizarra inactiva: sin ciclo en la BD', true);
      return;
    }

    pasos = [];
    for (var c = 0; c < pizarra.ciclo.length; c++) {
      var slots = pizarra.ciclo[c];
      if (!Array.isArray(slots)) slots = [slots];   // tolera el paso simple
      for (var s = 0; s < slots.length; s++) {
        var slot = slots[s];
        var tvsSlot = (slot && slot.tvs) || [];
        var idx = tvsSlot.indexOf(tv.id);
        if (idx < 0) continue;
        var post = hallarPost(seccion.posts, slot.ref);
        if (!post) continue;   // ref rota o pieza inactiva: el slot se salta
        pasos.push({ post: post, grupo: tvsSlot.length, indiceEnGrupo: idx });
        break;   // este TV ya encontró su slot en este paso
      }
    }

    if (pasos.length === 0) {
      avisar('La Pizarra no asigna ninguna pieza activa a este TV', true);
      return;
    }
    indicePaso = 0;
    mostrarPaso(0);
    avisar('Sincronizado · ' + pasos.length + ' pieza(s)');
  }

  function hallarPost(posts, ref) {
    if (!posts) return null;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id === ref) return posts[i];
    }
    return null;
  }

  function avanzar() {
    if (pasos.length > 1) mostrarPaso((indicePaso + 1) % pasos.length);
  }

  // ── Limpia las diapositivas (pausando vídeos) cuando el paso entra
  //    en banda o marquesina: nada de nodos viejos escondidos
  function limpiarSlides() {
    var videos = $slides.querySelectorAll('video');
    for (var v = 0; v < videos.length; v++) {
      try { videos[v].pause(); } catch (e) {}
    }
    $slides.innerHTML = '';
  }

  // ── Un paso del ciclo: banda (grupo de más de 1 TV) o diapositiva
  function mostrarPaso(indice) {
    indicePaso = indice;
    clearTimeout(pasoTimer);
    pasoTimer = null;
    pararBanda();
    limpiarBandaNodos();

    var paso = pasos[indice];
    var post = paso.post;

    if (paso.grupo > 1 || post.tipo === 'texto') limpiarSlides();

    if (post.tipo === 'marquesina' || post.tipo === 'texto') {
      montarMarquesina(post, paso);
    } else if (post.tipo === 'video') {
      if (paso.grupo > 1) montarVideoBanda(post, paso); else montarVideoSlide(post);
    } else {
      if (paso.grupo > 1) montarImagenBanda(post, paso); else montarImagenSlide(post);
    }

    cintilloMostrar(post.cintillo);

    // slot del paso: el vídeo avanza solo cuando termina (su montador
    // cuelga el 'ended'); el resto dura PASO_SEG
    if (pasos.length > 1 && post.tipo !== 'video') {
      pasoTimer = setTimeout(avanzar, PASO_SEG * 1000);
    }
  }

  // ── DIAPOSITIVA (grupo de 1 TV): crossfade 0.8 s de la semilla
  function mostrarSlide(nodo) {
    $panoBox.style.display = 'none';
    $slides.style.display = 'block';
    var previo = $slides.firstChild;
    nodo.className = 'slide';
    $slides.appendChild(nodo);
    void nodo.offsetWidth;              // reflujo: garantiza la transición
    nodo.className = 'slide active';
    if (previo && previo !== nodo) {
      previo.className = 'slide';
      setTimeout(function () {
        if (previo.parentNode) previo.parentNode.removeChild(previo);
      }, 1000);
    }
  }

  function montarImagenSlide(post) {
    var img = document.createElement('img');
    img.src = post.url;
    img.alt = post.id;
    img.onerror = function () { avisar('Imagen no carga: ' + post.id, true); };
    mostrarSlide(img);
  }

  function montarVideoSlide(post) {
    var video = document.createElement('video');
    video.muted = true;
    video.loop = pasos.length === 1;    // eterno si es el único paso del TV
    video.setAttribute('playsinline', 'playsinline');
    video.preload = 'auto';
    video.src = post.url;
    video.onerror = function () { avisar('Vídeo no carga: ' + post.id, true); };
    if (pasos.length > 1) {
      video.onended = avanzar;
      pasoTimer = setTimeout(avanzar, VIDEO_SEG_TOPE * 1000);  // techo por si 'ended' no llega
    }
    mostrarSlide(video);
    var arranque = video.play();
    if (arranque && arranque.catch) arranque.catch(function () {});
  }

  // ── BANDA (grupo de más de 1 TV): la pieza es una banda infinita con
  //    periodo = su ancho; la posición sale del reloj global (Date.now),
  //    así que TODOS los TV del grupo ven la misma banda y cada uno su
  //    ventana (offsetTv = posición del TV dentro del grupo).
  function geometriaBanda(paso) {
    var screenW = window.innerWidth;
    // MARCOPX ya no existe en la BD: la compensación de marcos queda en 0
    return {
      screenW: screenW,
      anchoGrupo: screenW * paso.grupo,
      offsetTv: paso.indiceEnGrupo * screenW
    };
  }

  function pararBanda() {
    if (bandaAnim) cancelAnimationFrame(bandaAnim);
    bandaAnim = null;
  }

  function limpiarBandaNodos() {
    for (var n = 0; n < bandaNodos.length; n++) {
      if (bandaNodos[n].parentNode) bandaNodos[n].parentNode.removeChild(bandaNodos[n]);
    }
    bandaNodos = [];
  }

  // ── Motor de banda común (imagen, vídeo o texto): repite la pieza
  //    hasta cubrir la ventana del TV y la desplaza a velocidad fija
  function animarBanda(base, periodo, velocidad, g, crearClon, alCuadro) {
    if (!(periodo > 0)) return;
    var jInicio = Math.max(0, Math.floor(g.offsetTv / periodo) - 1);
    var jFin = Math.ceil((g.offsetTv + g.screenW) / periodo) + 1;
    var pares = [{ nodo: base, j: 0 }];
    for (var j = jInicio; j <= jFin; j++) {
      if (j === 0) continue;   // la base ya es el tile 0
      var clon = crearClon(j);
      $panoBox.appendChild(clon);
      bandaNodos.push(clon);
      pares.push({ nodo: clon, j: j });
    }
    function animar() {
      var ahora = Date.now() / 1000;
      var pos = -((ahora * velocidad) % periodo);
      for (var i = 0; i < pares.length; i++) {
        var x = pos + pares[i].j * periodo - g.offsetTv;
        pares[i].nodo.style.transform = 'translate3d(' + x + 'px, 0, 0)';
        if (alCuadro) alCuadro(pares[i].nodo, ahora);
      }
      bandaAnim = requestAnimationFrame(animar);
    }
    animar();
  }

  function montarImagenBanda(post, paso) {
    $slides.style.display = 'none';
    $panoBox.style.display = 'block';
    $panoImg.style.display = 'block';

    var g = geometriaBanda(paso);
    var montada = false;   // contra el doble montaje (guard + onload)
    function montar() {
      if (montada) return;
      montada = true;
      animarBanda(
        $panoImg,
        $panoImg.offsetWidth || g.screenW,
        post.velocidad || VEL_DEFECTO,
        g,
        function () {
          var clon = document.createElement('img');
          clon.src = $panoImg.src;
          clon.alt = '';
          clon.className = 'pano-clon';
          return clon;
        }
      );
    }
    $panoImg.onload = montar;
    $panoImg.onerror = function () { avisar('Imagen no carga: ' + post.id, true); };
    $panoImg.src = post.url;
    if ($panoImg.complete && $panoImg.naturalWidth > 0) {
      // imagen ya cargada (mismo src en un remonte): onload no vuelve a
      // dispararse — montar la banda directamente
      montar();
    }
  }

  function montarVideoBanda(post, paso) {
    $slides.style.display = 'none';
    $panoBox.style.display = 'block';
    $panoImg.style.display = 'none';

    var g = geometriaBanda(paso);
    var video = document.createElement('video');
    video.className = 'pano-clon';
    video.muted = true;
    video.loop = true;
    video.setAttribute('playsinline', 'playsinline');
    video.preload = 'auto';
    $panoBox.appendChild(video);
    bandaNodos.push(video);
    video.onerror = function () { avisar('Vídeo no carga: ' + post.id, true); };
    video.onloadedmetadata = function () {
      animarBanda(
        video,
        video.offsetWidth || g.screenW,
        post.velocidad || VEL_DEFECTO,
        g,
        function () {
          var clon = document.createElement('video');
          clon.className = 'pano-clon';
          clon.muted = true;
          clon.loop = true;
          clon.setAttribute('playsinline', 'playsinline');
          clon.preload = 'auto';
          clon.src = video.src;
          var pr = clon.play();
          if (pr && pr.catch) pr.catch(function () {});
          return clon;
        },
        function (nodo, ahora) {
          // vídeo sincronizado por reloj de pared: si un tile se desvía
          // más de 0.5 s del tiempo esperado, se corrige
          var dur = video.duration || 0;
          if (dur > 0 && Math.abs(nodo.currentTime - (ahora % dur)) > 0.5) {
            try { nodo.currentTime = ahora % dur; } catch (e) {}
          }
        }
      );
      var arranque = video.play();
      if (arranque && arranque.catch) arranque.catch(function () {});
    };
    video.src = post.url;
  }

  // ── Marquesina: el texto de la pieza TEXTO como letras grandes; en
  //    grupo fluye por los TV del grupo y en TV única recorre la pantalla
  function montarMarquesina(post, paso) {
    $slides.style.display = 'none';
    $panoBox.style.display = 'block';
    $panoImg.style.display = 'none';

    var g = geometriaBanda(paso);
    var tile = document.createElement('div');
    tile.className = 'texto-banda';
    tile.style.paddingRight = ESPACIO_TILE + 'px';
    tile.appendChild(textoConAcentos(post.texto || post.marquesina || post.nombre || post.id));
    $panoBox.appendChild(tile);
    bandaNodos.push(tile);

    animarBanda(
      tile,
      tile.offsetWidth || g.screenW,
      post.velocidad || VEL_DEFECTO,
      g,
      function () {
        var clon = document.createElement('div');
        clon.className = 'texto-banda';
        clon.style.paddingRight = ESPACIO_TILE + 'px';
        clon.appendChild(textoConAcentos(post.texto || post.marquesina || post.nombre || post.id));
        return clon;
      }
    );
  }

  // ── El énfasis *así* de la BD se renderiza como acento del color de
  //    la marca (texto escapado: nodos, jamás innerHTML)
  function textoConAcentos(texto) {
    var frag = document.createDocumentFragment();
    var partes = String(texto).split('*');
    for (var i = 0; i < partes.length; i++) {
      if (!partes[i]) continue;
      var span = document.createElement('span');
      span.textContent = partes[i];
      if (i % 2 === 1) {
        span.className = 'aco';
        span.style.color = acento;
      }
      frag.appendChild(span);
    }
    return frag;
  }

  // ── Cintillo inferior: franja fija sobre cualquier pieza, con el
  //    texto de la pieza activa si esta lo trae activo
  function cintilloMostrar(c) {
    pararCintillo();
    if (!c || !c.texto) {
      $cintillo.style.display = 'none';
      return;
    }
    $cintillo.style.display = 'block';
    $cintillo.innerHTML = '';
    var linea = document.createElement('div');
    linea.className = 'cintillo-linea';
    linea.style.paddingRight = ESPACIO_TILE + 'px';
    linea.appendChild(textoConAcentos(c.texto));
    $cintillo.appendChild(linea);

    var anchoLinea = linea.offsetWidth || window.innerWidth;
    var distancia = anchoLinea + window.innerWidth;
    function animar() {
      var ahora = Date.now() / 1000;
      var recorrido = (ahora * CINTILLO_VEL) % distancia;
      linea.style.transform = 'translate3d(' + (window.innerWidth - recorrido) + 'px, 0, 0)';
      cintilloAnim = requestAnimationFrame(animar);
    }
    animar();
  }

  function pararCintillo() {
    if (cintilloAnim) cancelAnimationFrame(cintilloAnim);
    cintilloAnim = null;
  }

  // ── WakeLock: no dejar dormir la pantalla (renueva al volver el foco)
  function mantenerDespierto() {
    if ('wakeLock' in navigator) {
      navigator.wakeLock.request('screen').catch(function () {});
    }
  }

  mantenerDespierto();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') mantenerDespierto();
  });

  cargarDatos(recibirDatos, respaldoOffline);
  setInterval(function () { cargarDatos(recibirDatos, respaldoOffline); }, REFRESH_MS);
})();
