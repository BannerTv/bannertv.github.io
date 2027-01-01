/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Admin_Post_Script.html
ESPEJO GITHUB:   github/js/Admin_Post_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Procesos de Post del panel: galería con miniaturas de Drive, modal de creación/edición con CONTENIDO dual (URL de Drive o texto de la marquesina), chips del catálogo MARQUESJSON con miniatura del modelo elegido, duración de la marquesina medida con el diseño, botón Actualizar (Guardar queda reservado a la programación) y eliminación con protección de ciclo.
VERSIÓN:         1.1
DEPENDENCIAS:    Admin_CSS.html (estilos), Admin_Script.html o admin.html (window.BannerAdmin: estado, llamar, marcarDirty, toast, drag), Admin_Pizarra_Script.html (recarga el tablero cuando cambia la galería)
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var postEditando = null;
  var tipoSeleccionado = 'Imagen';
  var $galeriaList = null;
  var $modal = null;

  window.AdminPost = {

    init: function ($lista) {
      $galeriaList = $lista;
      this.construirModal();
    },

    // ── Galería: TODAS las piezas, con miniatura, info y acciones
    renderGaleria: function () {
      $galeriaList.innerHTML = '';
      var posts = window.BannerAdmin.estado.posts;
      if (!posts.length) {
        var vacio = document.createElement('div');
        vacio.className = 'post-vacio';
        vacio.textContent = 'No hay Posts todavía. Crea el primero con el botón.';
        $galeriaList.appendChild(vacio);
        return;
      }
      posts.forEach(function (post) {
        $galeriaList.appendChild(AdminPost.renderCardGaleria(post));
      });
    },

    renderCardGaleria: function (post) {
      var card = document.createElement('div');
      card.className = 'galeria-card';
      card.draggable = true;
      card.dataset.idpost = post.idpost;
      card.dataset.tipo = this.tipoSlug(post.tipo);

      card.appendChild(this.crearThumb(post, 48));
      card.appendChild(this.crearCardInfo(post));

      var actions = document.createElement('div');
      actions.className = 'galeria-actions';

      var btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'gal-action';
      btnEdit.innerHTML = '✎';
      btnEdit.title = 'Editar';
      btnEdit.addEventListener('click', function (e) {
        e.stopPropagation();
        AdminPost.abrirModalPost(post);
      });
      actions.appendChild(btnEdit);

      var btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'gal-action gal-del';
      btnDel.innerHTML = '✕';
      btnDel.title = 'Eliminar';
      btnDel.addEventListener('click', function (e) {
        e.stopPropagation();
        AdminPost.eliminarPost(post.idpost);
      });
      actions.appendChild(btnDel);

      card.appendChild(actions);

      card.addEventListener('dragstart', function (e) {
        window.BannerAdmin.drag.actual = { origen: 'galeria', idpost: post.idpost };
        e.dataTransfer.setData('text/plain', 'galeria:' + post.idpost);
        e.dataTransfer.effectAllowed = 'copy';
        window.BannerAdmin.ghost.crear(post, e);
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        window.BannerAdmin.ghost.limpiar();
        window.BannerAdmin.drag.actual = null;
      });

      return card;
    },

    // ── Helpers de pieza (consumidos también por la Pizarra)
    hallarPost: function (id) {
      var posts = window.BannerAdmin.estado.posts;
      for (var i = 0; i < posts.length; i++) {
        if (posts[i].idpost === id) return posts[i];
      }
      return null;
    },

    tipoSlug: function (tipo) {
      var t = String(tipo || '').toLowerCase();
      if (t === 'marquesina') return 'marquesina';
      if (t === 'video') return 'video';
      return 'imagen';
    },

    tipoTagClase: function (tipo) { return 'tag-' + this.tipoSlug(tipo); },

    tipoBadgeTexto: function (tipo) {
      var t = String(tipo || '').toLowerCase();
      if (t === 'marquesina') return 'Marquesina';
      if (t === 'video') return 'Video';
      return 'Imagen';
    },

    nombreDePost: function (post) {
      if (post.nombre) return post.nombre;
      if (post.tipo === 'Marquesina' && post.contenido) return post.contenido;
      return 'Archivo ' + String(post.idpost || '').substring(0, 6);
    },

    crearCardInfo: function (post) {
      var info = document.createElement('div');
      info.className = 'card-info';

      var titulo = document.createElement('div');
      titulo.className = 'titulo';
      titulo.textContent = this.nombreDePost(post);
      titulo.title = this.nombreDePost(post);
      info.appendChild(titulo);

      if (post.cintillo) {
        var cLine = document.createElement('div');
        cLine.className = 'cintillo-linea';
        var lbl = document.createElement('span');
        lbl.className = 'lbl';
        lbl.textContent = 'Cintillo:';
        cLine.appendChild(lbl);
        var txt = document.createElement('span');
        txt.className = 'txt';
        txt.textContent = post.cintillo;
        cLine.appendChild(txt);
        info.appendChild(cLine);
      }

      var tag = document.createElement('span');
      tag.className = 'tipo-tag ' + this.tipoTagClase(post.tipo);
      tag.textContent = this.tipoBadgeTexto(post.tipo);
      info.appendChild(tag);

      return info;
    },

    crearThumb: function (post, size) {
      var wrap = document.createElement('div');
      wrap.className = 'thumb';
      if (size) { wrap.style.width = size + 'px'; wrap.style.height = size + 'px'; }

      var slug = this.tipoSlug(post.tipo);
      if (slug !== 'marquesina' && post.thumb) {
        var img = document.createElement('img');
        img.src = post.thumb;
        img.alt = post.tipo;
        img.onerror = function () {
          img.style.display = 'none';
          var fb = document.createElement('div');
          fb.className = 'thumb-fallback fb-' + (slug === 'video' ? 'vid' : 'img');
          fb.textContent = post.tipo;
          wrap.appendChild(fb);
        };
        wrap.appendChild(img);
      } else {
        var fb = document.createElement('div');
        fb.className = 'thumb-fallback fb-' + (slug === 'marquesina' ? 'marq' : (slug === 'video' ? 'vid' : 'img'));
        fb.textContent = slug === 'marquesina' ? 'Aa' : post.tipo;
        fb.style.fontSize = slug === 'marquesina' ? '16px' : '9px';
        wrap.appendChild(fb);
      }
      return wrap;
    },

    // ── MODAL: creación y edición de piezas (construido dinámico)
    construirModal: function () {
      $modal = document.createElement('div');
      $modal.className = 'modal-overlay';
      $modal.id = 'modal-post';

      var caja = document.createElement('div');
      caja.className = 'modal';

      var head = document.createElement('div');
      head.className = 'modal-head';
      var h3 = document.createElement('h3');
      h3.id = 'modal-post-title';
      h3.textContent = 'Nuevo Post';
      head.appendChild(h3);
      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'modal-close';
      close.textContent = '✕';
      close.addEventListener('click', function () { AdminPost.cerrarModal(); });
      head.appendChild(close);
      caja.appendChild(head);

      var body = document.createElement('div');
      body.className = 'modal-body';
      caja.appendChild(body);

      function campo(id, etiqueta, tipo, placeholder) {
        var div = document.createElement('div');
        div.className = 'modal-field';
        div.id = id;
        var lbl = document.createElement('label');
        lbl.textContent = etiqueta;
        div.appendChild(lbl);
        var el;
        if (tipo === 'textarea') {
          el = document.createElement('textarea');
          el.rows = 2;
        } else {
          el = document.createElement('input');
          el.type = 'text';
        }
        el.id = id.replace('field-', 'f-');
        el.placeholder = placeholder || '';
        div.appendChild(el);
        return div;
      }

      body.appendChild(campo('field-nombre', 'NOMBRE de la pieza', 'text', 'Ej: Promo Navidad'));

      var divTipo = document.createElement('div');
      divTipo.className = 'modal-field';
      var lblTipo = document.createElement('label');
      lblTipo.textContent = 'TIPO';
      divTipo.appendChild(lblTipo);
      var tipoCards = document.createElement('div');
      tipoCards.className = 'tipo-cards';
      tipoCards.id = 'tipo-cards';
      ['Imagen', 'Video', 'Marquesina'].forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tipo-card';
        b.setAttribute('data-tipo', t);
        b.textContent = t;
        tipoCards.appendChild(b);
      });
      divTipo.appendChild(tipoCards);
      body.appendChild(divTipo);

      body.appendChild(campo('field-contenido', 'CONTENIDO — URL de Drive', 'text', 'https://drive.google.com/file/d/...'));
      body.appendChild(campo('field-vel', 'VELOCIDADMAX px/s (banda y marquesina)', 'text', '500'));
      body.appendChild(campo('field-cint', 'Cintillo inferior (opcional, Imagen/Video)', 'textarea', 'Texto del cintillo inferior'));

      // ── MARQUESINA · chips del catálogo MARQUESJSON + miniatura del
      //    modelo elegido (P1 del dueño); oculto salvo tipo Marquesina
      var divMarq = document.createElement('div');
      divMarq.className = 'modal-field';
      divMarq.id = 'field-marq';
      divMarq.style.display = 'none';
      var lblMarq = document.createElement('label');
      lblMarq.textContent = 'MODELO del catálogo (MARQUESJSON)';
      divMarq.appendChild(lblMarq);
      var chips = document.createElement('div');
      chips.className = 'marq-chips';
      chips.id = 'marq-chips';
      divMarq.appendChild(chips);
      var mini = document.createElement('div');
      mini.className = 'marq-mini';
      mini.innerHTML = '<div class="mini-pantalla" id="marq-mini-pantalla"></div>' +
        '<div class="mini-etiqueta" id="marq-mini-etiqueta"></div>';
      divMarq.appendChild(mini);
      body.appendChild(divMarq);

      var actions = document.createElement('div');
      actions.className = 'modal-actions';
      var cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn btn-secondary';
      cancel.id = 'modal-post-cancel';
      cancel.textContent = 'Cancelar';
      cancel.addEventListener('click', function () { AdminPost.cerrarModal(); });
      actions.appendChild(cancel);
      var save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn btn-primary';
      save.id = 'modal-post-save';
      save.textContent = 'Actualizar';
      save.addEventListener('click', function () { AdminPost.guardarDesdeModal(); });
      actions.appendChild(save);
      body.appendChild(actions);

      $modal.appendChild(caja);
      document.body.appendChild($modal);

      $modal.querySelector('#f-contenido').addEventListener('input', function () {
        if (tipoSeleccionado === 'Marquesina') AdminPost.pintarMini();
      });
      $modal.addEventListener('click', function (e) {
        if (e.target === $modal) AdminPost.cerrarModal();
      });
      tipoCards.addEventListener('click', function (e) {
        var btn = e.target.closest('.tipo-card');
        if (btn) AdminPost.setTipoModal(btn.getAttribute('data-tipo'));
      });
    },

    setTipoModal: function (t) {
      tipoSeleccionado = t;
      var cards = $modal.querySelectorAll('.tipo-card');
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].getAttribute('data-tipo') === t) cards[i].classList.add('selected');
        else cards[i].classList.remove('selected');
      }
      var campoCont = $modal.querySelector('#field-contenido');
      campoCont.querySelector('label').textContent = t === 'Marquesina'
        ? 'CONTENIDO — Texto de la marquesina'
        : 'CONTENIDO — URL de Drive';
      campoCont.querySelector('input').placeholder = t === 'Marquesina'
        ? 'Texto que se mostrará en los TVs'
        : 'https://drive.google.com/file/d/...';
      $modal.querySelector('#field-marq').style.display = t === 'Marquesina' ? '' : 'none';
      $modal.querySelector('#field-cint').style.display = t !== 'Marquesina' ? '' : 'none';
      this.pintarMini();
    },

    // ── CHIPS del catálogo (color normal; la miniatura muestra el
    //    modelo) + MINIATURA con el texto y el idMarquesina elegido
    marqSeleccionado: '',
    pintarChips: function () {
      var chips = $modal.querySelector('#marq-chips');
      chips.innerHTML = '';
      var catalogo = (window.BannerAdmin.estado.marquesinas || []);
      var self = this;
      if (!catalogo.length) {
        var vacio = document.createElement('span');
        vacio.className = 'marq-vacio';
        vacio.textContent = 'El catálogo MARQUESJSON de Setup está vacío';
        chips.appendChild(vacio);
        return;
      }
      catalogo.forEach(function (m) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'marq-chip' + (m.nombre === self.marqSeleccionado ? ' selected' : '');
        b.textContent = m.nombre;
        b.addEventListener('click', function () {
          self.marqSeleccionado = m.nombre;
          self.pintarChips();
          self.pintarMini();
        });
        chips.appendChild(b);
      });
    },
    disenoSeleccionado: function () {
      var catalogo = (window.BannerAdmin.estado.marquesinas || []);
      for (var i = 0; i < catalogo.length; i++) {
        if (catalogo[i].nombre === this.marqSeleccionado) return catalogo[i].diseno;
      }
      return null;
    },
    pintarMini: function () {
      var pantalla = $modal.querySelector('#marq-mini-pantalla');
      var etiqueta = $modal.querySelector('#marq-mini-etiqueta');
      if (!pantalla) return;
      var d = this.disenoSeleccionado();
      var texto = ($modal.querySelector('#f-contenido') || { value: '' }).value.trim();
      pantalla.innerHTML = '';
      var linea = document.createElement('div');
      linea.className = 'mini-linea';
      linea.textContent = texto || 'Texto de la marquesina';
      if (d) {
        if (d.colorFondo) pantalla.style.background = d.colorFondo;
        if (d.colorFuente) linea.style.color = d.colorFuente;
        if (d.tipografia) linea.style.fontFamily = "'" + d.tipografia + "', sans-serif";
        if (d.peso) linea.style.fontWeight = String(d.peso);
        var px = parseFloat(d.tamano) || 237;
        linea.style.fontSize = Math.max(10, Math.min(16, px / 30)) + 'px';
      } else {
        pantalla.style.background = '#000';
        linea.style.color = '#fff';
        linea.style.fontSize = '12px';
      }
      pantalla.appendChild(linea);
      etiqueta.textContent = this.marqSeleccionado ? 'Modelo: ' + this.marqSeleccionado : 'Modelo: por defecto';
    },

    // ── Duración EXACTA de la marquesina: el texto se pinta oculto con
    //    el CSS del diseño y se mide su ancho real (aprobado por el dueño)
    medirMarquesina: function (texto, diseno, velocidad) {
      var medidor = document.getElementById('medidor-marquesina');
      if (!medidor) {
        medidor = document.createElement('div');
        medidor.id = 'medidor-marquesina';
        medidor.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0';
        document.body.appendChild(medidor);
      }
      if (diseno && diseno.tipografia) medidor.style.fontFamily = "'" + diseno.tipografia + "', sans-serif";
      else medidor.style.fontFamily = 'system-ui, sans-serif';
      medidor.style.fontWeight = (diseno && diseno.peso) ? String(diseno.peso) : '700';
      medidor.style.fontSize = (diseno && diseno.tamano) ? diseno.tamano : '237px';
      medidor.textContent = texto;
      var ancho = medidor.offsetWidth || (texto.length * ((window.BannerConstantes && window.BannerConstantes.player.marqAnchoChar) || 132));
      var vel = velocidad || ((window.BannerConstantes && window.BannerConstantes.player.velDefecto) || 100);
      return Math.max(10, Math.round(ancho / vel));
    },

    abrirModalPost: function (post) {
      postEditando = post || null;
      $modal.querySelector('#modal-post-title').textContent = post ? 'Editar Post' : 'Nuevo Post';
      $modal.querySelector('#f-nombre').value = post ? (post.nombre || '') : '';
      $modal.querySelector('#f-contenido').value = post ? (post.contenido || '') : '';
      this.marqSeleccionado = post ? (post.idmarquesina || '') : '';
      this.pintarChips();
      this.pintarMini();
      $modal.querySelector('#f-vel').value = post ? (post.velocidadmax || 100) : 100;
      $modal.querySelector('#f-cint').value = post ? (post.cintillo || '') : '';
      this.setTipoModal(post ? post.tipo : 'Imagen');
      $modal.classList.add('show');
    },

    cerrarModal: function () {
      $modal.classList.remove('show');
      postEditando = null;
    },

    extraerIdDrive: function (url) {
      if (!url) return '';
      var m = url.match(/\/file\/d\/([A-Za-z0-9_-]+)/)
        || url.match(/[?&]id=([A-Za-z0-9_-]+)/)
        || url.match(/\/d\/([A-Za-z0-9_-]+)/);
      return m ? m[1] : '';
    },

    // ── Guardar desde el modal: la DURACION del video se lee de los
    //    METADATOS del archivo aquí (el admin sabe leerla — orden del
    //    dueño); la marquesina se calcula con texto/velocidad; imagen
    //    = 10 s. Nada queda a cargo del TV aislado.
    guardarDesdeModal: function () {
      var tipo = tipoSeleccionado;
      var nombre = $modal.querySelector('#f-nombre').value.trim();
      var contenido = $modal.querySelector('#f-contenido').value.trim();
      var velocidad = Number($modal.querySelector('#f-vel').value) || 100;
      var cintillo = $modal.querySelector('#f-cint').value.trim();

      if (!nombre) { alert('Escribe el NOMBRE de la pieza.'); return; }
      if (tipo === 'Marquesina' && !contenido) {
        alert('El CONTENIDO es obligatorio para tipo Marquesina.');
        return;
      }
      var idDrive = this.extraerIdDrive(contenido);
      if (tipo !== 'Marquesina' && !idDrive) {
        alert('La URL de Drive no es válida.');
        return;
      }

      var duracion;
      if (tipo === 'Video') duracion = 0;   // llega de los metadatos abajo
      else if (tipo === 'Marquesina') duracion = this.medirMarquesina(contenido, this.disenoSeleccionado(), velocidad);
      else duracion = (window.BannerConstantes && window.BannerConstantes.admin.imagenSeg) || 10;

      var self = this;
      var enviar = function (durFinal) {
        var datos = {
          idpost: postEditando ? postEditando.idpost : '',
          idpartner: (window.BannerAdmin.estado.partner || {}).id || '',
          nombre: nombre,
          tipo: tipo,
          contenido: contenido,
          idmarquesina: tipo === 'Marquesina' ? (this.marqSeleccionado || '') : '',
          velocidadmax: velocidad,
          duracion: durFinal || duracion,
          cintillo: cintillo,
          estado: postEditando ? postEditando.estado : 'Activo'
        };
        window.BannerAdmin.llamar('guardarPost', datos, function (resp) {
          if (resp && resp.status === 'ok') {
            window.BannerAdmin.toast('Post guardado');
            window.BannerAdmin.cargar();
          } else {
            alert('Error: ' + ((resp && resp.message) || 'desconocido'));
          }
        }, function (err) {
          alert('Error de red: ' + (err && err.message ? err.message : 'sin detalle'));
        });
      };

      if (tipo === 'Video' && idDrive) {
        var v = document.createElement('video');
        v.preload = 'metadata';
        var listo = false;
        v.onloadedmetadata = function () {
          if (listo) return;
          listo = true;
          enviar(Math.round(v.duration) || 0);
        };
        v.onerror = function () { if (!listo) { listo = true; enviar(0); } };
        setTimeout(function () { if (!listo) { listo = true; enviar(0); } }, 5000);
        v.src = 'https://lh3.googleusercontent.com/d/' + idDrive;
        return;
      }
      enviar(duracion);
    },

    eliminarPost: function (idpost) {
      if (!confirm('¿Eliminar este Post de la Galería?')) return;
      var enCiclo = false;
      window.BannerAdmin.estado.filas.forEach(function (fila) {
        if (fila && fila.some(function (c) { return c.ref === idpost; })) enCiclo = true;
      });
      if (enCiclo) {
        alert('El Post está en la Pizarra. Quítalo del ciclo antes de eliminarlo.');
        return;
      }
      window.BannerAdmin.llamar('eliminarPost', { idpost: idpost }, function (resp) {
        if (resp && resp.status === 'ok') {
          window.BannerAdmin.toast('Post eliminado');
          window.BannerAdmin.cargar();
        } else {
          alert('Error: ' + ((resp && resp.message) || 'desconocido'));
        }
      }, function (err) {
        alert('Error de red: ' + (err && err.message ? err.message : 'sin detalle'));
      });
    }
  };
})();
