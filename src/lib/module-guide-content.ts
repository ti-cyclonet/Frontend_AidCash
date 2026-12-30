/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * Kiri Finance — Contenido de la guía de módulos (fuente compartida)
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * `GuiaKiri.tsx` (la guía completa en /guia-kiri) y `TutorialSlider.tsx` (el popup
 * de primera vez por módulo) mostraban el mismo contenido escrito dos veces, con
 * el tiempo se fue desincronizando (ej. Balance seguía describiendo "5 pestañas"
 * y export a "Excel" mucho después de que ambas cosas dejaran de existir). Vive
 * acá una sola vez.
 *
 * Los colores usan siempre el par claro/oscuro (`-600 dark:-400`) — un color
 * "-400" solo (pensado para fondo oscuro) pierde casi todo el contraste sobre
 * fondo claro.
 */

import type { LucideIcon } from "lucide-react"
import { Sprout, Wallet, Building2, BarChart3, Users, PiggyBank, Mic, Crown, MailCheck } from "lucide-react"
import { tr } from "@/lib/i18n"

export interface GuideItem {
  icon: string
  title: string
  description: string
}

export interface ModuleGuideData {
  id: string
  number: number
  title: string
  Icon: LucideIcon
  /** Línea corta para el nav lateral de /guia-kiri */
  navBlurb: string
  /** Línea de marketing bajo el título */
  subtitle: string
  /** Párrafo explicativo, usado en la guía completa y en el popup del tutorial */
  description: string
  /** Par tema-seguro para texto/ícono, ej. "text-emerald-600 dark:text-emerald-400" */
  textColor: string
  /** Color sólido para el círculo numerado — nunca translúcido, para que el número blanco siempre tenga contraste */
  badgeSolid: string
  /** Fondo degradado translúcido para tarjetas grandes (el texto encima siempre usa colores de tema, así que funciona en ambos modos) */
  bgGradient: string
  borderColor: string
  /** 3 frases cortas para la tarjeta que sale la primera vez que se entra al
   * módulo. La guía completa (/guia-kiri) sigue usando `items`. */
  primeraVez: string[]
  items: GuideItem[]
  /** Botón al final de la tarjeta en la guía completa (ej. ir a activarlo) */
  accion?: { texto: string; href: string }
}

export const MODULE_GUIDES: ModuleGuideData[] = [
  {
    id: "jardin",
    number: 1,
    title: tr("Árbol Kiri"),
    Icon: Sprout,
    navBlurb: tr("Tu punto de partida: la salud de tu jardín"),
    subtitle: tr("¡Tu punto de partida! El árbol crece —o se marchita— según tus decisiones financieras reales."),
    description: tr("Es lo primero que ves al entrar: un espejo vivo de tu salud financiera. Cada ingreso que registras, cada deuda que controlas y cada bolsillo de ahorro que llenas suman XP y hacen crecer tu árbol. Revísalo seguido para saber, de un vistazo, cómo vas."),
    textColor: "text-emerald-600 dark:text-emerald-400",
    badgeSolid: "bg-emerald-600",
    bgGradient: "from-emerald-500/10 to-emerald-900/5",
    borderColor: "border-emerald-500/20",
    primeraVez: [tr("Tu árbol crece cuando registras, ahorras y pagas a tiempo."), tr("Gira la isla, toca las nubes y cosecha frutos."), tr("Gana monedas y decora tu isla en la tienda.")],
    items: [
      { icon: "🏝️", title: tr("Tu árbol en 3D"), description: tr("Tu árbol vive en una isla flotante. Arrastra a los lados para girarla y pellizca (o Ctrl + rueda en PC) para acercarte; vuelve sola a su sitio. Crece de semilla a jardín próspero y en el nivel 6 florece. Con 5 días de racha llegan las mariposas, y se quedan mientras no pierdas la racha.") },
      { icon: "🌳", title: tr("Nivel y salud del árbol"), description: tr("Sube de nivel acumulando XP; cada nivel pide más que el anterior y \"Así crece tu jardín\" te muestra en cuál vas. La salud (0-100%) depende de si registras ingresos, ahorras, controlas tus deudas y estás al día. Si baja de 65%, las hojas se secan y se caen algunas; vuelven a verdear cuando mejoras.") },
      { icon: "⛈️", title: tr("El clima reacciona"), description: tr("Ahorras o un amigo te riega → sale la regadera. Registras tu ingreso → una luz dorada nutre tu árbol. Un pago por vencer → nubes y lluvia. Pagos vencidos → tormenta con rayos alrededor de la isla (y truenos, que puedes silenciar).") },
      { icon: "☁️", title: tr("Toca las nubes"), description: tr("Te muestran qué obligaciones están vencidas y cuáles vencen en los próximos 7 días, con el monto de cada una.") },
      { icon: "🐜", title: tr("Gastos hormiga"), description: tr("Cada gasto hormiga saca una hormiga del hormiguero: sube al tronco y baja cargando lo que compraste (café, comida, transporte…). Al entrar muestra el monto, y al final cuánto se te fue hoy. Toca una hormiga para ver su gasto, o el hormiguero para que salgan a pasear.") },
      { icon: "🍎", title: tr("Cosecha tus frutos"), description: tr("Desde el nivel 4 tu árbol suelta frutos al piso: 1 por visitarlo y 1 más por cada gasto, ingreso, pago o ahorro que registres hoy (hasta 5). Tócalos para cosecharlos: +3 XP, y los dorados +10 XP. Los que no recoges se pierden a medianoche.") },
      { icon: "🎁", title: tr("Sacude, toca y riega"), description: tr("Toca el árbol 5 veces seguidas para sacudirlo: una vez al día tumba sus manzanas (vuelven mañana) y suelta un premio sorpresa (XP, XP x2 por 2 horas o el premio mayor). Tócalo 50 veces seguidas, sin parar, para el premio grande del día. Mantén presionado Regar: sale la regadera y ganas +5 XP al día. \"Hoy en tu jardín\" te muestra qué te falta.") },
      { icon: "🪙", title: tr("Monedas del jardín"), description: tr("Ganas monedas usando Kiri: al reclamar cada misión (de +5 a +50, y un extra si haces todas las del día), +15 por ahorrar (hasta 2 veces al día), +50 al pagar todas las obligaciones de tu periodo, +250 por cada amigo invitado que ya usa Kiri, +100 y un cofre al saldar una deuda, y +30 por cada semana lograda de tu plan semanal. Si eliminas ese ahorro o pago el mismo día, las monedas se devuelven. No se compran: premian tus buenos hábitos. Al suscribirte recibes una sola vez: 150 monedas con KIRI BÁSICO, 300 y un aspecto para tu árbol con KIRI PLUS, o 400 y a Don Gnomo con KIRI PRO.") },
      { icon: "🛍️", title: tr("Tienda y accesorios"), description: tr("En la tienda decoras tu isla: hormigueros (hasta casita hongo y mini banco), cercas (rejas, piedra, alambre, arbusto), regaderas (cartera que suelta monedas, balde, pistola de agua) y frutos con forma (navidad, dulces, balones, billetes, monedas…). Cada producto trae su vista previa, y lo que tiene que ver con plata es lo más caro. También puedes vestir a tus habitantes: Don Gnomo de granjero, gnoma, policía o banquero; el Chanchito de superhéroe, ejecutivo o alcancía de oro; y la casita de pájaros como faro, castillo o banco.") },
      { icon: "🎁", title: tr("Cofres para ti y tus amigos"), description: tr("Los cofres común, raro y legendario se compran con monedas y traen monedas o un accesorio sorpresa. También puedes regalárselos a un amigo de Social desde la tienda o desde su tarjeta: él lo abre en su jardín y el premio es para él.") },
      { icon: "📅", title: tr("Tu plan semanal y el árbol"), description: tr("Si cumples la semana de tu plan sale el sol y ganas +30 monedas y XP; cada 4 semanas logradas seguidas llega un cofre. Si la semana pasada se te fue, el árbol pierde un poco de salud.") },
      { icon: "🎯", title: tr("Misiones y racha"), description: tr("Cada día salen 4 misiones nuevas (de tu plata y de tu jardín, como regar o sacudir tu árbol) y cada semana 3 más grandes, como regalar un cofre o hacer una conexión nueva. Reclama tus cofres y toca tu racha para ver tus insignias.") },
      { icon: "🦋", title: tr("Capullos de la racha"), description: tr("Cuelgan de las ramas de tu árbol. Si un día no entras, un capullo se abre, sale una mariposa y tu racha sigue. KIRI PLUS trae 1 por semana y KIRI PRO 2; también ganas uno por cada amigo que invites y empiece a usar Kiri.") },
      { icon: "💌", title: tr("Invita a Kiri"), description: tr("Con el botón Invitar compartes tu enlace (o directo por WhatsApp). Quien llega con él queda conectado contigo en Social (o no, si eliges Solo a Kiri) y recibe el árbol Cerezo de regalo. Cuando empiece a usar Kiri, los dos ganan más mensajes con Kiri Coach.") },
    ],
  },
  {
    id: "gestion",
    number: 2,
    title: tr("Gestión"),
    Icon: Wallet,
    navBlurb: tr("Centro de mando de tus finanzas"),
    subtitle: tr("¡El centro de mando de tu dinero! Administra tus ingresos y decide exactamente a dónde va cada centavo."),
    description: tr("Piensa en este módulo como tu centro de mando financiero de alto nivel. Aquí es donde estableces el rumbo general de tus finanzas y visualizas el panorama completo."),
    textColor: "text-teal-600 dark:text-teal-400",
    badgeSolid: "bg-teal-600",
    bgGradient: "from-teal-500/10 to-teal-900/5",
    borderColor: "border-teal-500/20",
    primeraVez: [tr("Billetera: lo que tienes hoy y lo que puedes gastar."), tr("Plan semanal: cuánto te toca por semana."), tr("Presupuesto por categorías para ver a dónde va tu plata.")],
    items: [
      { icon: "💰", title: tr("Billetera"), description: tr("Registra tus ingresos, mira tu saldo real y activa pagos automáticos al recibir tu sueldo. Tu Sueldo Base es el planificado y el Sueldo Real se actualiza al pagar obligaciones. Con el lápiz eliges cómo recibes tu plata: sueldo fijo, quincenas con montos distintos o ingresos variables sin sueldo fijo. En Extra también registras un avance de tu tarjeta de crédito.") },
      { icon: "📅", title: tr("Plan semanal"), description: tr("En Billetera, debajo de cómo se reparte tu sueldo, Kiri te dice cuánto te queda si pagas tus obligaciones, aparta el ahorro y divide el resto en partes iguales por semana: la mitad si te pagan quincenal, la cuarta parte si es mensual. Cada semana te muestra cuánto puedes gastar y cuánto puedes gastar hoy. Al cerrarla queda lograda (+15 monedas) o fallida, y si te pasas las siguientes se ajustan solas.") },
      { icon: "🗓️", title: tr("Semanas en el historial"), description: tr("En el historial eliges Periodo 1 o Periodo 2 y ves cuánto gastaste en cada semana de ese periodo.") },
      { icon: "🐜", title: tr("Gastos"), description: tr("La pestaña Gastos, entre Billetera y Presupuesto, es tu hormiguero. Cada vez que registras un gasto hormiga salen hormigas cargando los gastos hormiga del periodo, cada una con su nombre y su monto. Ahí registras gastos (también dictando o con la foto del recibo), ves en qué se te va la plata, simulas cuánto liberas si recortas los gastos hormiga y pruebas en el Simulador de Escenarios qué pasa si compras algo a cuotas.") },
      { icon: "📊", title: tr("Presupuesto"), description: tr("Crea categorías con límite mensual o quincenal (el mensual no se divide por quincenas) y vincúlalas a tus gastos fijos. En Distribución actual cada categoría sale del centro como un rayo de luz: más largo, más gastado. Toca el centro o una categoría para verla en grande y desliza a los lados para pasar a la siguiente; debajo queda su detalle, el lápiz para editarla y el botón Gasto. Con el botón de lista ves todas. Kiri sugiere la categoría según tu historial y te avisa al llegar al 80% y al 100%.") },
      { icon: "📈", title: tr("Tu futuro, con Kiri Coach"), description: tr("Pregúntale a Kiri Coach \"¿cuándo quedo libre de deudas?\" o \"¿cuánto tendré en un año si aporto 200 mil más?\": te calcula la fecha, los intereses que te ahorras y lo que tendrás, con tus datos reales. También está en el botón + > Simulador > Tu futuro.") },
    ],
  },
  {
    id: "obligaciones",
    number: 3,
    title: tr("Obligaciones"),
    Icon: Building2,
    navBlurb: tr("Gestiona tus compromisos y deudas"),
    subtitle: tr("¡Mantén tus compromisos a raya sin estrés! Todo lo que debes pagar en un solo lugar."),
    description: tr("Este es el lugar dedicado a gestionar todos tus compromisos financieros fijos e ineludibles. Desde deudas hasta facturas mensuales y pagos de tarjeta de crédito."),
    textColor: "text-blue-600 dark:text-blue-400",
    badgeSolid: "bg-blue-600",
    bgGradient: "from-blue-500/10 to-blue-900/5",
    borderColor: "border-blue-500/20",
    primeraVez: [tr("Registra tus gastos fijos, deudas y tarjetas."), tr("Marca cada pago y Kiri lo descuenta de tu billetera."), tr("Mira tus cupos y la mejor estrategia para salir de deudas.")],
    items: [
      { icon: "🏠", title: tr("Registrar gastos fijos"), description: tr("Añade tus pagos recurrentes (renta, internet, servicios) y dales 'check' al pagarlos. Activa el pago automático.") },
      { icon: "💳", title: tr("Deudas y tarjetas"), description: tr("Con \"Agregar deuda\" eliges qué registras: tarjeta de crédito, crédito de compras (Addi, Sistecrédito, Brilla…) o préstamo. Para tarjetas y créditos solo pones el nombre, el cupo, cuánto tienes ocupado y cuánto pagas al mes; la tasa y el día de pago son opcionales (sin día, Kiri toma fin de mes).") },
      { icon: "📏", title: tr("Tus cupos"), description: tr("Las tarjetas y créditos de compras nunca se terminan: aunque las dejes en $0 siguen ahí para tus compras. En \"Tus cupos\" ves cuánto tienes ocupado y disponible en cada una, y al pagar o comprar con tarjeta Kiri te avisa si quedarías muy alto o te pasarías del cupo (igual puedes registrarlo).") },
      { icon: "🧮", title: tr("Pagos con tarjeta de crédito"), description: tr("Al pagar una deuda, un gasto fijo o una compra con tu tarjeta, el interés se calcula igual que un pago en efectivo y la cuota de la tarjeta sube (monto ÷ cuotas) desde el próximo mes, como en el extracto. Cada pago a la tarjeta abona a cada compra solo su cuota del mes, así que la compra sigue sumando hasta su última cuota (o hasta que pagues el total de la tarjeta).") },
      { icon: "💵", title: tr("Avance en efectivo"), description: tr("En Billetera → Registrar Ingreso → Extra → Avance TC: el monto entra a tu billetera y a la tarjeta se suma ese monto más la comisión que te cobró el banco, dividido en las cuotas que elijas. No cuenta como ingreso en tu Balance, y si lo eliminas del historial también se quita de la tarjeta.") },
      { icon: "🏦", title: tr("Saldo real del banco"), description: tr("Al pagar una cuota, o cuando quieras con \"Actualizar saldo\" en cada tarjeta, escribe cuánto dice tu banco que debes: Kiri separa los intereses y cargos (o las compras que no registraste), te muestra tu tasa real y la usa en sus próximas estimaciones.") },
      { icon: "✅", title: tr("Cuota más baja"), description: tr("Si pagaste otro valor (ej. llegó $180.000 y no $182.000), marca \"Con este valor quedó pagada la cuota\" y no queda saldo pendiente ese periodo.") },
      { icon: "⏪", title: tr("Atrasos, adelantos y deshacer"), description: tr("Kiri marca las cuotas atrasadas de periodos anteriores, te deja adelantar la próxima y deshacer solo el último abono o todo el pago del periodo.") },
      { icon: "🤝", title: tr("Me deben"), description: tr("Todo lo que te deben: lo que prestaste en Social y a personas que no usan Kiri. A estas les registras los abonos y les recuerdas por WhatsApp con un toque.") },
      { icon: "⚡", title: tr("Estrategias de deuda"), description: tr("Compara 'Bola de Nieve' y 'Avalancha' para decidir qué deuda pagar primero.") },
    ],
  },
  {
    id: "balance",
    number: 4,
    title: tr("Balance"),
    Icon: BarChart3,
    navBlurb: tr("Analiza tu historia financiera"),
    subtitle: tr("¡Tu máquina del tiempo financiera! Un solo lugar para auditar tu progreso con gráficos súper visuales."),
    description: tr("Tu historial financiero y tus reportes en un solo módulo: filtra por periodo, revisa tus indicadores clave, tus gráficos y cada movimiento real que has hecho en la app."),
    textColor: "text-purple-600 dark:text-purple-400",
    badgeSolid: "bg-purple-600",
    bgGradient: "from-purple-500/10 to-purple-900/5",
    borderColor: "border-purple-500/20",
    primeraVez: [tr("Tus ingresos, gastos y ahorro del periodo en vivo."), tr("Gráficos e historial de cada movimiento."), tr("Exporta tu resumen a PDF.")],
    items: [
      { icon: "📊", title: tr("KPIs en vivo"), description: tr("6 indicadores animados: balance neto, total recibido, total gastado, ahorro del periodo, interés pagado e interés evitado por tus abonos extra.") },
      { icon: "📈", title: tr("Gráficos"), description: tr("Evolución del balance, ingresos vs. egresos y distribución de gastos por cada categoría que creaste en Presupuesto.") },
      { icon: "🔍", title: tr("Historial"), description: tr("Botón Historial: muestra tu periodo actual con buscador y filtros. Con \"Elegir mes\" ves meses anteriores dentro de la app (en quincenal, separados en Periodo 1 y Periodo 2).") },
      { icon: "🗑️", title: tr("Eliminar un gasto"), description: tr("Si registraste un gasto por error, elimínalo desde el historial: la plata vuelve a tu gasto libre (o a la tarjeta) y deja de contar en su categoría y en gastos hormiga.") },
      { icon: "📄", title: tr("Exportar a PDF"), description: tr("El botón PDF te pide elegir el mes antes de descargar el reporte.") },
    ],
  },
  {
    id: "social",
    number: 5,
    title: tr("Social"),
    Icon: Users,
    navBlurb: tr("Finanzas compartidas en equipo"),
    subtitle: tr("¡Mejorar tus finanzas es más divertido en equipo!"),
    description: tr("La dimensión social de tus finanzas. Conéctate con tus amigos, familia o pareja para ahorrar juntos, prestarse plata con fecha de pago y llevar el presupuesto del hogar en pareja."),
    textColor: "text-pink-600 dark:text-pink-400",
    badgeSolid: "bg-pink-600",
    bgGradient: "from-pink-500/10 to-pink-900/5",
    borderColor: "border-pink-500/20",
    primeraVez: [tr("Conéctate con tu pareja, familia o amigos."), tr("Ahorros, préstamos y deudas, agrupados por persona."), tr("Riega el árbol de tus amigos y regálales cofres.")],
    items: [
      { icon: "🤝", title: tr("Conexiones"), description: tr("Busca a alguien por usuario o correo, o envíale tu enlace de invitación con Copiar o Compartir: al registrarse quedan conectados como amigo, familia o pareja. Si solo quieres que conozca Kiri, elige Solo a Kiri: le llega la invitación pero no aparece en tu Social.") },
      { icon: "👪", title: tr("Entre amigos, familiar o en pareja"), description: tr("Al crear un ahorro, un préstamo a varias personas o una obligación compartida eliges el tipo de grupo. Entre amigos puedes sumar también a tu familia y a tu pareja; uno familiar es solo para familia y pareja; y en pareja, solo ustedes dos.") },
      { icon: "🐷", title: tr("Bolsillos compartidos"), description: tr("Creen metas de ahorro juntos y usen la calculadora inteligente para aportar lo justo según sus ingresos.") },
      { icon: "🧾", title: tr("Obligaciones compartidas"), description: tr("Reparte el arriendo, los servicios o una deuda: eliges con quién y cuánto pone cada uno. Tú le sigues pagando al banco o al arrendador y los demás te pasan su parte cada periodo; tú confirmas cuando te llega.") },
      { icon: "💞", title: tr("Presupuesto del hogar"), description: tr("Con tu pareja crean categorías compartidas (Comida, Salidas, Viajes, Renta…) con un tope mensual o quincenal — cualquiera de los dos lo cambia. Ven cuánto lleva cada uno y cuánto les queda.") },
      { icon: "🧾", title: tr("Gastos del hogar"), description: tr("Registra un gasto con el botón Gasto de la categoría, o elige \"Del hogar\" al registrar cualquier gasto. Sale de tu billetera, suma al tope compartido y le avisa a tu pareja; si llegan al 80% o se pasan, les avisa a los dos.") },
      { icon: "🕰️", title: tr("Lo que ya existía"), description: tr("¿Se prestaron plata hace tiempo, ya tenían algo ahorrado o venían pagando una deuda? Regístralo sin mover tu billetera: \"Ya nos prestamos antes\" en Préstamos (el otro lo confirma), \"Ya tenemos algo ahorrado\" en Ahorros y \"Ya la venían pagando\" en Deudas.") },
      { icon: "💸", title: tr("Préstamos con fecha de pago"), description: tr("Pide prestado a una persona o a varias a la vez, con la fecha en que vas a pagar (en 1 semana, 15 días, fin de mes o la que elijas) o en cuotas. Los dos ven cuántos días faltan, cualquiera puede cambiar la fecha y Kiri les recuerda el día antes, el día y si se atrasa.") },
      { icon: "🎁", title: tr("Regálale un cofre"), description: tr("Desde la tarjeta de una conexión toca \"Regalarle un cofre\": se paga con tus monedas del jardín y tu amigo lo abre en el suyo.") },
      { icon: "🔔", title: tr("Avisos al celular"), description: tr("Solicitudes de amistad, invitaciones aceptadas, préstamos y gastos del hogar te llegan a la campana y, si los activas en Perfil, a la barra de notificaciones del celular.") },
    ],
  },
  {
    id: "ahorro",
    number: 6,
    title: tr("Ahorro"),
    Icon: PiggyBank,
    navBlurb: tr("Tus metas, tu futuro"),
    subtitle: tr("¡El lugar donde tus metas cobran vida!"),
    description: tr("Tu espacio dedicado a hacer crecer tu dinero. Gestiona tus bolsillos de ahorro personales y sigue tu progreso."),
    textColor: "text-amber-600 dark:text-amber-400",
    badgeSolid: "bg-amber-600",
    bgGradient: "from-amber-500/10 to-amber-900/5",
    borderColor: "border-amber-500/20",
    primeraVez: [tr("Crea bolsillos para cada meta."), tr("Registra cada depósito y mira cómo avanzas."), tr("Arma tu fondo de emergencia.")],
    items: [
      { icon: "🎨", title: tr("Bolsillos de ahorro"), description: tr("Crea alcancías con colores e íconos para tus sueños y llénalas poco a poco.") },
      { icon: "💵", title: tr("Registrar depósitos"), description: tr("Añade dinero y mira cómo crecen tus metas. Estima el tiempo necesario para alcanzar cada objetivo.") },
      { icon: "🛡️", title: tr("Fondo de emergencia"), description: tr("Tu colchón para imprevistos: la meta mínima es cubrir 3 meses de tus gastos fijos y la ideal, 6.") },
      { icon: "👥", title: tr("Bolsillos compartidos"), description: tr("Los ahorros que crees en Social también aparecen aquí para que no los pierdas de vista.") },
    ],
  },
  {
    id: "registro-rapido",
    number: 7,
    title: tr("Registro Rápido"),
    Icon: Mic,
    navBlurb: tr("Voz y escáner: registra sin escribir"),
    subtitle: tr("¡Sin formularios! Habla, toma una foto o pídeselo a Kiri Coach."),
    description: tr("Desde el botón flotante de Kiri Coach (o el + de la barra inferior en el celular) registras lo que sea hablando, con una foto o en el chat. Kiri te muestra cada movimiento en una tarjeta para que lo revises: nada se guarda sin que toques Confirmar."),
    textColor: "text-cyan-600 dark:text-cyan-400",
    badgeSolid: "bg-cyan-600",
    bgGradient: "from-cyan-500/10 to-cyan-900/5",
    borderColor: "border-cyan-500/20",
    primeraVez: [tr("Dicta un gasto con tu voz."), tr("Toma foto a un recibo y Kiri lo lee."), tr("O pídeselo a Kiri Coach.")],
    items: [
      { icon: "🎙️", title: tr("Dictado por voz"), description: tr("Di algo como \"almorcé 18 mil, pagué el arriendo y ahorré 100 mil para el viaje\". Kiri separa cada cosa y la ubica: el gasto en su categoría, el pago en tu obligación, el ahorro en tu bolsillo. También entiende ingresos, préstamos (\"le presté 50 mil a Juan\"), deudas nuevas y categorías nuevas. Si prefieres, escríbelo.") },
      { icon: "📷", title: tr("Escáner de recibos"), description: tr("Toma o sube la foto de un recibo o factura: Kiri lee el comercio, el total y los productos. Puedes registrarlo todo en uno o separar por productos, y si reconoce una factura de tus gastos fijos (luz, internet…) la registra como pago. Si lee el valor pero no sabe a qué corresponde, tú eliges a dónde va.") },
      { icon: "💬", title: tr("Kiri Coach"), description: tr("Pregúntale lo que sea de la app (\"¿cómo funciona el presupuesto del hogar?\") o de tu plata (\"¿cómo voy este mes?\", \"¿qué deuda pago primero?\"). Conoce tus datos reales, te explica cada movimiento y también puede dejar listo un registro para que lo confirmes.") },
      { icon: "🔋", title: tr("Tu cuota de IA"), description: tr("Cada plan trae mensajes, dictados y escaneos al mes (BÁSICO 30/20/10, PLUS 150/100/30, PRO 500/300/100). Invitando amigos ganas usos extra que se suman a los de tu plan. Kiri te muestra cuántos te quedan y se renuevan el día 1. Separar un recibo por productos es de KIRI PRO.") },
    ],
  },
  {
    id: "movimientos",
    number: 8,
    title: tr("Movimientos del banco"),
    Icon: MailCheck,
    navBlurb: tr("Tus compras se anotan solas con las alertas del banco"),
    subtitle: tr("Compras con la tarjeta y Kiri ya lo sabe. Sin claves, sin conectar tu banco."),
    description: tr("Tu banco te manda un correo cada vez que compras o te llega plata. Si tu correo se los pasa a tu dirección de Kiri, Kiri los lee y te pregunta \"¿Lo registramos?\". Lo configuras una sola vez (unos 5 minutos) en Perfil → Movimientos del banco: ahí tienes el paso a paso según tu correo y si estás en el celular o el computador, con botones que abren Gmail u Outlook en el lugar justo. Es de KIRI PRO."),
    textColor: "text-sky-600 dark:text-sky-400",
    badgeSolid: "bg-sky-600",
    bgGradient: "from-sky-500/10 to-sky-900/5",
    borderColor: "border-sky-500/20",
    primeraVez: [tr("Tu banco te manda alertas por correo."), tr("Tu correo se las pasa a Kiri."), tr("Kiri te pregunta si las anota.")],
    accion: { texto: tr("Activarlo ahora"), href: "/movimientos" },
    items: [
      { icon: "🔔", title: tr("1. Activa las alertas por correo"), description: tr("En la app o la web de tu banco busca \"Alertas\" o \"Notificaciones\" y elige que te lleguen al correo. Si ya te llega un correo cuando compras, este paso ya está.") },
      { icon: "📧", title: tr("2. Copia tu dirección de Kiri"), description: tr("En Movimientos del banco está tu dirección personal (algo como k3fx…@movimientos.cyclonet.com.co) con el botón Copiar. Es solo tuya.") },
      { icon: "💻", title: tr("3. Gmail en el computador"), description: tr("Configuración → Ver todos los ajustes → Reenvío y correo POP/IMAP → Agregar una dirección de reenvío → pega tu dirección. Gmail le manda un código a Kiri y en Movimientos te sale el botón Aprobar: tócalo y confirma. Después, en el buscador de Gmail pega la búsqueda que Kiri te arma con tus bancos, toca las opciones de búsqueda → Crear filtro → Reenviarlo a tu dirección de Kiri → Crear filtro. Deja marcado \"Inhabilitar el reenvío\": así solo llega lo del banco.") },
      { icon: "📱", title: tr("Gmail desde el celular"), description: tr("La app de Gmail no deja crear filtros. Abre gmail.com en Chrome o Safari y pide la versión para computador (Chrome: ⋮ → Sitio para computadoras; Safari: aA → Solicitar sitio de escritorio) y haz los mismos pasos. Si tienes un computador a mano, es más fácil ahí.") },
      { icon: "🔁", title: tr("Outlook o Hotmail"), description: tr("En outlook.com: Configuración → Correo → Reglas → Agregar nueva regla. Condición: «De» con el correo completo de tu banco (entero, no solo la parte final). Acción: «Reenviar a» tu dirección de Kiri. Guardar. No uses «Redirigir a»: con esa casi nunca llega.") },
      { icon: "✅", title: tr("Confirma con un toque"), description: tr("Te llega un aviso al celular y a la campana: \"Gastaste $45.000 en Éxito. ¿Lo registramos?\". Al tocarlo se abre esa tarjeta; si algo no es así, toca la ficha y cámbiala. Luego Registrar y sigue la próxima. Nada se guarda sin tu sí.") },
      { icon: "💳", title: tr("Compras a crédito"), description: tr("Si pagaste con tarjeta de crédito, Addi o RappiCard, no sale de tu billetera: va a la tarjeta o crédito que tengas en Kiri. Kiri lo reconoce, o tú tocas \"A crédito\" y eliges cuál. También entiende los avances y el pago de la tarjeta.") },
      { icon: "🔒", title: tr("Deudas y gastos fijos"), description: tr("Si con esa plata pagaste algo que ya tienes en Obligaciones, toca No es eso → Pagué una deuda o Pagué un gasto fijo, y elige cuál. Queda pagado con su fecha y sale de tu billetera una sola vez.") },
      { icon: "🗓️", title: tr("Con su fecha real"), description: tr("Cada movimiento muestra el día en que pasó. Aunque lo registres una semana después, en tu historial queda con esa fecha.") },
      { icon: "↔️", title: tr("Entre tus cuentas"), description: tr("Si pasas plata de un banco a otro, Kiri junta la salida y la entrada: no cuenta como gasto ni como ingreso.") },
      { icon: "🛡️", title: tr("Seguro y privado"), description: tr("Kiri no entra a tu banco ni pide claves, y solo ve lo que tu filtro le reenvía. Solo acepta correos de bancos reales o reenviados desde un correo que tú digas que es tuyo. Para apagarlo, borra el filtro; si tu dirección se filtró, toca Cambiar dirección.") },
    ],
  },
  {
    id: "mi-plan",
    number: 9,
    title: tr("Tu plan Kiri"),
    Icon: Crown,
    navBlurb: tr("BÁSICO, PLUS y PRO: qué incluye cada uno"),
    subtitle: tr("Empieza gratis y crece cuando lo necesites."),
    description: tr("En Mi plan (desde Perfil) ves Invita y gana, tu acceso a FactoNet para ver y pagar tus facturas con los mismos datos de Kiri, y cuánto llevas usado este mes. En \"Cambiar de plan\" están los tres planes con lo que trae cada uno y sus precios, mensual o anual; te cambias ahí mismo con tu contraseña de Kiri."),
    textColor: "text-amber-600 dark:text-amber-400",
    badgeSolid: "bg-amber-600",
    bgGradient: "from-amber-500/10 to-amber-900/5",
    borderColor: "border-amber-500/20",
    primeraVez: [tr("Pruebas KIRI BÁSICO 30 días gratis, sin tarjeta."), tr("PLUS y PRO suman más IA y funciones."), tr("Mira aquí cuánto llevas usado este mes.")],
    items: [
      { icon: "🌱", title: tr("KIRI BÁSICO · $6.900/mes"), description: tr("O $69.000 al año. Para empezar: registra gastos, ingresos, deudas y gastos fijos sin límite, con tu plan semanal, árbol, misiones, tienda y fondo de emergencia. Incluye 5 categorías, 3 bolsillos, 1 registro en Me deben, 5 conexiones, 3 meses de historial y Kiri Coach con 30 mensajes al mes. Lo pruebas 30 días gratis, sin tarjeta, y nada de lo que registraste se borra.") },
      { icon: "📅", title: tr("Cuando termina tu prueba"), description: tr("Kiri te muestra los tres planes. Si no eliges ninguno, sigues en una versión limitada: registras a mano y conservas tu árbol y tu racha, pero sin Kiri Coach, dictado ni escáner, sin tu plan de cada semana, con 2 categorías, 1 bolsillo y el historial del mes. Al elegir un plan vuelve todo.") },
      { icon: "🏷️", title: tr("Tu primer mes"), description: tr("La primera vez que te suscribes, pagando mensual, tu primer mes vale $3.900 en KIRI BÁSICO, $10.400 en KIRI PLUS o $22.400 en KIRI PRO. Después pagas el precio normal.") },
      { icon: "✨", title: tr("KIRI PLUS · $14.900/mes"), description: tr("O $139.000 al año. 20 categorías, 10 bolsillos y deudas sin límite; préstamos y deudas compartidas, 3 bolsillos compartidos, proyecciones a 24 meses con recorte de gastos hormiga, 24 meses de historial y PDF. Kiri Coach te escribe cada semana cómo te fue, y cada mes llega un cofre raro a tu isla; 1 capullo por semana salva tu racha. Al activarlo recibes 300 monedas y un aspecto para tu árbol.") },
      { icon: "👑", title: tr("KIRI PRO · $24.900/mes"), description: tr("O $229.000 al año. Todo Kiri para ti: tus compras se anotan solas con las alertas del banco por correo, registros sin límite, escáner que separa el recibo por productos, escenarios guardados, historial completo, más IA, insignias exclusivas y soporte prioritario, Kiri Coach que te escribe cada semana, un cofre legendario cada mes, 2 capullos por semana para tu racha y, al activarlo, 400 monedas y a Don Gnomo en tu isla. Y si compartes los gastos de la casa, también el presupuesto del hogar.") },
      { icon: "🎁", title: tr("Invita y gana"), description: tr("Tu amigo llega con sus 30 días de prueba y el árbol Cerezo de regalo para su isla. Cuando registra sus primeros movimientos, los dos ganan +20 mensajes, +10 dictados y +5 escaneos de Kiri Coach, y tú +250 monedas, un cofre raro y un capullo para tu racha (si ya pagas, además 10% menos en tu próxima factura por amigo, hasta 50%); cuando se suscribe, si ya pagas tienes 50% de descuento en tu próxima factura (si no, 30 días de KIRI BÁSICO gratis). Sin tope, con niveles: 3 amigos = 1 mes gratis de tu plan, 10 amigos = 3 meses, 25 = 1 año.") },
      { icon: "🚧", title: tr("Límites del plan"), description: tr("Si llegas a un límite, Kiri te avisa y te lleva a Mi plan: nunca pierdes lo que ya registraste.") },
    ],
  },
]
