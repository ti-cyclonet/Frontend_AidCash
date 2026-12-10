# Kiri en el App Store: paso a paso

Guía práctica para subir Kiri Finance a la App Store por primera vez. Complementa `PUBLICAR.md` (productos, RevenueCat, textos de la ficha y privacidad); aquí va el orden exacto de los pasos y lo que Apple revisa.

Revisado el 2026-12-09. Apple cambia requisitos seguido: antes de cada subida mira https://developer.apple.com/support/upcoming-requirements/

---

## 0. Lo que ya quedó listo en el proyecto

| Requisito de Apple | Cómo lo cumple Kiri |
|---|---|
| Compras de bienes digitales solo con compras dentro de la app (guía 3.1.1) | Planes y monedas con RevenueCat (`src/lib/nativo.ts`). En la app no hay enlaces ni botones de pago de FactoNet, ni precios de la web en la compra: se muestra el precio de la tienda (`preciosPlanesTienda`) |
| Información de la suscripción junto al botón de compra (3.1.2) | Mi plan → Cambiar de plan (en la app): renovación automática, cómo cancelar, Términos de uso, Política de privacidad y Restaurar compras |
| Restaurar compras | Mi plan → "Restaurar compras" |
| Eliminar la cuenta desde la app (5.1.1 v) | Perfil → "Eliminar mi cuenta" (también con la prueba vencida) |
| Probabilidades de los cofres antes de comprar | Tienda del jardín → Cofres |
| Textos de permisos | `ios/App/App/Info.plist`: cámara, fotos, guardar en fotos, micrófono y dictado |
| Manifiesto de privacidad (obligatorio desde 2024) | `ios/App/App/PrivacyInfo.xcprivacy`: sin rastreo; nombre, correo, información financiera, compras, fotos de recibos y contenido del usuario, solo para que la app funcione |
| Cifrado de exportación | `ITSAppUsesNonExemptEncryption = false` en Info.plist: no vuelve a preguntar en cada subida |
| Enlaces de invitación que abren la app | `ios/App/App/App.entitlements` (`applinks:kiri.cyclonet.com.co`) |
| Solo iPhone y en vertical | `TARGETED_DEVICE_FAMILY = 1` y orientación vertical: no hace falta diseño ni capturas de iPad |
| Inicio de sesión con Apple (4.8) | No aplica: Kiri no tiene inicio de sesión con Google, Facebook ni otras redes |
| Versión | 1.1 (build 2). Súbela en cada envío (paso 6) |

---

## 1. Cuentas y equipos (una sola vez)

1. **Apple Developer Program como organización** (USD 99 al año): https://developer.apple.com/programs/enroll/
   - Necesitas el **número D-U-N-S** de CycloNet S.A.S. (gratis, tarda de 1 a 2 semanas si no lo tienen), el sitio web de la empresa y una persona con autoridad para firmar.
   - Apple llama para verificar. Cuando apruebe, la ficha del vendedor dirá "CycloNet S.A.S.", no un nombre personal (en apps de finanzas Apple prefiere cuentas de organización; con una personal suelen rechazar por 5.1.1(ix)).
2. **Un Mac con Xcode 26 o más reciente** (obligatorio desde el 28 de abril de 2026: Apple rechaza builds hechos con SDK anteriores a iOS 26). Si no hay Mac: Codemagic o Ionic Appflow compilan y suben desde la nube.
3. **Un iPhone de prueba** con iOS 15 o más reciente (o el simulador de Xcode).
4. **RevenueCat** con el proyecto creado (ver `PUBLICAR.md` sección 2).

## 2. Acuerdos, impuestos y banco (sin esto las compras no funcionan)

En App Store Connect → **Negocio** (Business):
1. Acepta el **Paid Apps Agreement** (acuerdo de apps de pago).
2. Llena los formularios de **impuestos** (W-8BEN-E para empresa colombiana) y la **cuenta bancaria** de CycloNet.
3. Mientras el acuerdo no esté "Activo", los productos de compra no cargan en la app (los planes dicen "Muy pronto en la app").

## 3. Identificador y app en App Store Connect

1. developer.apple.com → Certificates, IDs & Profiles → **Identifiers** → `+` → App IDs → bundle id **`co.cyclonet.kiri`**. Activa **In-App Purchase** y **Associated Domains**.
2. App Store Connect → Apps → `+` → **Nueva app**: plataforma iOS, nombre **Kiri Finance**, idioma principal **Español (México)** o **Español (España)** (Apple no tiene "Español (Colombia)"), bundle id `co.cyclonet.kiri`, SKU `kiri-finance`.
3. **Precio y disponibilidad**: app **gratuita** (se cobra con las suscripciones). Para la primera versión deja solo **Colombia**: los precios de los planes están en pesos y la app está pensada para Colombia. Luego se suman países.

## 4. Productos de compra

App Store Connect → tu app → **Monetización**:
1. **Suscripciones** → crea el grupo **"Kiri"** con tres suscripciones mensuales, en este orden de nivel: `kiri_pro_mensual`, `kiri_plus_mensual`, `kiri_basico_mensual`.
   - Precio en Colombia: 24.900, 14.900 y 4.900 (o el punto de precio de Apple más cercano; la app muestra lo que diga la tienda).
   - **Oferta introductoria** de cada una: *Pay as you go* (pago por periodo), 1 periodo de 1 mes, clientes nuevos: 12.900, 7.900 y 2.900.
   - **No** pongas prueba gratis en la tienda: la prueba de 30 días ya la da la cuenta de Kiri.
   - Nombre visible, descripción y una captura de la pantalla de compra (Mi plan → Cambiar de plan) para cada una.
2. **Compras dentro de la app** → cuatro **consumibles**: `kiri_monedas_250`, `kiri_monedas_600`, `kiri_monedas_1300`, `kiri_monedas_2800` (precios en `PUBLICAR.md`).
3. En RevenueCat importa los 7 productos, conecta la **App Store Connect API key** y el **In-App Purchase Key**, y configura el webhook (sección 2 de `PUBLICAR.md`).
4. Pon la clave pública `appl_...` en `NEXT_PUBLIC_REVENUECAT_IOS` del frontend de producción y despliega la web. **Importante**: la app carga kiri.cyclonet.com.co, así que el despliegue web va antes que la subida a Apple.

## 5. Antes de compilar: en el servidor

1. Despliega backend y frontend con todo lo de `develop` (incluida la migración `20261212090000_plan_basico`).
2. Publica `https://kiri.cyclonet.com.co/.well-known/apple-app-site-association` (sin extensión, tipo `application/json`), con tu Team ID (developer.apple.com → Membership):
   ```json
   { "applinks": { "details": [{ "appIDs": ["TEAMID.co.cyclonet.kiri"], "components": [{ "/": "/invitacion/*" }] }] } }
   ```
3. Revisa que abran sin iniciar sesión: https://kiri.cyclonet.com.co/legal/terminos y https://kiri.cyclonet.com.co/legal/datos (Apple pide ambas URLs).
4. **Cuenta para los revisores**: crea una cuenta real en la web con un correo del equipo (no personal), registra unos movimientos, un bolsillo y una deuda de ejemplo, y en el servidor:
   ```bash
   npx tsx scripts/cuenta-revision-tiendas.ts <correo-de-la-cuenta> 90
   ```
   Le deja 90 días de prueba de KIRI BÁSICO: la app no aparece bloqueada aunque la revisión se repita, y el revisor puede comprar BÁSICO, PLUS o PRO con su cuenta sandbox. Repítelo antes de cada envío.

## 6. Compilar y subir (en el Mac)

```bash
git clone <repo del frontend> && cd Frontend_AidCash && git checkout develop
npm install
npm run nativo:assets   # íconos y pantallas de inicio
npm run nativo:sync     # copia la configuración a ios/
npm run nativo:ios      # abre Xcode
```

En Xcode:
1. Target **App** → **Signing & Capabilities**: marca *Automatically manage signing*, elige el equipo de CycloNet. Verifica que aparezcan **In-App Purchase** y **Associated Domains** (`applinks:kiri.cyclonet.com.co`); si falta In-App Purchase, agrégalo con `+ Capability`.
2. **General**: Version `1.1`, Build `2` (súbelo en +1 en cada envío, aunque sea la misma versión).
3. Prueba en el simulador o en el iPhone: inicio de sesión, cámara del escáner, dictado, Mi plan → planes con precio de la tienda, "Restaurar compras", Perfil → "Eliminar mi cuenta" (con una cuenta de prueba).
4. Arriba elige **Any iOS Device (arm64)** → menú **Product → Archive**.
5. En el Organizer: **Distribute App → App Store Connect → Upload**. Tarda unos minutos en procesarse.

## 7. TestFlight (prueba antes de enviar)

1. App Store Connect → TestFlight: el build aparece "Procesando" y luego disponible.
2. **Probadores internos** (hasta 100 del equipo, sin revisión de Apple): agrégalos e instalen la app **TestFlight** en su iPhone.
3. Prueben **compras con sandbox**: en el iPhone, Ajustes → App Store → Cuenta de sandbox (créala en App Store Connect → Usuarios y acceso → Sandbox). Las suscripciones de sandbox se renuevan cada pocos minutos.
4. Confirma que tras comprar el plan se activa en Kiri (el webhook de RevenueCat llega al backend) y que "Restaurar compras" lo recupera.

## 8. Ficha de la App Store

En la versión 1.1 de la app:
1. **Capturas**: iPhone de 6,9" (1320 × 2868) obligatorias; 6,5" opcionales. De 3 a 10, en el orden de `PUBLICAR.md` sección 6. Sin marcos de otros teléfonos ni precios que no coincidan con la tienda.
2. **Textos**: subtítulo, descripción y palabras clave de `PUBLICAR.md` sección 6. Agrega en la descripción: *"Prueba 30 días gratis. Luego, KIRI BÁSICO, PLUS o PRO con suscripción mensual que se renueva automáticamente; cancélala cuando quieras en los ajustes de tu cuenta."* y los enlaces a Términos y Privacidad.
3. **URL de soporte** (obligatoria): una página con un contacto real, por ejemplo la landing de Kiri. **URL de la política de privacidad**: `https://kiri.cyclonet.com.co/legal/datos`.
4. **Términos de uso (EULA)**: en la descripción o en el campo "Contrato de licencia" pon `https://kiri.cyclonet.com.co/legal/terminos`.
5. **Categoría**: Finanzas (secundaria: Productividad). **Copyright**: `2026 CycloNet S.A.S.`
6. **Clasificación por edad**: responde el cuestionario nuevo de Apple (desde 2026 las edades son 4+, 9+, 13+, 16+ y 18+). Kiri: sin violencia ni contenido sexual, con compras dentro de la app, con IA que conversa con el usuario (Kiri Coach), con temas financieros. Si el resultado sale por debajo de 18+, súbela a **18+** a mano: los Términos de Kiri piden ser mayor de edad.
7. **Privacidad de la app**: las respuestas de `PUBLICAR.md` sección 7. Deben coincidir con `PrivacyInfo.xcprivacy`: nada se usa para rastrear ni para publicidad.

## 9. Enviar a revisión

1. En la versión, sección **Compilación**: elige el build subido.
2. **Compras dentro de la app y suscripciones**: en la primera versión hay que **agregar los productos a la misma revisión** (sección "Compras dentro de la app y suscripciones" de la versión). Si no, Apple revisa la app sin los productos y la rechaza por 2.1.
3. **Información para la revisión**: usuario y contraseña de la cuenta del paso 5.4, teléfono y correo de contacto, y las **notas para los revisores** de `PUBLICAR.md` sección 8.
4. **Publicación**: elige "Publicar manualmente" para decidir el día.
5. **Enviar a revisión**. Suele tardar de 1 a 3 días.

## 10. Rechazos más probables y qué responder

| Guía | Por qué podría pasar | Qué hacer |
|---|---|---|
| **4.2 Funcionalidad mínima** | La app carga la web (Capacitor con `server.url`). Apple rechaza "páginas web envueltas" | En las notas, explica lo nativo: compras de la tienda, cámara para escanear recibos, dictado por voz, vibración del jardín 3D, enlaces que abren la app. **Lo que más ayuda: notificaciones nativas** (hoy no llegan en la app; ver sección 11) |
| **2.1 Información incompleta** | La cuenta de prueba no sirve o la prueba venció | Corre `cuenta-revision-tiendas.ts` antes de enviar y verifica que la cuenta entra |
| **2.1 Compras** | Productos no enviados con la versión, o el acuerdo de pago no está activo | Pasos 2 y 9.2 |
| **3.1.1 Pagos** | El revisor ve FactoNet o precios de la web | En la app no hay botones ni enlaces de FactoNet. La sección "Tus facturas" solo muestra facturas de quien se suscribió en la web (servicio multiplataforma, 3.1.3(b)), sin botón de pago |
| **3.1.2 Suscripciones** | Falta información de renovación o enlaces a Términos y Privacidad | Ya está en Mi plan → Cambiar de plan; también en la descripción (paso 8.2) |
| **5.1.1(ix) Apps reguladas** | Apps de finanzas publicadas por una persona y no por la empresa | Cuenta de organización (paso 1). Kiri no presta ni mueve dinero: dilo en las notas |
| **5.1.2 Datos** | La IA procesa datos con un tercero (Google Gemini) | Ya está en la política de datos y en la privacidad de la app; si preguntan, decirlo igual |

Si rechazan: responde en el **Centro de resolución** de App Store Connect, en español o inglés, con calma y con capturas. Si arreglas algo solo en la web, dilo: la app carga la versión publicada y no hace falta otro build. Si hay que cambiar algo nativo, sube un build nuevo (+1).

## 11. Recomendado antes del primer envío

- **Notificaciones nativas (APNs)**: hoy la campana de Kiri funciona dentro de la app, pero los avisos al celular (prueba por terminar, facturas, racha) usan notificaciones web y en la app de iOS no llegan. Es la mejora que más reduce el riesgo de la guía 4.2 y la que más se nota para el usuario.
- **Precios de la web dentro de la app**: la ventana de "prueba terminada" y algunas ofertas muestran los precios en pesos de la web. Con la app solo en Colombia y los mismos precios en la tienda coinciden. Si se abre a otros países, hay que mostrar ahí también el precio de la tienda.

## 12. Cada actualización después

- Cambios solo de la web (pantallas, textos, lógica): se despliegan y llegan a la app sin pasar por Apple. Deben respetar las mismas reglas (nada de pagos externos en la app).
- Cambios nativos (íconos, permisos, plugins, versión de Capacitor): sube Version o Build en Xcode, Archive, sube, y envía la nueva versión a revisión.
