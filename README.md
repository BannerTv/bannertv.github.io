# BannerTv · Smart TV Signage (GitHub Pages)

Frontend de PRODUCCIÓN de BannerTv. El backend vive en Google Apps
Script (modelo GAS) y solo sirve datos; esta app es la que ven los TV
y el panel del técnico.

## Archivos del repo

| Archivo | Qué es |
|---|---|
| `index.html` | La app del TV: la URL raíz del sitio ES la pantalla del TV (token + programación). `?app=Admin` redirige al panel. |
| `admin.html` | El panel admin (galería de Post + Pizarra + gestión de la flota de TVs). |
| `css/Core_CSS.css` | Estilos del player, pantalla de registro (color oficial), franja de urgencia y pista de pantalla completa. |
| `css/Admin_CSS.css` | Estilos del panel admin. |
| `js/Core_Script.js` | Motor del player: agenda por reloj de pared anclada a la hora del servidor, banda, marquesina, cintillo, refresco 60 s con ETag, respaldo offline de 7 días. |
| `js/Registro_Script.js` | Pantalla del TV sin registrar (token grande + hora). |
| `js/Admin_Post_Script.js` | Galería y modal de Post del panel: CONTENIDO dual, chips del catálogo MARQUESJSON con miniatura y duración medida. |
| `js/Constantes.js` | Biblioteca de constantes del frontend (refresco, respaldo, urgencia). |
| `manifest.json` + `sw.js` | Instalabilidad PWA: «Crear acceso directo» en la pantalla de registro. |
| `icon-192/512.png`, `icon-maskable-192/512.png`, `favicon-48.png`, `apple-touch-icon.png` | Set de iconos PWA generado desde el icono del dueño. |
| `js/Iconos.js` | Biblioteca de iconos SVG (TV encendido/apagado). |
| `js/Admin_Pizarra_Script.js` | Tablero matriz de la Pizarra (drag & drop, resize): cantidadTv columnas siempre, iconos de encendido/apagado, botón Registrar Tv en las columnas libres y Guardar cambios en lote. |
| Temas de color | El admin pinta con las 13 variables del COLORJSON de Setup y el idTema del PARTNERJSON del partner: botón [Tema] con menú lateral, preview sin guardar y Guardar con una sola llamada. |

## Configuración (una sola vez por archivo)

La URL `/exec` del modelo GAS vive **pegada dentro del código** en dos
archivos — búscala por `BANNERTV_DATA_URL`:

- `index.html` — la consumen los TV por JSONP.
- `admin.html` — el panel envía sus acciones por POST.

Si el GAS se re-despliega y la URL cambia: edita esa línea en ambos
archivos y sube los dos. El `HOJA_ID` del backend se siembra en GAS con
`sembrarSecretos()` (01 Config.gs) — no va en este repo.

## Publicar

1. Sube los archivos cambiados a este repo (Pages sirve la rama main).
2. Prueba la URL del sitio en un TV sin registrar: BannerTv, hora y
   token en grande sobre fondo negro.
3. `?app=Admin` → ＋ TV o «＋ Asignar» en el tablero → registra el token
   en pantalla. La flota está limitada por `cantidadTv` del Partner.
