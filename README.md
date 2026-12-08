# Panel de Casa

Panel web sencillo para usar en casa. Incluye:

- **Agenda del día**: actividades por hora, con filtro (Hoy/Todas/Pendientes/Hechas), marca de completada y varias personas.
- **Personas en la agenda**: puedes crear varias personas (ej. Mamá, Papá, Hijos) y asignar cada actividad a alguien.
- **Recordatorios por hora**: al crear una actividad puedes activar "Avisarme". El panel muestra un aviso en pantalla (y notificación del navegador si la permites) cuando llega la hora.
- **Clima**: clima actual por ciudad (Open-Meteo, sin API key). Puedes cambiar la ubicación desde el panel.
- **Lista de compras**: agregar, marcar como comprado y limpiar comprados.
- **Notas de la casa**: notas compartidas visibles en el panel (guardadas en este navegador).
- **Noticias del mundo**: titulares desde canales RSS públicos de fuentes oficiales/de referencia.

## Cómo abrirlo

### Opción recomendada (Windows)
1. Haz doble clic en `abrir-panel.bat`.
2. Se abrirá en tu navegador en `http://localhost:5177`.

Esto usa un servidor local pequeño (Node.js) para que la sección de noticias pueda cargar correctamente.

### Opción manual
En una terminal dentro de esta carpeta:

```bash
node serve.js
```

Luego abre `http://localhost:5177`.

> Nota: si abres `index.html` directamente, la agenda/listas/notas funcionarán, pero el clima y las noticias pueden fallar por restricciones CORS del navegador.

## Recordatorios

- Marca la opción **"Avisarme"** al agregar una actividad.
- Mantén el panel abierto para recibir el aviso a la hora indicada.
- Puedes activar **notificaciones del navegador** desde la tarjeta de Recordatorios.
- Los avisos se disparan una vez por actividad (cuando llega su hora).

## Clima

- Fuente: [Open-Meteo](https://open-meteo.com/) (API abierta, sin clave).
- La ubicación se guarda en este navegador.
- Por defecto inicia en Santo Domingo; puedes cambiarla con el botón del clima.

## Fuentes de noticias (oficiales / públicas)

La sección de noticias usa los RSS públicos de estas fuentes:

| Fuente | Tipo | Sitio | RSS |
|---|---|---|---|
| ONU Noticias | Fuente oficial (Naciones Unidas) | https://news.un.org/es/ | https://news.un.org/feed/subscribe/es/news/all/rss.xml |
| BBC Mundo | Medio público internacional | https://www.bbc.com/mundo | https://feeds.bbci.co.uk/mundo/rss.xml |
| DW Español | Medio público internacional (Alemania) | https://www.dw.com/es/ | https://rss.dw.com/xml/rss-sp-all |
| Granma | Medio oficial (Cuba) | https://www.granma.cu/ | https://www.granma.cu/feed |
| Cubadebate (Noticias) | Medio | http://www.cubadebate.cu/categoria/noticias/ | http://www.cubadebate.cu/categoria/noticias/feed/ |
| BBC World | Medio público internacional (inglés) | https://www.bbc.com/news/world | https://feeds.bbci.co.uk/news/world/rss.xml |
| NYT World | Medio de referencia internacional (inglés) | https://www.nytimes.com/section/world | https://rss.nytimes.com/services/xml/rss/nyt/World.xml |

Los titulares y enlaces pertenecen a sus respectivas fuentes. El panel solo los muestra para lectura personal.

## Dónde se guardan los datos

- Por defecto: agenda, personas, compras, notas, chat, ubicación del clima y recordatorios se guardan en `localStorage` del navegador en ese dispositivo.
- **Chat y lista de compras pueden sincronizarse entre dispositivos** si configuras Firebase en `firebase-config.js`.

## Sincronizar Chat y Compras entre dispositivos (Firebase)

1. Crea un proyecto en https://console.firebase.google.com/ (gratis).
2. Agrega una app Web y copia la configuración en `firebase-config.js`.
3. En **Build > Realtime Database** crea una base de datos.
4. En **Rules** (para uso familiar) puedes usar:
   ```json
   { "rules": { ".read": true, ".write": true } }
   ```
5. Sube los cambios a GitHub y abre el enlace en tus dispositivos.

Cuando la configuración es válida, el chat y la lista de compras se sincronizan en tiempo real.

## Estructura

- `index.html` — estructura del panel
- `styles.css` — estilos
- `app.js` — lógica del panel
- `serve.js` — servidor local sencillo
- `abrir-panel.bat` — lanzador para Windows
