/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Constantes.html
ESPEJO GITHUB:   github/js/Constantes.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Biblioteca de CONSTANTES del frontend (window.BannerConstantes): refresco y respaldo del player, duraciones por defecto, velocidades de banda y cintillo, el poll del centinela del aviso de urgencia y sus posiciones. La biblioteca del BACKEND vive en 03 Constantes.gs.
VERSIÓN:         1.0
DEPENDENCIAS:    ninguna (Core_Script.html y el admin la consumen)
════════════════════════════════════════════════════════════════════*/

window.BannerConstantes = {
  player: {
    refrescoMs: 60000,        // refresco por hash (semilla: 60 s)
    ttlRespaldoDias: 7,       // el respaldo offline vence a los 7 días
    pasoSeg: 10,              // segundos de la imagen sola (regla del modelo)
    videoSegDefecto: 30,      // vídeo sin DURACION en la BD
    marqAnchoChar: 132,       // ancho estimado de carácter de la marquesina sin diseño (px)
    velDefecto: 100,          // px/s si la pieza no trae VELOCIDADMAX
    cintilloVel: 150,         // px/s del cintillo inferior (lectura cómoda)
    espacioTile: 300          // px de respiro entre repeticiones de la marquesina
  },
  admin: {
    imagenSeg: 10,            // duración de la imagen sola (regla del modelo)
    pollAvisoMs: 60000        // el centinela del aviso consulta cada 60 s
  },
  urgencia: {
    ttlHoras: 6,              // duración máxima del aviso (tope de CacheService)
    posiciones: ['header', 'mitad_pantalla', 'footer'],
    etiquetasPos: {
      header: 'Arriba',
      mitad_pantalla: 'En el medio',
      footer: 'Abajo'
    }
  }
};
