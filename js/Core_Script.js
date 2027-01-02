/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Core_Script.html
ESPEJO GITHUB:   github/js/Core_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: CONTROL CENTRALIZADO del lado TV: en producción la
                 URL entra sin terminación, el TV se identifica con su
                 TOKEN (Registro_Script) y el backend devuelve su
                 programación filtrada por cliente con miTv; en el
                 modelo de pruebas GAS el ?tv=N elige el TV por
                 posición. Agenda por RELOJ DE PARED: las FILAS de la
                 PIZARRA duran lo que dura su pieza más larga (DURACION
                 de los metadatos en el POSTJSON), avanzan juntas en
                 todos los TVs y repiten en loop; dentro de la fila
                 todo es simultáneo — pieza de grupo (más de 1 TV)
                 como banda continua sincronizada, pieza individual
                 como diapositiva, el VIDEO congela en su último frame,
                 la MARQUESINA gira en loop, la IMAGEN se sostiene y el
                 TV sin pieza en la fila muestra «Vacío». Cintillo
                 inferior solo para Imagen/Video; franja del aviso de
                 urgencia con posición (header/mitad/footer). La
                 marquesina aplica su DISEÑO del catálogo MARQUESJSON
                 (fondo, color de fuente, tipografía, peso y tamaño) y
                 el énfasis *así* va en NEGRITA sin color. PANTALLA
                 COMPLETA con detección automática (kiosco / PWA
                 standalone / navegador normal) y entrada al primer
                 gesto del usuario. Refresco cada 60 s
                 con ETag por hash (respuesta «sin_cambios» del
                 backend), agenda anclada a la medianoche ajustada por
                 la hora del SERVIDOR y respaldo offline en
                 localStorage con TTL de 7 días. WakeLock para no
                 dormir la pantalla. ES5 puro
                 (navegadores viejos de Smart TV).
VERSIÓN:         2.0
DEPENDENCIAS:    Core_CSS.html (estilos), Index.html (GAS: inyecta
                 window.BANNERTV_TV) o index.html (Pages: URL raíz sin
                 terminación + window.BANNERTV_DATA_URL),
                 Registro_Script.html (el token y la pantalla de
                 registro), backend obtenerDatosBannerTv() /
                 resolverPorToken() por google.script.run (modelo GAS)
                 o JSONP del /exec (producción).
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var C = (window.BannerConstantes && window.BannerConstantes.player) || {};
  var REFRESH_MS = C.refrescoMs || 60000;            // refresco por hash (semilla: 60 s)
  var CLAVE_RESPALDO = 'gas_cached_campaigns';       // respaldo offline (semilla)
  var TTL_RESPALDO = (C.ttlRespaldoDias || 7) * 24 * 60 * 60 * 1000; // el respaldo vence a los 7 días
  var PASO_SEG = C.pasoSeg || 10;                    // segundos de la imagen sola (regla del modelo)
  var VIDEO_SEG_DEFECTO = C.videoSegDefecto || 30;   // vídeo sin DURACION en la BD
  var MARQ_ANCHO_CHAR = C.marqAnchoChar || 132;      // ancho estimado de carácter SIN diseño
  var VEL_DEFECTO = C.velDefecto || 100;             // px/s si la pieza no trae VELOCIDADMAX
  var CINTILLO_VEL = C.cintilloVel || 150;           // px/s del cintillo inferior (lectura cómoda)
  var ESPACIO_TILE = C.espacioTile || 300;           // px de respiro entre repeticiones de la marquesina

  var RAW_TV = parseInt(window.BANNERTV_TV, 10) || 1;
  var TV_ETIQUETA = window.BANNERTV_TV ? String(RAW_TV) : 'TV';

  var hashActual = '';      // el hash que devuelve el backend (16 hex); local en el modelo GAS
  var offsetActual = 0;     // diferencia entre el reloj del servidor y el del TV (ms)
  var avisoNodo = null;     // la franja del aviso de urgencia (P5)
  var hbPendiente = true;   // el heartbeat de carga se dispara UNA vez
  var filasMias = [];       // por fila: mi card {post, grupo, indice} o null (Vacío)
  var filasDur = [];        // duración de cada fila (seg): la más larga de sus piezas
  var totalCicloSeg = 0;    // suma de filasDur
  var EPOCA = 0;            // ancla del reloj de pared (ms)
  var filaActual = -1;
  var filaTimer = null;
  var vacioNodo = null;
  var bandaAnim = null;
  var cintilloAnim = null;
  var bandaNodos = [];      // clones de la banda activa (imagen, vídeo o texto)

  // ── PANTALLA COMPLETA · detección automática (P2 del dueño): la app
  //    identifica sola el modelo — kiosco o PWA standalone (ya está en
  //    grande: no hace nada) o navegador normal (entra al PRIMER gesto:
  //    un toque o tecla; el player no se recarga nunca así que dura
  //    todo el día). El intento inicial falla silencioso donde el
  //    navegador exige gesto.
  function pantallaYaGrande() {
    if (document.fullscreenElement || document.webkitFullscreenElement) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
    return false;
  }
  function pedirPantallaCompleta() {
    var el = document.documentElement;
    var f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!f) return;
    try {
      var p = f.call(el);
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function gestoPantallaCompleta() {
    document.removeEventListener('pointerdown', gestoPantallaCompleta, true);
    document.removeEventListener('keydown', gestoPantallaCompleta, true);
    if (window.BannerTvRegistro) window.BannerTvRegistro.ocultarPistas();
    if (!pantallaYaGrande()) pedirPantallaCompleta();
  }
  if (!pantallaYaGrande()) {
    pedirPantallaCompleta();
    document.addEventListener('pointerdown', gestoPantallaCompleta, true);
    document.addEventListener('keydown', gestoPantallaCompleta, true);
  }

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
      google.script.run.withSuccessHandler(ok).withFailureHandler(fallo).obtenerDatosBannerTv();
      return;
    }
    var nombre = 'BANNERTV_JSONP_' + String(Date.now());
    window[nombre] = ok;
    var extra = '';
    if (!window.BANNERTV_TV && window.BannerTvRegistro) {
      extra += '&token=' + encodeURIComponent(window.BannerTvRegistro.token());
      if (hbPendiente) { extra += '&hb=1'; hbPendiente = false; }
      // ETag del poll: el hash de la última respuesta; si el backend
      // calcula el mismo, responde «sin_cambios» (~50 bytes).
      if (hashActual) { extra += '&h=' + encodeURIComponent(hashActual); }
    }
    var script = document.createElement('script');
    script.src = window.BANNERTV_DATA_URL +
      (window.BANNERTV_DATA_URL.indexOf('?') === -1 ? '?' : '&') +
      'callback=' + nombre + extra;
    script.onerror = function () { fallo(new Error('No responde el /exec')); };
    document.body.appendChild(script);
    setTimeout(function () {
      if (script.parentNode) script.parentNode.removeChild(script);
      try { delete window[nombre]; } catch (e) { window[nombre] = null; }
    }, 15000);
  }

  // ── Ciclo: la respuesta «sin_cambios» del backend (ETag por hash) no
  //    remonta ni un píxel; en el modelo GAS de pruebas el hash es
  //    local (JSON de la sección)
  function recibirDatos(datos) {
    if (!datos) {
      avisar('BD: respuesta inválida', true);
      return;
    }
    if (datos.status === 'sin_cambios') return;   // nada cambió: ni un píxel
    if (datos.status !== 'ok') {
      if (datos.status === 'no_registrado' && window.BannerTvRegistro) {
        avisar('TV sin registrar', true);
        window.BannerTvRegistro.iniciar(function () {
          cargarDatos(recibirDatos, respaldoOffline);
        }, datos.setup || null);
        return;
      }
      if (datos.status === 'tv_inactivo') {
        avisar('TV ' + (datos.message || 'inactivo en la BD'), true);
        return;
      }
      avisar('BD: ' + (datos.message || 'respuesta inválida'), true);
      return;
    }
    var seccion = {
      partner: datos.partner,
      tvs: datos.tvs,
      posts: datos.posts,
      pizarra: datos.pizarra,
      setup: datos.setup,
      aviso: datos.aviso || null,
      miTv: datos.miTv || null
    };
    // Offset del reloj del servidor: la agenda de todos los TVs se
    // ancla a la MISMA hora aunque el reloj del TV esté mal.
    if (datos.timestamp) {
      offsetActual = datos.timestamp - Date.now();
    }
    var nuevoHash = datos.hash || JSON.stringify(seccion);
    if (nuevoHash === hashActual) return;
    hashActual = nuevoHash;
    try {
      localStorage.setItem(CLAVE_RESPALDO, JSON.stringify({ ts: Date.now(), seccion: seccion }));
    } catch (e) {}
    montar(seccion);
  }

  // ── Respaldo offline: localStorage si el /exec no responde, con TTL
  //    de 7 días; un cache de formato viejo o vencido se descarta
  function respaldoOffline() {
    if (hashActual) return;
    var cache = null;
    try { cache = localStorage.getItem(CLAVE_RESPALDO); } catch (e) {}
    if (cache) {
      try {
        var envuelto = JSON.parse(cache);
        var seccion = (envuelto && envuelto.seccion) ? envuelto.seccion : null;
        var fresco = (envuelto && envuelto.ts && (Date.now() - envuelto.ts) < TTL_RESPALDO);
        if (fresco && seccion && seccion.posts && seccion.pizarra) {
          hashActual = cache;
          montar(seccion);
          avisar('Modo offline (respaldo local)', true);
          return;
        }
        try { localStorage.removeItem(CLAVE_RESPALDO); } catch (e2) {}
      } catch (e) {}
    }
    avisar('Sin conexión con la BD', true);
  }

  // ── Franja del AVISO DE URGENCIA (P5): overlay fijo en la posición
  //    elegida en el panel (header / mitad_pantalla / footer sobre el
  //    cintillo), con fondo de urgencia y el texto en negrita. Se pinta
  //    en cada montaje: el hash cambia cuando el aviso se enciende,
  //    cambia o se apaga.
  function pintarAviso(aviso) {
    if (!aviso || !aviso.texto) {
      if (avisoNodo) avisoNodo.style.display = 'none';
      return;
    }
    if (!avisoNodo) {
      avisoNodo = document.createElement('div');
      avisoNodo.className = 'aviso-urgencia';
      document.body.appendChild(avisoNodo);
    }
    avisoNodo.innerHTML = '';
    var linea = document.createElement('div');
    linea.className = 'aviso-linea';
    linea.appendChild(textoConAcentos(aviso.texto));
    avisoNodo.appendChild(linea);
    var pos = String(aviso.posicion || 'footer');
    avisoNodo.className = 'aviso-urgencia pos-' + pos;
    avisoNodo.style.display = 'block';
  }

  // ── Montaje: resuelve ESTE TV en la Pizarra y arma su ciclo
  function montar(seccion) {
    pararBanda();
    pararCintillo();
    limpiarBandaNodos();
    $cintillo.style.display = 'none';
    pintarAviso(seccion.aviso);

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

    // ── FILAS: por cada fila de la Pizarra, la card de ESTE TV (o
    //    Vacío) y la duración de la fila = su pieza más larga — todas
    //    las duraciones salen de la BD (POSTJSON.meta.duracion), así
    //    TODOS los TVs calculan la misma agenda.
    filasMias = [];
    filasDur = [];
    totalCicloSeg = 0;
    for (var c = 0; c < pizarra.ciclo.length; c++) {
      var slots = pizarra.ciclo[c];
      if (!Array.isArray(slots)) slots = [slots];   // tolera el paso simple
      var mia = null;
      var durFila = 0;
      for (var s = 0; s < slots.length; s++) {
        var slot = slots[s];
        var tvsSlot = (slot && slot.tvs) || [];
        var idx = tvsSlot.indexOf(tv.id);
        var post = hallarPost(seccion.posts, slot.ref);
        if (post) {
          // la fila dura lo que dure su PIEZA MÁS LARGA (aunque esté
          // en otro TV de la fila)
          if (durDe(post) > durFila) durFila = durDe(post);
          if (idx >= 0 && !mia) {
            mia = { post: post, grupo: tvsSlot.length, indiceEnGrupo: idx };
          }
        }
      }
      filasMias.push(mia);
      // fila sin duración computable → PASO_SEG (regla del modelo)
      if (durFila <= 0) durFila = PASO_SEG;
      filasDur.push(durFila);
      totalCicloSeg += durFila;
    }

    // ── ANCLA del reloj de pared: producción = la medianoche ajustada
    //    por la hora del SERVIDOR (la agenda es determinista y todos
    //    los TVs avanzan JUNTOS aunque el reloj local esté mal);
    //    modelo de pruebas GAS (?tv=N) = el momento del montaje (la
    //    fila 1 arranca al abrir, para ensayar).
    if (window.BANNERTV_TV) {
      EPOCA = Date.now();
    } else {
      var ajustado = new Date(Date.now() + offsetActual);
      ajustado.setHours(0, 0, 0, 0);
      EPOCA = ajustado.getTime();
    }
    filaActual = -1;

    if (totalCicloSeg <= 0) {
      avisar('La Pizarra no asigna ninguna pieza activa a este TV', true);
      return;
    }
    clearInterval(filaTimer);
    filaTimer = setInterval(function () { revisarFila(); }, 500);
    revisarFila();
    avisar('Sincronizado · ' + filasMias.length + ' fila(s)');
  }

  // ── Duración de una pieza: la DURACION del POSTJSON (metadatos del
  //    archivo, llenada por el admin — en la marquesina se mide el
  //    texto real con el diseño al guardar) con reglas de respaldo.
  function durDe(post) {
    if (post.duracion > 0) return post.duracion;
    if (post.tipo === 'marquesina') {
      var vel = post.velocidad || VEL_DEFECTO;
      return Math.max(10, Math.round((String(post.contenido || '').length * MARQ_ANCHO_CHAR) / vel));
    }
    if (post.tipo === 'imagen') return PASO_SEG;
    return VIDEO_SEG_DEFECTO;   // video sin duración en la BD
  }

  // ── Fila vigente por reloj de pared (todos los TVs calculan la misma)
  function filaVigente() {
    var fase = ((Date.now() - EPOCA) / 1000) % totalCicloSeg;
    var acumulado = 0;
    for (var i = 0; i < filasDur.length; i++) {
      acumulado += filasDur[i];
      if (fase < acumulado) return i;
    }
    return filasDur.length - 1;
  }

  function revisarFila() {
    var idx = filaVigente();
    if (idx !== filaActual) mostrarFila(idx);
  }

  // ── Inicio de la fila vigente en segundos (para congelar videos)
  function inicioDeFila(idx) {
    var inicio = 0;
    for (var i = 0; i < idx; i++) inicio += filasDur[i];
    return inicio;
  }

  function hallarPost(posts, ref) {
    if (!posts) return null;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id === ref) return posts[i];
    }
    return null;
  }

  // ── Vacío: el TV sin pieza en la fila vigente (regla del modelo:
  //    muestra «Vacío» y no detiene el ciclo)
  // ── Limpia las diapositivas (pausando vídeos) cuando la fila entra
  //    en banda o marquesina: nada de nodos viejos escondidos
  function limpiarSlides() {
    var videos = $slides.querySelectorAll('video');
    for (var v = 0; v < videos.length; v++) {
      try { videos[v].pause(); } catch (e) {}
    }
    $slides.innerHTML = '';
  }

  function mostrarVacio() {
    pararBanda();
    limpiarBandaNodos();
    limpiarSlides();
    $panoBox.style.display = 'none';
    $slides.style.display = 'none';
    $cintillo.style.display = 'none';
    if (!vacioNodo) {
      vacioNodo = document.createElement('div');
      vacioNodo.id = 'vacio';
      vacioNodo.innerHTML = '<span class="ic">⚠</span><span>Vacío</span>';
      document.body.appendChild(vacioNodo);
    }
    vacioNodo.style.display = 'flex';
  }

  function ocultarVacio() {
    if (vacioNodo) vacioNodo.style.display = 'none';
  }

  // ── Una FILA del ciclo: mi card (o Vacío) — el avance lo marca el
  //    reloj de pared (revisarFila), no un temporizador propio
  function mostrarFila(idx) {
    filaActual = idx;
    pararBanda();
    limpiarBandaNodos();
    ocultarVacio();

    var mia = filasMias[idx];

    if (!mia) {
      mostrarVacio();
      return;
    }

    var post = mia.post;
    var esBanda = mia.grupo > 1;

    if (esBanda || post.tipo === 'marquesina' || post.tipo === 'texto') limpiarSlides();

    if (post.tipo === 'marquesina' || post.tipo === 'texto') {
      limpiarSlides();
      montarMarquesina(post, mia);
    } else if (post.tipo === 'video') {
      if (esBanda) montarVideoBanda(post, mia); else montarVideoSlide(post);
    } else {
      if (esBanda) montarImagenBanda(post, mia); else montarImagenSlide(post);
    }

    // cintillo: SOLO Imagen y Video (regla del modelo PIZARRAJSON)
    if (post.tipo === 'marquesina') cintilloMostrar(null);
    else cintilloMostrar(post.cintillo);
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
    video.loop = false;                 // congela en su último frame hasta que la fila avance
    video.setAttribute('playsinline', 'playsinline');
    video.preload = 'auto';
    video.src = post.url;
    video.onerror = function () { avisar('Vídeo no carga: ' + post.id, true); };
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
          // vídeo de la fila: reproduce desde el INICIO de la fila
          // (reloj de pared) y se CONGELA en su último frame hasta que
          // la fila avance — sincronizado entre los TVs del grupo
          var dur = video.duration || 0;
          if (dur > 0) {
            var dentroFila = Math.max(0, ahora - inicioDeFila(filaActual));
            var esperado = Math.min(dentroFila, dur - 0.05);
            if (Math.abs(nodo.currentTime - esperado) > 0.5) {
              try { nodo.currentTime = esperado; } catch (e2) {}
            }
          }
        }
      );
      var arranque = video.play();
      if (arranque && arranque.catch) arranque.catch(function () {});
    };
    video.src = post.url;
  }

  // ── Marquesina: el TEXTO de CONTENIDO como letras grandes con su
  //    DISEÑO del catálogo (colorFondo, colorFuente, tipografia, peso,
  //    tamaño); en grupo fluye por los TV del grupo y en TV única
  //    recorre la pantalla. Sin diseño: aspecto de siempre.
  function montarMarquesina(post, paso) {
    $slides.style.display = 'none';
    $panoBox.style.display = 'block';
    $panoImg.style.display = 'none';

    var g = geometriaBanda(paso);
    var d = post.diseno || null;
    function aplicarEstilos(nodo) {
      if (!d) return;
      if (d.colorFondo) nodo.style.background = d.colorFondo;
      if (d.colorFuente) nodo.style.color = d.colorFuente;
      if (d.tipografia) nodo.style.fontFamily = "'" + d.tipografia + "', sans-serif";
      if (d.peso) nodo.style.fontWeight = String(d.peso);
      if (d.tamano) nodo.style.fontSize = d.tamano;
    }
    var tile = document.createElement('div');
    tile.className = 'texto-banda';
    tile.style.paddingRight = ESPACIO_TILE + 'px';
    aplicarEstilos(tile);
    tile.appendChild(textoConAcentos(post.contenido || post.nombre || post.id));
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
        aplicarEstilos(clon);
        clon.appendChild(textoConAcentos(post.contenido || post.nombre || post.id));
        return clon;
      }
    );
  }

  // ── El énfasis *así* de la BD se renderiza en NEGRITA sin color
  //    (orden del dueño: el naranja no es de esta app; texto escapado:
  //    nodos, jamás innerHTML)
  function textoConAcentos(texto) {
    var frag = document.createDocumentFragment();
    var partes = String(texto).split('*');
    for (var i = 0; i < partes.length; i++) {
      if (!partes[i]) continue;
      var span = document.createElement('span');
      span.textContent = partes[i];
      if (i % 2 === 1) span.className = 'aco';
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
