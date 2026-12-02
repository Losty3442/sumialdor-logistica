# Logistics Tycoon: Centro de Distribución 🏭🚚

Simulador 3D jugable (navegador de escritorio) de un **centro de distribución logístico completo**:
recepción de camiones, inspección de calidad, almacenamiento con montacargas, preparación de pedidos (picking),
empaquetado y etiquetado, despacho y distribución de última milla.

> Proyecto para el curso de **Logística Empresarial** — UNP.
> El juego es un **mundo 3D real** con personajes humanos animados, vehículos conducibles,
> un sistema WMS/TMS de datos vivo y 8 misiones guiadas que enseñan el proceso logístico completo.

---

## 🎮 Cómo jugar (instalación)

Requisitos: **Node.js 18+** (probado con Node 22).

```bash
# 1. Instalar dependencias (solo la primera vez)
npm install

# 2. Iniciar el juego en modo desarrollo
npm run dev
# → abrir la URL que muestra la terminal (por defecto http://localhost:5173/)
#   Si ese puerto está ocupado por otra aplicación, Vite usará otro (5174, 5175…) y lo indicará;
#   también puedes probar directamente con http://127.0.0.1:5173/
```

Para generar una versión de producción:

```bash
npm run build     # genera la carpeta dist/
npm run preview   # sirve dist/ para probar (http://localhost:4173)
```

> 💡 El juego usa **Pointer Lock**: al hacer clic en *Comenzar* se captura el mouse.
> Si no quieres usarlo, también puedes girar la cámara **arrastrando con el clic sostenido** o con las **flechas del teclado** (`←` `→` giran, `↑` `↓` inclinan).
> Presiona `Esc` para pausar y liberar el cursor.
>
> 🗂️ En la pantalla inicial puedes **iniciar un turno completo** (desde la recepción) o **hacer clic en
> cualquier etapa desbloqueada** de la lista para jugar esa misión directamente. *Reiniciar progreso*
> borra el avance guardado en el navegador.

---

## ⌨️ Controles

| Tecla | Acción |
|---|---|
| `W A S D` | Caminar |
| `Shift` | Correr |
| `Mouse` / `← ↑ ↓ →` | Mover la cámara (tercera persona). Sin Pointer Lock también puedes **arrastrar con clic sostenido** o usar las flechas |
| `E` | Interactuar (recoger, escanear, subir al montacargas/camión, botones) |
| `F` | A pie: recoger/soltar paquete o tote · Montacargas: bajar horquillas y recoger/soltar palet |
| `R` | Subir horquillas (montacargas) |
| `Espacio` | Freno de mano (montacargas) |
| `Tab` | Panel WMS/TMS (inventario y pedidos) |
| `M` | Minimapa |
| `H` | Ayuda de la misión actual |
| `Esc` | Pausa |

### Conducción (montacargas / camión)
| Tecla | Acción |
|---|---|
| `W` / `S` | Acelerar / reversa |
| `A` / `D` | Girar |
| `R` / `F` | Subir / bajar horquillas (montacargas) |
| `Espacio` | Freno |
| `E` | Bajar del vehículo |

---

## 🎯 Las 8 misiones

| # | Misión | Enseña |
|---|---|---|
| 1 | **Recepción** | Llegada del camión, descarga, registro de mercancía en el WMS |
| 2 | **Inspección** | Control de calidad, criterios de aceptación/rechazo, cuarentena |
| 3 | **Almacenamiento** | Ubicación de SKU en racks con montacargas, zonas y niveles |
| 4 | **Preparación (Picking)** | Interpretar una orden, recorrido de picking, cantidades correctas |
| 5 | **Empaquetado y etiquetado** | Packing, peso, etiqueta con destino y código de barras |
| 6 | **Despacho** | Consolidación por destino, muelles, carga del camión |
| 7 | **Distribución** | Ruta de última milla, conducir el camión, entrega al cliente |
| 8 | **Jornada completa** | 3 pedidos con prioridades, límite de tiempo e incidentes (IoT, replanificación) |

Cada misión muestra una **tarjeta educativa** (etapa del proceso, objetivo, recursos y tecnología)
y, en momentos clave, **decisiones profesionales** (aprobar/rechazar una entrega, elegir tamaño de caja, etc.).

Al final de cada misión: estadísticas de puntaje, tiempo, precisión, errores y bonificación por tiempo.
La misión 8 termina con un **reporte final** con los KPIs de la jornada y opción de descargarlo.

---

## 🧠 Qué se simula (contenido logístico real)

- **WMS**: inventario por ubicación (`RACK-NIVEL`, por ejemplo `A-03-N1`), cantidades, capacidad y SKUs reales (GAS-001, AGU-001…).
- **TMS**: pedidos de clientes con estados `Pendiente → En preparación → Empaquetado → Despachado → Entregado`.
- **Proceso completo**: recepción → inspección → almacenamiento → picking → packing → despacho → distribución.
- **Seguridad industrial**: montacargas con carga alta y en movimiento genera infracción (+ errores).
- **Incidentes**: alarma IoT de cadena de frío, pedido urgente que obliga a **replanificar**.
- El mundo 3D y los datos están **sincronizados**: si sacas un pallet del rack, el WMS lo refleja.

## 🗺️ El mundo

- Almacén 88×64 m con 3 pasillos de racks (A/B/C × 8 posiciones × 3 niveles), zona de granel, transportadores.
- 4 muelles de carga (M1–M4) con camiones, patio de maniobras, oficina de despacho.
- Carretera con ruta de última milla hasta el **cliente en el destino**.
- Personal NPC con rutinas: recepción, almacén, pickers, empacadores, supervisores, conductores y despacho.
- Montacargas NPC que trabaja en el almacén en paralelo al jugador.

---

## 🛠️ Tecnología

- **Three.js** (WebGL) para el 3D; **Vite** como servidor/empaquetador.
- **JavaScript puro** (ES Modules), sin frameworks.
- Todos los modelos, texturas y sonidos son **procedurales** (generados por código): cero descargas, funciona sin internet.
- Sistema de colisiones propio (AABB + resolución de círculos/OBB) y física de vehículos simple.
- Persistencia del progreso (misiones desbloqueadas, mejor puntaje) en `localStorage`.

## 📁 Estructura

```
src/
  core/      → utilidades, texturas, colisiones, interacción, audio
  game/      → layout (mapa), data (SKUs/pedidos), story (motor de misiones)
    missions/ → m1..m8 + helpers comunes
    systems/  → inventario (WMS) y pedidos (TMS)
  world/     → construcción del mundo 3D + props
  characters/→ humanos animados y NPCs
  player/    → jugador en 3ª persona (caminar, correr, cargar)
  vehicles/  → montacargas y camión conducibles + montacargas NPC
  ui/        → HUD, minimapa, tarjetas, reportes (DOM + CSS)
```
