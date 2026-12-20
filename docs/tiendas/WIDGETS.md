# Widgets de Kiri en iPhone y Android: revisión (2026-12-20)

## Cómo está hoy

- La app de las tiendas es Capacitor 8 y **carga la web publicada** (kiri.cyclonet.com.co). Lo nativo es mínimo:
  Android tiene solo `MainActivity extends BridgeActivity` y iOS solo el target `App`. **No hay ningún widget** en
  ninguna de las dos plataformas.
- Lo único parecido son los `shortcuts` de `public/manifest.json` (Gestión, Obligaciones, Balance), pero esos solo
  existen cuando Kiri se instala como PWA en Android; en la app de las tiendas no aparecen.
- Los enlaces que abren la app: `appUrlOpen` en `src/lib/nativo.ts` ya navega a cualquier ruta que llegue, pero en
  Android el `intent-filter` solo acepta `/invitacion`. iOS tiene `applinks:kiri.cyclonet.com.co`.
- Android: minSdk 24, targetSdk 36. iOS: mínimo 15.0.

## Lo que exige un widget

1. **No corre la web.** Un widget es código nativo aparte: en iPhone una extensión WidgetKit en SwiftUI; en Android un
   App Widget (Jetpack Glance en Kotlin). No puede ejecutar React ni Three.js.
2. **No ve los datos de la app.** El token y todo lo demás viven en el `localStorage` del WebView, y el widget no
   tiene acceso a eso. Hace falta un espacio compartido: en iPhone un *App Group* (`group.co.cyclonet.kiri`) y en
   Android `SharedPreferences`. Con un plugin pequeño propio (unas 50 líneas por plataforma) la web escribe ahí un
   resumen cada vez que cambia algo.
3. **Se actualiza poco.** iPhone le da a cada widget unas 40 a 70 recargas al día; Android, como mínimo cada 30
   minutos. Lo normal: la app escribe el resumen y le pide al sistema que redibuje el widget (`WidgetCenter.reloadAllTimelines`
   en iPhone, `GlanceAppWidget.update` en Android).
4. **iPhone necesita un Mac con Xcode** para crear y compilar la extensión, y dar de alta el App Group en Apple
   Developer. Android se puede hacer completo en Windows con Android Studio.

## Propuesta

### Versión 1: foto del momento (sin red desde el widget)

La app guarda un resumen cada vez que se abre o registra algo, y el widget solo lo dibuja. Es lo más seguro (el
widget no guarda token) y no toca el backend.

| Widget | Tamaño | Qué muestra | Al tocarlo |
|---|---|---|---|
| Hoy puedes gastar | pequeño | lo que queda del plan de la semana y la racha | `/gestion?tab=billetera` |
| Tu árbol | pequeño y mediano | imagen del árbol por nivel y clima (PNG hechos de antemano), racha, capullos y monedas | `/jardin` |
| Próximo pago | mediano | la siguiente obligación, cuánto y en cuántos días; rojo si está vencida | `/obligaciones` |
| Pantalla bloqueada (solo iPhone 16+) | circular y rectangular | racha / "hoy puedes gastar" | lo mismo |

Botón "Registrar gasto" dentro del widget (interactivo en iPhone 17+ y Android): abre la app directo en el
formulario de gasto.

### Versión 2: datos frescos sin abrir la app

Un endpoint de solo lectura (`GET /widget/resumen`) con un token propio del widget, que solo sirve para leer ese
resumen y se puede revocar desde Perfil. Así el widget se actualiza solo aunque la persona no abra Kiri.

### Privacidad

Los montos salen en la pantalla de inicio y en la bloqueada. Propuesta: en la bloqueada se ocultan por defecto
(`privacySensitive` en iPhone) y en Perfil un interruptor "Mostrar montos en los widgets".

### Antes de los widgets, algo rápido

Accesos directos al mantener presionado el ícono (Android `shortcuts.xml`, iPhone `UIApplicationShortcutItems`):
Registrar gasto, Registrar ingreso, Mi árbol. Son medio día de trabajo y no necesitan datos compartidos.

## Por qué vale la pena

- Apple revisa con lupa las apps que solo cargan una web (guía 4.2, funcionalidad mínima). Widgets y accesos
  directos nativos son justo lo que ayuda a pasar esa revisión.
- La racha y el "hoy puedes gastar" a la vista todos los días es lo que más sostiene el hábito.

## Orden sugerido y esfuerzo

1. Accesos directos del ícono, en las dos plataformas: medio día.
2. Plugin de datos compartidos y widget Android "Hoy puedes gastar" + "Próximo pago": 2 a 3 días.
3. Widget iPhone con los mismos datos y los de pantalla bloqueada: 3 a 4 días, con Mac.
4. Widget del árbol (imágenes por nivel y clima): 1 a 2 días más.
5. Versión 2 con endpoint y token de solo lectura: medio día en el backend y un día por plataforma.

## Lo que hay que decidir

- Qué widgets van primero.
- Si los montos se ven en la pantalla bloqueada.
- Si hay un Mac disponible para la parte de iPhone (sin él, solo se puede avanzar Android).
- Al publicar, el `intent-filter` de Android debe aceptar más rutas que `/invitacion`, para que los toques del
  widget abran la pantalla correcta.
