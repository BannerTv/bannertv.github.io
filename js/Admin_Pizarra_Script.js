/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Admin_Pizarra_Script.html
ESPEJO GITHUB:   github/js/Admin_Pizarra_Script.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Procesos de Pizarra del panel: tablero matriz que NACE pintado con cantidadTv columnas (encendidas con icono SVG, apagadas con icono SVG y nombre, y las SIN ASIGNAR siempre a la derecha con su botón Registrar Tv), compactación automática al quitar, drag & drop de cards, resize sobre TVs contiguas, insertar/mover filas y columnas, y GUARDAR CAMBIOS que envía la programación completa EN LOTE (flota pendiente + PIZARRAJSON) — nada toca las tablas hasta el botón Guardar.
VERSIÓN:         1.2
DEPENDENCIAS:    Admin_CSS.html (estilos), Iconos.html (SVG del TV), Admin_Script.html o admin.html (window.BannerAdmin: estado, llamar, marcarDirty, toast, drag), Admin_Post_Script.html (hallarPost, thumbs, info de card)
════════════════════════════════════════════════════════════════════*/

(function () {
  'use strict';

  var $boardHead = null;
  var $rows = null;

  var CELL_W = 138;
  var GAP = 6;
  var CARD_INSET = 8;

  window.AdminPizarra = {

    init: function ($head, $contenedorFilas) {
      $boardHead = $head;
      $rows = $contenedorFilas;
      document.addEventListener('dragover', function (e) {
        window.BannerAdmin.ghost.mover(e.clientX, e.clientY);
      });
    },

    // ── Tablero: NACE pintado con EXACTAMENTE cantidadTv columnas
    //    (P4 del dueño): encendidas, apagadas o sin asignar; las sin
    //    asignar SIEMPRE a la derecha (la compactación al quitar es
    //    automática: quitar = sacar de la lista y el hueco corre al
    //    final).
    renderBoard: function () {
      var tvs = window.BannerAdmin.estado.tvs;
      var flota = window.BannerAdmin.estado.flota || { limite: tvs.length, registrados: tvs.length };
      var total = (flota.limite > 0) ? flota.limite : tvs.length;

      $boardHead.innerHTML = '';
      $boardHead.style.setProperty('--num-tvs', total);

      var ctrl = document.createElement('div');
      ctrl.className = 'head-ctrl';
      $boardHead.appendChild(ctrl);

      var grupo = document.createElement('div');
      grupo.className = 'grupo-tvs';
      $boardHead.appendChild(grupo);

      for (var i = 0; i < total; i++) {
        $boardHead.appendChild(AdminPizarra.crearHeadTV(tvs[i] || null));
      }

      $rows.innerHTML = '';
      $rows.style.setProperty('--num-tvs', total);
      $rows.appendChild(this.crearInsertRow(-1));
      var filas = window.BannerAdmin.estado.filas;
      filas.forEach(function (fila, idx) {
        $rows.appendChild(AdminPizarra.renderRow(fila, idx));
        $rows.appendChild(AdminPizarra.crearInsertRow(idx));
      });
    },

    // ── Cabecera de UNA columna: TV registrado → [SVG encendido/
    //    apagado] + nombre + acciones; SIN TV → [SVG apagado] + botón
    //    Registrar Tv (misma apariencia del botón Agregar fila, P6.2)
    crearHeadTV: function (tv) {
      var lbl = document.createElement('div');
      lbl.className = 'head-tv';
      if (!tv) {
        lbl.classList.add('slot-libre');
        var iconoLibre = document.createElement('span');
        iconoLibre.className = 'tv-icono';
        iconoLibre.innerHTML = window.BannerIconos.tvApagado();
        lbl.appendChild(iconoLibre);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-registrar';
        btn.title = 'Registrar un TV y asignarlo a esta columna';
        btn.innerHTML = '<span class="plus">+</span><span class="label">Registrar Tv</span>';
        btn.addEventListener('click', function () {
          window.BannerAdmin.registrarTV();
        });
        lbl.appendChild(btn);
        return lbl;
      }
      var fila1 = document.createElement('span');
      fila1.className = 'tv-linea';
      var icono = document.createElement('span');
      icono.className = 'tv-icono';
      icono.innerHTML = tv.enLinea ? window.BannerIconos.tvEncendido() : window.BannerIconos.tvApagado();
      icono.title = tv.enLinea ? 'En línea' : 'Desconectado (apagado o dañado)';
      fila1.appendChild(icono);
      var nom = document.createElement('span');
      nom.textContent = tv.nombre;
      nom.title = tv.nombre + (tv.enLinea ? ' · en línea' : ' · desconectado');
      fila1.appendChild(nom);
      lbl.appendChild(fila1);

      var acciones = document.createElement('span');
      acciones.className = 'tv-acciones';
      var idxTv = window.AdminPizarra.hallarTvIndex(tv.id);
      acciones.appendChild(AdminPizarra.crearAccion('✎', 'Renombrar este TV', function () {
        window.BannerAdmin.editarTV(tv);
      }));
      acciones.appendChild(AdminPizarra.crearAccion('✕', 'Quitar este TV (y su programación del ciclo)', function () {
        window.BannerAdmin.quitarTV(tv);
      }, 'tv-del'));
      acciones.appendChild(AdminPizarra.crearAccion('←', 'Mover la columna a la izquierda', function () {
        window.AdminPizarra.moverColumna(tv.id, 'izquierda');
      }, null, idxTv <= 0));
      acciones.appendChild(AdminPizarra.crearAccion('→', 'Mover la columna a la derecha', function () {
        window.AdminPizarra.moverColumna(tv.id, 'derecha');
      }, null, idxTv < 0 || idxTv >= window.BannerAdmin.estado.tvs.length - 1));
      lbl.appendChild(acciones);
      return lbl;
    },

    crearAccion: function (icono, titulo, alClic, claseExtra, deshabilitado) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tv-accion' + (claseExtra ? ' ' + claseExtra : '');
      b.innerHTML = icono;
      b.title = titulo;
      if (deshabilitado) b.disabled = true;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        alClic();
      });
      return b;
    },

    crearInsertRow: function (despuesDe) {
      var div = document.createElement('div');
      div.className = 'insert-row';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'insert-btn';
      btn.innerHTML = '<span class="plus">+</span><span class="label">Insertar fila</span>';
      btn.title = 'Agregar una fila vacía en esta posición';
      btn.addEventListener('click', function () { AdminPizarra.insertarFilaVacia(despuesDe + 1); });
      div.appendChild(btn);
      var line = document.createElement('div');
      line.className = 'insert-line';
      div.appendChild(line);
      return div;
    },

    filaVacia: function (fila) { return !fila || fila.length === 0; },

    hayFilaVacia: function () {
      var filas = window.BannerAdmin.estado.filas;
      for (var i = 0; i < filas.length; i++) if (this.filaVacia(filas[i])) return true;
      return false;
    },

    renderRow: function (fila, idx) {
      var row = document.createElement('div');
      row.className = 'row';
      row.dataset.rowIdx = idx;
      if (this.filaVacia(fila)) row.classList.add('empty');

      var rowLine = document.createElement('div');
      rowLine.className = 'row-line';

      var numCol = document.createElement('div');
      numCol.className = 'row-num-col';

      var btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'row-btn';
      btnUp.innerHTML = '↑';
      btnUp.title = 'Subir fila';
      btnUp.disabled = idx === 0;
      btnUp.addEventListener('click', function () { AdminPizarra.moverFila(idx, idx - 1); });
      numCol.appendChild(btnUp);

      var btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'row-btn';
      btnDown.innerHTML = '↓';
      btnDown.title = 'Bajar fila';
      btnDown.disabled = idx === window.BannerAdmin.estado.filas.length - 1;
      btnDown.addEventListener('click', function () { AdminPizarra.moverFila(idx, idx + 1); });
      numCol.appendChild(btnDown);

      var btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'row-btn row-del';
      btnDel.innerHTML = '✕';
      btnDel.title = 'Eliminar fila';
      btnDel.addEventListener('click', function () {
        AdminPizarra.eliminarFila(idx);
      });
      numCol.appendChild(btnDel);

      rowLine.appendChild(numCol);

      var flota = window.BannerAdmin.estado.flota || { limite: window.BannerAdmin.estado.tvs.length };
      var total = (flota.limite > 0) ? flota.limite : window.BannerAdmin.estado.tvs.length;
      for (var t = 0; t < total; t++) {
        rowLine.appendChild(AdminPizarra.renderCell(window.BannerAdmin.estado.tvs[t] || null, t, fila, idx));
      }

      var layer = document.createElement('div');
      layer.className = 'card-layer';
      rowLine.appendChild(layer);

      if (!this.filaVacia(fila)) {
        fila.forEach(function (cardData, cardIdx) {
          layer.appendChild(AdminPizarra.crearCardPizarra(cardData, idx, cardIdx));
        });
      }

      row.appendChild(rowLine);
      return row;
    },

    renderCell: function (tv, tvIdx, fila, idx) {
      var cell = document.createElement('div');
      cell.className = 'tv-cell';
      if (!tv) {
        cell.classList.add('sin-asignar');
        var avisoSin = document.createElement('span');
        avisoSin.className = 'aviso-vacio';
        avisoSin.innerHTML = '<span>Sin asignar</span>';
        cell.appendChild(avisoSin);
        return cell;
      }
      cell.dataset.tvId = tv.id;
      cell.dataset.rowIdx = idx;
      cell.dataset.tvIdx = tvIdx;

      var ocupada = this.celdaOcupadaEnFila(fila, tvIdx);
      if (!ocupada) {
        cell.classList.add('off');
        var aviso = document.createElement('span');
        aviso.className = 'aviso-vacio';
        aviso.innerHTML = '<span class="ic">⚠</span><span>Vacío</span>';
        cell.appendChild(aviso);
      }

      cell.addEventListener('dragover', function (e) {
        var d = window.BannerAdmin.drag.actual;
        if (!d) return;
        e.preventDefault();
        var bloqueado = d.origen === 'galeria' && AdminPizarra.celdaOcupadaEnFila(fila, tvIdx);
        cell.classList.add(bloqueado ? 'drop-blocked' : 'drop-ok');
      });
      cell.addEventListener('dragleave', function () {
        cell.classList.remove('drop-ok', 'drop-blocked');
      });
      cell.addEventListener('drop', function (e) {
        e.preventDefault();
        cell.classList.remove('drop-ok', 'drop-blocked');
        AdminPizarra.manejarDropEnCelda(e, idx, tvIdx);
      });

      return cell;
    },

    celdaOcupadaEnFila: function (fila, tvIdx) {
      if (this.filaVacia(fila)) return false;
      var tv = window.BannerAdmin.estado.tvs[tvIdx];
      if (!tv) return false;
      for (var i = 0; i < fila.length; i++) {
        if (fila[i].tvs.indexOf(tv.id) >= 0) return true;
      }
      return false;
    },

    crearCardPizarra: function (cardData, rowIdx, cardIdx) {
      var post = window.AdminPost.hallarPost(cardData.ref);
      var card = document.createElement('div');
      card.className = 'pipe-card';
      card.dataset.rowIdx = rowIdx;
      card.dataset.cardIdx = cardIdx;
      card.draggable = true;

      var indices = cardData.tvs.map(function (id) { return window.AdminPizarra.hallarTvIndex(id); })
        .filter(function (i) { return i >= 0; });
      if (indices.length === 0) return card;

      var minIdx = Math.min.apply(null, indices);
      var maxIdx = Math.max.apply(null, indices);
      card.style.left = (minIdx * (CELL_W + GAP) + CARD_INSET) + 'px';
      card.style.width = ((maxIdx - minIdx + 1) * CELL_W + (maxIdx - minIdx) * GAP - (CARD_INSET * 2)) + 'px';
      card.style.top = CARD_INSET + 'px';
      card.style.bottom = CARD_INSET + 'px';
      card.style.height = 'auto';

      if (post) {
        card.dataset.tipo = window.AdminPost.tipoSlug(post.tipo);
        card.appendChild(window.AdminPost.crearThumb(post, 36));
        card.appendChild(window.AdminPost.crearCardInfo(post));
      } else {
        var info = document.createElement('div');
        info.className = 'card-info';
        var t = document.createElement('div');
        t.className = 'titulo';
        t.textContent = 'Post eliminado';
        t.style.color = 'var(--danger)';
        info.appendChild(t);
        card.appendChild(info);
      }

      var btnX = document.createElement('button');
      btnX.type = 'button';
      btnX.className = 'card-x';
      btnX.textContent = '✕';
      btnX.title = 'Quitar card del pipeline';
      btnX.addEventListener('click', function (e) {
        e.stopPropagation();
        window.BannerAdmin.estado.filas[rowIdx].splice(cardIdx, 1);
        window.BannerAdmin.marcarDirty();
        window.BannerAdmin.render();
      });
      card.appendChild(btnX);

      var resize = document.createElement('div');
      resize.className = 'card-resize';
      resize.title = 'Arrastrá para ampliar o reducir';
      resize.addEventListener('mousedown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        AdminPizarra.iniciarResize(card, rowIdx, cardIdx, minIdx, maxIdx);
      });
      card.appendChild(resize);

      card.addEventListener('dragstart', function (e) {
        window.BannerAdmin.drag.actual = { origen: 'pizarra', rowIdx: rowIdx, cardIdx: cardIdx };
        e.dataTransfer.setData('text/plain', 'pizarra:' + rowIdx + ':' + cardIdx);
        e.dataTransfer.effectAllowed = 'move';
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        window.BannerAdmin.ghost.limpiar();
        window.BannerAdmin.drag.actual = null;
      });

      return card;
    },

    hallarTvIndex: function (id) {
      var tvs = window.BannerAdmin.estado.tvs;
      for (var i = 0; i < tvs.length; i++) if (tvs[i] && tvs[i].id === id) return i;
      return -1;
    },

    manejarDropEnCelda: function (e, rowIdx, tvIdx) {
      var d = window.BannerAdmin.drag.actual;
      if (!d) return;
      var tv = window.BannerAdmin.estado.tvs[tvIdx];
      if (!tv) return;
      var tvId = tv.id;
      var fila = window.BannerAdmin.estado.filas[rowIdx];

      if (d.origen === 'galeria') {
        if (this.celdaOcupadaEnFila(fila, tvIdx)) { this.flashBloqueado(e.target); return; }
        if (this.filaVacia(fila)) {
          window.BannerAdmin.estado.filas[rowIdx] = [];
          fila = window.BannerAdmin.estado.filas[rowIdx];
        }
        fila.push({ tvs: [tvId], ref: d.idpost });
        window.BannerAdmin.marcarDirty();
        window.BannerAdmin.render();
        return;
      }

      if (d.origen === 'pizarra') {
        var cardOrigen = window.BannerAdmin.estado.filas[d.rowIdx][d.cardIdx];
        if (d.rowIdx === rowIdx && cardOrigen.tvs.indexOf(tvId) >= 0) return;

        var bloqueado = false;
        if (!this.filaVacia(fila)) {
          for (var i = 0; i < fila.length; i++) {
            if (d.rowIdx === rowIdx && i === d.cardIdx) continue;
            if (fila[i].tvs.indexOf(tvId) >= 0) { bloqueado = true; break; }
          }
        }
        if (bloqueado) { this.flashBloqueado(e.target); return; }

        window.BannerAdmin.estado.filas[d.rowIdx].splice(d.cardIdx, 1);
        if (this.filaVacia(window.BannerAdmin.estado.filas[rowIdx])) window.BannerAdmin.estado.filas[rowIdx] = [];
        window.BannerAdmin.estado.filas[rowIdx].push({ tvs: [tvId], ref: cardOrigen.ref });

        window.BannerAdmin.marcarDirty();
        window.BannerAdmin.render();
      }
    },

    flashBloqueado: function (el) {
      if (!el) return;
      el.classList.add('drop-blocked');
      setTimeout(function () { el.classList.remove('drop-blocked'); }, 350);
    },

    iniciarResize: function (card, rowIdx, cardIdx, minIdx, maxIdx) {
      var startX = null;
      var startMax = maxIdx;
      var preview = null;
      var self = this;

      function onMove(ev) {
        if (startX === null) startX = ev.clientX;
        var dx = ev.clientX - startX;
        var deltaCols = Math.round(dx / (CELL_W + GAP));
        var nuevoMax = Math.max(minIdx, Math.min((window.BannerAdmin.estado.flota ? window.BannerAdmin.estado.flota.limite : window.BannerAdmin.estado.tvs.length) - 1, startMax + deltaCols));

        var fila = window.BannerAdmin.estado.filas[rowIdx];
        var cabe = true;
        for (var i = 0; i < fila.length; i++) {
          if (i === cardIdx) continue;
          var idxs = fila[i].tvs.map(function (id) { return self.hallarTvIndex(id); });
          for (var j = 0; j < idxs.length; j++) {
            if (idxs[j] >= minIdx && idxs[j] <= nuevoMax) { cabe = false; break; }
          }
          if (!cabe) break;
        }
        if (!cabe) return;

        if (!preview) {
          preview = document.createElement('div');
          preview.className = 'resize-preview';
          card.parentNode.appendChild(preview);
        }
        preview.style.left = (minIdx * (CELL_W + GAP) + CARD_INSET) + 'px';
        preview.style.width = ((nuevoMax - minIdx + 1) * CELL_W + (nuevoMax - minIdx) * GAP - (CARD_INSET * 2)) + 'px';
        card._resizeMax = nuevoMax;
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (preview && preview.parentNode) preview.parentNode.removeChild(preview);
        if (card._resizeMax !== undefined) {
          var nuevosTvs = [];
          for (var i = minIdx; i <= card._resizeMax; i++) {
            var tv = window.BannerAdmin.estado.tvs[i];
            if (tv) nuevosTvs.push(tv.id);
          }
          window.BannerAdmin.estado.filas[rowIdx][cardIdx].tvs = nuevosTvs;
          window.BannerAdmin.marcarDirty();
          window.BannerAdmin.render();
        }
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },

    // ── Quitar una FILA: confirmación con alerta (P6.8: se perderá la
    //    programación contenida ahí) y compactación automática (la
    //    lista es una lista: las de abajo suben solas) — nada toca la
    //    BD hasta Guardar.
    eliminarFila: function (idx) {
      var piezas = window.BannerAdmin.estado.filas[idx] ? window.BannerAdmin.estado.filas[idx].length : 0;
      var mensaje = piezas > 0
        ? 'Se eliminará la fila ' + (idx + 1) + ' y se perderá la programación que contiene (' + piezas + ' pieza(s)). ¿Continuar?'
        : '¿Eliminar la fila ' + (idx + 1) + '?';
      if (!confirm(mensaje)) return;
      window.BannerAdmin.estado.filas.splice(idx, 1);
      window.BannerAdmin.marcarDirty();
      window.BannerAdmin.render();
    },

    moverFila: function (desde, hasta) {
      if (hasta < 0 || hasta >= window.BannerAdmin.estado.filas.length) return;
      var tmp = window.BannerAdmin.estado.filas[desde];
      window.BannerAdmin.estado.filas[desde] = window.BannerAdmin.estado.filas[hasta];
      window.BannerAdmin.estado.filas[hasta] = tmp;
      window.BannerAdmin.marcarDirty();
      window.BannerAdmin.render();
    },

    insertarFilaVacia: function (idx) {
      window.BannerAdmin.estado.filas.splice(idx, 0, []);
      window.BannerAdmin.marcarDirty();
      window.BannerAdmin.render();
    },

    // ── Mover COLUMNA: intercambio local (P6: nada toca la BD hasta
    //    Guardar; las cards apuntan al ID así que reordenar no rompe)
    moverColumna: function (idtv, direccion) {
      var tvs = window.BannerAdmin.estado.tvs;
      var i = this.hallarTvIndex(idtv);
      var j = direccion === 'izquierda' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= tvs.length) return;
      var tmp = tvs[i];
      tvs[i] = tvs[j];
      tvs[j] = tmp;
      window.BannerAdmin.marcarDirty();
      window.BannerAdmin.render();
    },

    // ── Guardar cambios: envía LA PROGRAMACIÓN COMPLETA EN LOTE —
    //    la flota pendiente (altas con su token, renombres, eliminados)
    //    más el PIZARRAJSON con el orden final — en UNA acción del
    //    backend. Nada se guardó antes de este botón.
    guardarPizarra: function () {
      if (this.hayFilaVacia()) {
        alert('Hay filas vacías: quítalas antes de guardar.');
        return;
      }
      var tvs = window.BannerAdmin.estado.tvs;
      var filas = window.BannerAdmin.estado.filas;
      for (var i = 0; i < filas.length; i++) {
        for (var j = 0; j < filas[i].length; j++) {
          if (!filas[i][j].tvs || filas[i][j].tvs.length === 0) {
            alert('La pieza ' + (j + 1) + ' de la fila ' + (i + 1) + ' no tiene ninguna TV marcada.');
            return;
          }
        }
      }
      var flota = {
        nuevos: tvs.filter(function (t) { return t.pendiente; }).map(function (t) {
          return { id: t.id, nombre: t.nombre, token: t.token };
        }),
        renombrados: (window.BannerAdmin.estado.renombrados || []).slice(),
        eliminados: (window.BannerAdmin.estado.eliminados || []).slice(),
        orden: tvs.map(function (t) { return t.id; })
      };
      var pizarra = {
        tvs: tvs.map(function (t) { return t.id; }),
        ciclo: filas.map(function (fila) {
          return fila.map(function (c) { return { tvs: c.tvs.slice(), ref: c.ref }; });
        })
      };
      window.BannerAdmin.llamar('guardarProgramacion', { flota: flota, pizarra: pizarra }, function (resp) {
        if (resp && resp.status === 'ok') {
          window.BannerAdmin.toast(resp.message || 'Programación guardada');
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
