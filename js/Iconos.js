/*════════════════════════════════════════════════════════════════════

ARCHIVO:         Iconos.html
ESPEJO GITHUB:   github/js/Iconos.js (subir a GitHub Pages; editar en GAS y pegar el contenido)
PROYECTO:        INGeniusCloud | BannerTv
RESPONSABILIDAD: Biblioteca de ICONOS SVG del panel (window.BannerIconos): el televisor en sus dos estados, encendido (pantalla verde) y apagado (pantalla gris), para el tablero de Programación y la sección del aviso de urgencia. Queda como biblioteca para los iconos que vengan después.
VERSIÓN:         1.0
DEPENDENCIAS:    ninguna (Admin_Pizarra_Script.html y el admin la consumen)
════════════════════════════════════════════════════════════════════*/

window.BannerIconos = {

  // ── TV ENCENDIDO: pantalla verde con brillo suave
  tvEncendido: function () {
    return '<svg viewBox="0 0 64 48" width="18" height="14" aria-hidden="true">' +
      '<rect x="4" y="2" width="56" height="36" rx="4" fill="#0f172a"/>' +
      '<rect x="8" y="6" width="48" height="28" rx="2" fill="#16a34a"/>' +
      '<rect x="8" y="6" width="48" height="6" rx="2" fill="#22c55e" opacity="0.55"/>' +
      '<rect x="24" y="41" width="16" height="3" rx="1.5" fill="#0f172a"/>' +
      '<rect x="18" y="44" width="28" height="3" rx="1.5" fill="#334155"/>' +
      '</svg>';
  },

  // ── TV APAGADO: pantalla gris oscuro, sin brillo
  tvApagado: function () {
    return '<svg viewBox="0 0 64 48" width="18" height="14" aria-hidden="true">' +
      '<rect x="4" y="2" width="56" height="36" rx="4" fill="#0f172a"/>' +
      '<rect x="8" y="6" width="48" height="28" rx="2" fill="#475569"/>' +
      '<rect x="24" y="41" width="16" height="3" rx="1.5" fill="#0f172a"/>' +
      '<rect x="18" y="44" width="28" height="3" rx="1.5" fill="#334155"/>' +
      '</svg>';
  }
};
