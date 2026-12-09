/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * Kiri Finance — Utilidades de Exportación (PDF)
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Genera un PDF profesional con el Balance General del usuario.
 * Incluye:
 *   - Encabezado con logo y datos del periodo
 *   - KPIs principales
 *   - Gráficas nativas (dibujadas con los datos reales, no capturas de
 *     pantalla) — funcionan igual para el mes actual o cualquier mes pasado
 *   - Resumen de deudas (total, pagado, intereses)
 *   - Resumen de ahorros (bolsillos + progreso)
 *   - Registro de consumos (gastos hormiga) por categoría
 *   - Comparación vs mes anterior
 *   - Tabla de transacciones detallada
 *   - Resumen final del mes
 */

import type { BalanceReport } from '@/lib/api-client'
import { tr, localeFecha } from "@/lib/i18n"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string | undefined | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString(localeFecha(), {
      day: '2-digit', month: 'short', year: 'numeric',
    })
  } catch { return String(iso) }
}

/** Todos los montos que vienen del backend pasan por acá — nunca un `as
 * number` a secas. Los campos Decimal de Prisma se serializan como STRING en
 * JSON; un `as number` es solo una promesa de TypeScript, no una conversión
 * real, así que sumarlos con `+` termina concatenando texto ("11300000" +
 * "4520000" → "114520000...") en vez de sumar. Esto ya se corrigió en el
 * backend para /reports/balance, pero esta función queda como resguardo. */
function num(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : (v as number)
  return typeof n === 'number' && !isNaN(n) ? n : 0
}

/** Las fuentes estándar del PDF solo traen Latin-1: emojis y símbolos raros
 * salían como basura ("Ø=ÜÊ") y además desordenaban el espaciado de la línea. */
function limpio(t: unknown): string {
  return String(t ?? '').replace(/[^ -ÿ–—’“”]/g, '').replace(/\s+/g, ' ').trim() || '—'
}

function fmtMoney(n: number): string {
  return `$${new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(num(n))}`
}

/** Versión compacta para ejes/etiquetas de gráficas donde el espacio es poco. */
function fmtCompact(n: number): string {
  const v = num(n)
  const abs = Math.abs(v)
  if (abs >= 1_000_000) return tr("${0}M", [(v / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')])
  if (abs >= 1_000) return tr("${0}K", [Math.round(v / 1000)])
  return fmtMoney(v)
}

function fmtPct(n: number): string {
  const v = num(n)
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const bigint = parseInt(clean, 16)
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255]
}

/** Etiqueta legible del periodo real del reporte (report.from/report.to) —
 * nunca la fecha de hoy, que es solo cuándo se GENERÓ el PDF, no de qué mes
 * son los datos. */
function formatPeriodLabel(fromIso: string, toIso: string): string {
  const from = new Date(fromIso)
  const to = new Date(toIso)
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return new Date().toLocaleDateString(localeFecha(), { month: 'long', year: 'numeric' })

  // "all" empieza en el año 2000 — tratarlo como histórico, no como un rango real.
  if (from.getFullYear() <= 2000) return tr("Todo el historial")

  const sameMonth = from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth()
  if (sameMonth) return from.toLocaleDateString(localeFecha(), { month: 'long', year: 'numeric' })

  const sameYear = from.getFullYear() === to.getFullYear()
  const fromLabel = from.toLocaleDateString(localeFecha(), sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' })
  const toLabel = to.toLocaleDateString(localeFecha(), { month: 'long', year: 'numeric' })
  return `${fromLabel} – ${toLabel}`
}

/** Une deudas/gastos fijos/hormiga/ingresos/ahorro en una sola lista, ordenada
 * por fecha desc — mismo criterio que el historial unificado de la app. */
function buildMovements(report: BalanceReport): { fecha: string; nombre: string; monto: number }[] {
  const rows: { fecha: string; nombre: string; monto: number }[] = []
  for (const p of (report.debtPayments ?? [])) {
    rows.push({ fecha: p.createdAt as string, nombre: (p.debtName as string) ?? tr("Deuda"), monto: -num(p.montoPagado) })
  }
  // Ledger real (fixedExpensePayments), acotado por el rango pedido — antes
  // usaba fixedExpenses.pagadoEstePeriodo, que siempre refleja el periodo
  // ACTUAL sin importar qué mes se esté exportando.
  for (const p of (report.fixedExpensePayments ?? [])) {
    rows.push({ fecha: p.createdAt as string, nombre: p.nombre as string, monto: -num(p.montoPagado) })
  }
  for (const e of report.impulseExpenses) {
    rows.push({ fecha: e.createdAt as string, nombre: e.nombre as string, monto: -num(e.monto) })
  }
  for (const r of (report.incomeRecords ?? [])) {
    rows.push({ fecha: r.createdAt as string, nombre: (r.tipo as string) === 'salario' ? tr("Sueldo") : tr("Ingreso extra"), monto: num(r.monto) })
  }
  for (const sv of report.savingsHistory.filter(e => (e.tipo as string) === 'ahorro')) {
    rows.push({ fecha: sv.createdAt as string, nombre: tr("Ahorro — {0}", [sv.periodo as string]), monto: -num(sv.monto) })
  }
  // Retirar de un bolsillo devuelve dinero al saldo disponible — signo
  // positivo, como un ingreso (antes no dejaba ningún rastro en el PDF).
  for (const sv of report.savingsHistory.filter(e => (e.tipo as string) === 'retiro')) {
    rows.push({ fecha: sv.createdAt as string, nombre: tr("Retiro de ahorro — {0}", [sv.periodo as string]), monto: num(sv.monto) })
  }
  return rows.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
}

// ─── Export PDF ───────────────────────────────────────────────────────────────

export async function exportToPdf(report: BalanceReport, filename = 'kiri-balance'): Promise<void> {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const s = report.summary
  const pageWidth = 210
  const margin = 14
  const contentWidth = pageWidth - margin * 2

  // Colores del brand
  const GREEN = [16, 185, 129] as [number, number, number]
  const DARK_GREEN = [10, 31, 20] as [number, number, number]
  const LIGHT_BG = [248, 250, 248] as [number, number, number]
  const RED = [239, 68, 68] as [number, number, number]
  const PURPLE = [99, 102, 241] as [number, number, number]
  const GRAY_LINE = [229, 231, 235] as [number, number, number]
  type RGB = [number, number, number]

  // Deuda + compromisos VIGENTES ahora mismo — a diferencia de s.totalDebts
  // (que es cuánto se ABONÓ a deudas dentro del periodo elegido, útil para
  // "cuánto gasté" pero engañoso en una tarjeta que dice "Obligaciones": un
  // mes sin abonos mostraba $0 aunque el usuario tuviera deudas activas por
  // millones, con la tabla de deudas justo debajo mostrándolas.
  const activeDebts = report.debts.filter(d => (d.estado as string) === 'activa')
  const totalDeudaActual = activeDebts.reduce((a, d) => a + num(d.saldoRestante), 0)
  const totalMontoOriginal = activeDebts.reduce((a, d) => a + num(d.montoTotal), 0)
  const totalFixedMensual = report.fixedExpenses.reduce((a, f) => a + num(f.monto), 0)
  const totalObligacionesActuales = totalDeudaActual + totalFixedMensual

  /** Título de sección con línea de acento — reemplaza los `doc.text` sueltos
   * repetidos para que cada bloque del reporte se vea igual. */
  const sectionTitle = (label: string, atY: number, ayuda?: string): number => {
    doc.setFillColor(GREEN[0], GREEN[1], GREEN[2])
    doc.roundedRect(margin, atY - 4, 3, 5.2, 1.2, 1.2, 'F')
    doc.setFontSize(12.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(17, 24, 39)
    doc.text(label, margin + 6, atY)
    if (!ayuda) return atY + 5
    doc.setFontSize(7.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(140, 140, 150)
    doc.text(ayuda, margin + 6, atY + 4.5)
    return atY + 9
  }

  const emptyState = (label: string, atY: number): number => {
    doc.setFillColor(LIGHT_BG[0], LIGHT_BG[1], LIGHT_BG[2])
    doc.roundedRect(margin, atY, contentWidth, 12, 2, 2, 'F')
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(140, 140, 150)
    doc.text(label, margin + 4, atY + 7.5)
    return atY + 18
  }

  // ── Gráfica de evolución (barras ingresos vs egresos) dibujada con los
  // datos reales de monthlySeries — a diferencia de una captura de pantalla
  // (html2canvas), esto funciona igual para el mes actual que para cualquier
  // mes pasado exportado desde "Elegir meses", donde nunca hay nada en
  // pantalla para capturar.
  const drawEvolutionChart = (series: BalanceReport['monthlySeries'], atX: number, atY: number, w: number, h: number): number => {
    if (!series || series.length === 0) return emptyState(tr("Sin datos suficientes para graficar."), atY)

    const maxVal = Math.max(1, ...series.flatMap(m => [m.ingresos, m.egresos]))
    const chartH = h
    const axisY = atY + chartH
    const n = series.length
    const groupW = w / n
    const barW = Math.min(6, groupW * 0.32)

    doc.setDrawColor(GRAY_LINE[0], GRAY_LINE[1], GRAY_LINE[2])
    doc.line(atX, axisY, atX + w, axisY)

    // Línea guía + etiqueta del valor máximo, para dar escala a las barras.
    doc.setFontSize(6)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(160, 160, 170)
    doc.text(fmtCompact(maxVal), atX, atY - 1)
    doc.setLineDashPattern([0.8, 0.8], 0)
    doc.setDrawColor(240, 240, 242)
    doc.line(atX, atY, atX + w, atY)
    doc.setLineDashPattern([], 0)

    series.forEach((m, i) => {
      const cx = atX + i * groupW + groupW / 2
      const hIn = Math.max(0, (m.ingresos / maxVal) * chartH)
      const hEg = Math.max(0, (m.egresos / maxVal) * chartH)
      doc.setFillColor(GREEN[0], GREEN[1], GREEN[2])
      doc.roundedRect(cx - barW - 0.6, axisY - hIn, barW, hIn, 0.6, 0.6, 'F')
      doc.setFillColor(RED[0], RED[1], RED[2])
      doc.roundedRect(cx + 0.6, axisY - hEg, barW, hEg, 0.6, 0.6, 'F')

      doc.setFontSize(6)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(120, 120, 130)
      const label = m.month.length > 6 ? m.month.slice(0, 6) : m.month
      doc.text(label, cx, axisY + 4, { align: 'center' })
    })

    // Leyenda
    const legendY = axisY + 9
    doc.setFillColor(GREEN[0], GREEN[1], GREEN[2])
    doc.rect(atX, legendY - 2.2, 2.6, 2.6, 'F')
    doc.setFontSize(7)
    doc.setTextColor(80, 80, 90)
    doc.text(tr("Ingresos"), atX + 4, legendY)
    doc.setFillColor(RED[0], RED[1], RED[2])
    doc.rect(atX + 24, legendY - 2.2, 2.6, 2.6, 'F')
    doc.text(tr("Egresos"), atX + 28, legendY)

    return legendY + 6
  }


  // ══════════════════════════════════════════════════════════════════════════
  // PÁGINA 1 — "Tu mes en una mirada": veredicto, números grandes, a dónde se
  // fue la plata, 3 cosas para saber y la evolución mes a mes. Todo dibujado
  // con formas (las fuentes estándar de jsPDF no tienen emojis ni flechas).
  // ══════════════════════════════════════════════════════════════════════════

  const now = new Date()
  // El periodo del reporte es el de report.from/report.to, NUNCA la fecha de hoy.
  const periodLabel = formatPeriodLabel(report.from, report.to)
  const periodoTitulo = periodLabel.charAt(0).toUpperCase() + periodLabel.slice(1)

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const ink = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const font = (size: number, style: 'normal' | 'bold' | 'italic' = 'normal') => { doc.setFontSize(size); doc.setFont('helvetica', style) }
  const mezclar = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB

  /** Franja con degradado (tiras finas: jsPDF no trae degradados). */
  const degradado = (x: number, yy: number, w: number, h: number, de: RGB, a: RGB) => {
    const pasos = 40
    for (let i = 0; i < pasos; i++) { fill(mezclar(de, a, i / (pasos - 1))); doc.rect(x, yy + (h * i) / pasos, w, h / pasos + 0.3, 'F') }
  }

  /** Arbolito dibujado: tronco, copa en tres bolas y su isla. */
  const arbolito = (cx: number, base: number, escala: number) => {
    fill([74, 145, 98]); doc.ellipse(cx, base, 16 * escala, 3.2 * escala, 'F')
    fill([121, 85, 58]); doc.roundedRect(cx - 1.6 * escala, base - 14 * escala, 3.2 * escala, 14 * escala, 1, 1, 'F')
    fill([82, 183, 136]); doc.circle(cx - 6 * escala, base - 15 * escala, 6.5 * escala, 'F')
    fill([64, 145, 108]); doc.circle(cx + 6 * escala, base - 16 * escala, 6.5 * escala, 'F')
    fill([116, 198, 157]); doc.circle(cx, base - 22 * escala, 8 * escala, 'F')
    fill([239, 68, 68]); doc.circle(cx - 4 * escala, base - 19 * escala, 1.3 * escala, 'F'); doc.circle(cx + 5 * escala, base - 14 * escala, 1.3 * escala, 'F')
    fill([250, 204, 21]); doc.circle(cx + 2 * escala, base - 25 * escala, 1.1 * escala, 'F')
  }

  /** Burbuja de color con un símbolo ASCII adentro (+, -, $, %, !, ...). */
  const burbuja = (cx: number, cy: number, r: number, color: RGB, simbolo: string) => {
    fill(color); doc.circle(cx, cy, r, 'F')
    font(r * 2.4, 'bold'); doc.setTextColor(255, 255, 255)
    doc.text(simbolo, cx, cy + r * 0.42, { align: 'center' })
  }

  // ── Encabezado ──
  degradado(0, 0, pageWidth, 46, [27, 67, 50], [45, 106, 79])
  // hojitas de fondo
  fill([52, 120, 88]); [[120, 8, 3], [140, 36, 2], [100, 30, 1.6], [170, 6, 2.2], [196, 40, 2.6]].forEach(([cx, cy, r]) => doc.circle(cx, cy, r, 'F'))
  arbolito(178, 40, 1)
  ink([183, 228, 199]); font(8.5, 'bold'); doc.text(tr("KIRI FINANCE"), margin, 13)
  doc.setTextColor(255, 255, 255); font(21, 'bold'); doc.text(tr("Tu balance"), margin, 24)
  ink([216, 243, 220]); font(13, 'bold'); doc.text(periodoTitulo, margin, 32)
  ink([183, 228, 199]); font(8)
  doc.text(tr("Generado el {0}", [now.toLocaleDateString(localeFecha(), { day: 'numeric', month: 'long', year: 'numeric' })]), margin, 39)

  let y = 54

  // ── El veredicto: ¿te sobró o te faltó? ──
  const neto = s.totalIngreso - s.totalEgreso
  const positivo = neto >= 0
  const colorVeredicto: RGB = positivo ? GREEN : RED
  fill(positivo ? [236, 253, 245] : [254, 242, 242]); doc.roundedRect(margin, y, contentWidth, 26, 4, 4, 'F')
  burbuja(margin + 11, y + 13, 7, colorVeredicto, positivo ? '+' : '!')
  ink(colorVeredicto); font(14, 'bold')
  doc.text(positivo ? tr("Te sobraron {0}", [fmtMoney(neto)]) : tr("Gastaste {0} más de lo que entró", [fmtMoney(Math.abs(neto))]), margin + 23, y + 11)
  ink([75, 85, 99]); font(8.5)
  const porCien = s.totalIngreso > 0 ? Math.round((s.totalEgreso / s.totalIngreso) * 100) : 0
  const ahorroCien = s.totalIngreso > 0 ? Math.round((s.totalSaved / s.totalIngreso) * 100) : 0
  doc.text(s.totalIngreso > 0
    ? tr("De cada $100 que recibiste, gastaste ${0} y ahorraste ${1}.", [porCien, ahorroCien])
    : tr("No registraste ingresos en este periodo: registra tu sueldo para ver cómo te fue."), margin + 23, y + 18)
  y += 33

  // ── Los 4 números que importan ──
  const tiles: { titulo: string; valor: number; nota: string; color: RGB; fondo: RGB; simbolo: string }[] = [
    { titulo: tr("Recibiste"), valor: s.totalIngreso, nota: tr("Sueldo y extras"), color: GREEN, fondo: [236, 253, 245], simbolo: '+' },
    { titulo: tr("Gastaste"), valor: s.totalEgreso, nota: tr("Pagos, fijos y gastos"), color: RED, fondo: [254, 242, 242], simbolo: '-' },
    { titulo: tr("Ahorraste"), valor: s.totalSaved, nota: tr("En tus bolsillos"), color: [20, 184, 166], fondo: [240, 253, 250], simbolo: '$' },
    { titulo: tr("Por pagar"), valor: totalObligacionesActuales, nota: tr("Deudas + fijos del mes"), color: PURPLE, fondo: [238, 242, 255], simbolo: '%' },
  ]
  const tileW = (contentWidth - 3 * 4) / 4
  tiles.forEach((t, i) => {
    const x = margin + i * (tileW + 4)
    fill(t.fondo); doc.roundedRect(x, y, tileW, 27, 3, 3, 'F')
    fill(t.color); doc.roundedRect(x, y, tileW, 2.2, 1, 1, 'F')
    burbuja(x + 7, y + 9.5, 3.6, t.color, t.simbolo)
    ink([75, 85, 99]); font(7.5, 'bold'); doc.text(t.titulo, x + 12.5, y + 10.6)
    ink(t.color); font(11.5, 'bold'); doc.text(fmtMoney(t.valor), x + 3.5, y + 19.5)
    ink([140, 140, 150]); font(6.5); doc.text(t.nota, x + 3.5, y + 24)
  })
  y += 35

  // ── ¿En qué se fue tu plata? ──
  y = sectionTitle(tr("¿En qué se fue tu plata?"), y, tr("Cada barra es una parte de todo lo que gastaste o pagaste."))
  // El ahorro tiene su propia tarjeta: aquí solo lo que se gastó o se pagó
  const cats = [...(report.categoryDistribution ?? [])].filter(c => c.name !== 'Ahorro' && num(c.value) > 0).sort((a, b) => num(b.value) - num(a.value)).slice(0, 6)
  if (cats.length > 0) {
    const totalCat = cats.reduce((a, c) => a + num(c.value), 0) || 1
    const top = cats[0]
    // Lo más grande, dicho en una frase
    fill([255, 251, 235]); doc.roundedRect(margin, y, contentWidth, 9, 2.5, 2.5, 'F')
    burbuja(margin + 5, y + 4.5, 2.6, [245, 158, 11], '!')
    ink([146, 64, 14]); font(8, 'bold')
    doc.text(tr("Lo que más pesó: {0}, {1} ({2}% del total)", [tr(top.name), fmtMoney(top.value), Math.round((num(top.value) / totalCat) * 100)]), margin + 10, y + 6)
    y += 13
    const labelW = 34, valueW = 34
    const barMax = contentWidth - labelW - valueW
    cats.forEach((c, i) => {
      const pct = num(c.value) / totalCat
      const color = hexToRgb(c.color)
      ink([55, 65, 81]); font(8, i === 0 ? 'bold' : 'normal'); doc.text(tr(c.name), margin, y + 4)
      doc.setFillColor(243, 244, 246); doc.roundedRect(margin + labelW, y, barMax, 5.5, 2.75, 2.75, 'F')
      fill(mezclar(color, [0, 0, 0], 0.08)); doc.roundedRect(margin + labelW, y, Math.max(5.5, barMax * pct), 5.5, 2.75, 2.75, 'F')
      ink([31, 41, 55]); font(8, 'bold'); doc.text(`${Math.round(pct * 100)}%`, margin + labelW + barMax + 3, y + 4.2)
      ink([107, 114, 128]); font(7.5); doc.text(fmtCompact(c.value), pageWidth - margin, y + 4.2, { align: 'right' })
      y += 8
    })
    y += 4
  } else {
    y = emptyState(tr("Sin gastos registrados en este periodo para distribuir por categoría."), y)
  }

  // ── 3 cosas para saber ──
  const hormigas = report.impulseExpenses.filter(e => e.esHormiga !== false)
  const totalHormigas = hormigas.reduce((a, e) => a + num(e.monto), 0)
  const pctDeudaPagada = totalMontoOriginal > 0 ? Math.round(((totalMontoOriginal - totalDeudaActual) / totalMontoOriginal) * 100) : null
  const serie = report.monthlySeries ?? []
  const actualMes = serie[serie.length - 1], anteriorMes = serie[serie.length - 2]
  const consejos: { texto: string; color: RGB }[] = []
  if (totalHormigas > 0) consejos.push({ color: [244, 114, 182], texto: tr("Tus gastos hormiga sumaron {0} en {1} compras. Si los bajas a la mitad, te quedan {2} más.", [fmtMoney(totalHormigas), hormigas.length, fmtMoney(totalHormigas / 2)]) })
  if (s.totalIngreso > 0) consejos.push(ahorroCien >= 10
    ? { color: GREEN, texto: tr("Ahorraste el {0}% de lo que recibiste. ¡Pasaste la meta sana del 10%!", [ahorroCien]) }
    : { color: [245, 158, 11], texto: tr("Ahorraste el {0}% de lo que recibiste. La meta sana es apartar al menos el 10%.", [ahorroCien]) })
  if (actualMes && anteriorMes && anteriorMes.egresos > 0) {
    const cambio = Math.round(((actualMes.egresos - anteriorMes.egresos) / anteriorMes.egresos) * 100)
    consejos.push(cambio <= 0
      ? { color: GREEN, texto: tr("Gastaste {0}% menos que el mes anterior. ¡Así se hace!", [Math.abs(cambio)]) }
      : { color: RED, texto: tr("Gastaste {0}% más que el mes anterior. Revisa qué cambió.", [cambio]) })
  }
  if (pctDeudaPagada !== null && consejos.length < 3) consejos.push({ color: PURPLE, texto: tr("Ya pagaste el {0}% de tus deudas. Cada abono te acerca a quedar libre.", [pctDeudaPagada]) })
  if (s.interesEvitado > 0 && consejos.length < 3) consejos.push({ color: [20, 184, 166], texto: tr("Te ahorraste {0} en intereses por abonar antes de tiempo.", [fmtMoney(s.interesEvitado)]) })
  if (consejos.length === 0) consejos.push({ color: GREEN, texto: tr("Registra tus ingresos y gastos del mes y aquí verás qué hacer para que te rinda más.") })

  if (y > 220) { doc.addPage(); y = 20 }
  y = sectionTitle(tr("3 cosas para saber"), y, tr("Lo más importante de tu mes, en corto."))
  consejos.slice(0, 3).forEach((c, i) => {
    const lineas = doc.splitTextToSize(c.texto, contentWidth - 16) as string[]
    const alto = Math.max(11, lineas.length * 4 + 5)
    doc.setFillColor(249, 250, 251); doc.roundedRect(margin, y, contentWidth, alto, 2.5, 2.5, 'F')
    burbuja(margin + 6, y + alto / 2, 3.6, c.color, String(i + 1))
    ink([55, 65, 81]); font(8.5); doc.text(lineas, margin + 13, y + alto / 2 - (lineas.length - 1) * 2 + 1.2)
    y += alto + 3
  })
  y += 3

  // ── Mes a mes ──
  if (serie.length > 1) {
    if (y > 225) { doc.addPage(); y = 20 }
    y = sectionTitle(tr("Mes a mes"), y, tr("Verde lo que entró, rojo lo que salió."))
    y = drawEvolutionChart(serie, margin, y + 5, contentWidth, 30)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PÁGINAS SIGUIENTES — el detalle completo
  // ══════════════════════════════════════════════════════════════════════════

  // ── Tus últimos movimientos (en la portada si caben al menos 3) ──
  const caben = Math.floor((272 - (y + 12)) / 9)
  if (caben < 3) { doc.addPage(); y = 20 }
  y = sectionTitle(tr("Tus últimos movimientos"), y, tr("Lo más reciente que entró y salió."))
  const recentMovements = buildMovements(report).slice(0, caben < 3 ? 8 : Math.min(8, caben))
  if (recentMovements.length > 0) {
    recentMovements.forEach((m, i) => {
      const rowY = y + i * 9
      if (i % 2 === 0) { doc.setFillColor(249, 250, 251); doc.roundedRect(margin, rowY, contentWidth, 9, 2, 2, 'F') }
      burbuja(margin + 5, rowY + 4.5, 2.6, m.monto >= 0 ? GREEN : RED, m.monto >= 0 ? '+' : '-')
      ink([55, 65, 81]); font(8, 'bold'); doc.text(limpio(m.nombre).slice(0, 60), margin + 11, rowY + 5.6)
      ink([156, 163, 175]); font(7); doc.text(fmtDate(m.fecha), margin + 110, rowY + 5.6)
      ink(m.monto >= 0 ? GREEN : RED); font(8.5, 'bold')
      doc.text(`${m.monto >= 0 ? '+' : '-'}${fmtMoney(Math.abs(m.monto))}`, pageWidth - margin - 3, rowY + 5.6, { align: 'right' })
    })
    y += recentMovements.length * 9 + 8
  } else {
    y = emptyState(tr("Sin movimientos en este periodo."), y)
  }

  doc.addPage()
  y = 20

  // ══════════════════════════════════════════════════════════════════════════
  // RESUMEN DE DEUDAS
  // ══════════════════════════════════════════════════════════════════════════

  y = sectionTitle(tr("Tus deudas"), y, tr("Cuánto debes todavía y cuánto has avanzado.")) + 1

  // Tabla de deudas
  const debtRows = activeDebts.map(d => [
    limpio(d.nombre),
    d.acreedor ? limpio(d.acreedor) : '—',
    fmtMoney(num(d.montoTotal)),
    fmtMoney(num(d.saldoRestante)),
    d.tasaInteres ? tr("{0}% M.V.", [num(d.tasaInteres).toFixed(2)]) : '—',
    fmtMoney(num(d.cuotaPeriodo)),
  ])

  if (debtRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [[tr("Obligación"), tr("Acreedor"), tr("Saldo total"), tr("Saldo restante"), tr("Interés"), tr("Cuota")]],
      body: debtRows,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: DARK_GREEN, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      alternateRowStyles: { fillColor: [245, 250, 248] },
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 28 },
        2: { cellWidth: 26, halign: 'right' },
        3: { cellWidth: 26, halign: 'right' },
        4: { cellWidth: 22, halign: 'center' },
        5: { cellWidth: 24, halign: 'right' },
      },
      margin: { left: margin, right: margin },
    })

    y = (doc as any).lastAutoTable.finalY + 4
  } else {
    y = emptyState(tr("No hay deudas activas. ¡Felicidades!"), y)
  }

  // Resumen de intereses — usa totalDeudaActual/totalMontoOriginal (ya
  // convertidos con num()) calculados arriba, en vez de volver a sumar los
  // campos crudos acá — esto es justo lo que antes producía "Saldo restante
  // $1.130.000.045.200.002.130.000" y "-42641511113962172% Pagado": sumar
  // con `+` un campo Decimal que llegaba como string concatenaba texto en
  // vez de sumar números, y ese número gigante sin sentido se colaba tanto
  // en el total como en el porcentaje calculado a partir de él.
  const pctPagado = totalMontoOriginal > 0
    ? Math.round(((totalMontoOriginal - totalDeudaActual) / totalMontoOriginal) * 100)
    : 0

  // Cards de intereses — "Interés evitado" es un cálculo real (motor de
  // amortización comparando el plan original vs el proyectado desde el saldo
  // actual), no una estimación — ver summary.interesEvitado en el backend.
  const interestCards = [
    { label: tr("Total de deudas"), value: fmtMoney(totalMontoOriginal) },
    { label: tr("Saldo restante"), value: fmtMoney(totalDeudaActual) },
    { label: tr("{0}% Pagado", [pctPagado]), value: '' },
    { label: tr("Interés evitado"), value: fmtMoney(s.interesEvitado) },
    { label: tr("Capital abonado este periodo"), value: fmtMoney(s.totalCapitalAbonado) },
  ]

  const icWidth = (pageWidth - margin * 2 - 4 * 2) / 3
  const drawInterestCard = (c: { label: string; value: string }, x: number, rowY: number) => {
    doc.setFillColor(245, 250, 248)
    doc.roundedRect(x, rowY, icWidth, 12, 1.5, 1.5, 'F')
    doc.setFontSize(6)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(100, 100, 120)
    doc.text(c.label, x + 3, rowY + 5)
    if (c.value) {
      doc.setFontSize(8)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(40, 40, 60)
      doc.text(c.value, x + 3, rowY + 10)
    }
  }
  interestCards.slice(0, 3).forEach((c, i) => drawInterestCard(c, margin + i * (icWidth + 2), y))
  y += 14
  interestCards.slice(3, 5).forEach((c, i) => drawInterestCard(c, margin + i * (icWidth + 2), y))
  y += 18

  // ══════════════════════════════════════════════════════════════════════════
  // RESUMEN DE AHORROS
  // ══════════════════════════════════════════════════════════════════════════

  if (y > 250) { doc.addPage(); y = 20 }

  y = sectionTitle(tr("Tus ahorros"), y, tr("Lo que apartaste en el periodo.")) + 1

  const savingsRows = report.savingsHistory
    .filter(e => (e.tipo as string) === 'ahorro')
    .map(e => [
      e.periodo as string,
      fmtMoney(num(e.monto)),
      fmtDate(e.createdAt as string),
    ])

  if (savingsRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [[tr("Periodo"), tr("Monto ahorrado"), tr("Fecha")]],
      body: savingsRows,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold', fontSize: 7 },
      alternateRowStyles: { fillColor: [245, 255, 250] },
      margin: { left: margin, right: margin },
      tableWidth: 120,
    })
    y = (doc as any).lastAutoTable.finalY + 6
  } else {
    y = emptyState(tr("Sin registros de ahorro en este periodo."), y)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // REGISTRO DE CONSUMOS (gastos hormiga) — por categoría
  // ══════════════════════════════════════════════════════════════════════════

  if (y > 235) { doc.addPage(); y = 20 }

  y = sectionTitle(tr("Registro de consumos"), y, tr("Cada compra que registraste en el periodo.")) + 1

  if (report.impulseExpenses.length > 0) {
    const totalConsumos = report.impulseExpenses.reduce((a, e) => a + num(e.monto), 0)
    const totalHormiga = report.impulseExpenses.filter(e => e.esHormiga !== false).reduce((a, e) => a + num(e.monto), 0)

    // Mini resumen antes de la tabla: todo lo registrado y cuánto fue hormiga
    doc.setFillColor(255, 247, 237)
    doc.roundedRect(margin, y, contentWidth, 10, 2, 2, 'F')
    doc.setFontSize(7.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(180, 83, 9)
    doc.text(tr("Total en compras: {0} ({1})", [fmtMoney(totalConsumos), report.impulseExpenses.length]), margin + 4, y + 6.5)
    doc.setFont('helvetica', 'normal')
    doc.text(tr("De eso, gastos hormiga: {0}", [fmtMoney(totalHormiga)]), margin + contentWidth / 2, y + 6.5)
    y += 14

    const consumoRows = report.impulseExpenses
      .slice()
      .sort((a, b) => new Date(b.createdAt as string).getTime() - new Date(a.createdAt as string).getTime())
      .slice(0, 20)
      .map(e => [
        fmtDate(e.createdAt as string),
        limpio(e.nombre),
        limpio(e.categoriaNombre || e.categoria || tr("Otro")),
        fmtMoney(num(e.monto)),
      ])

    autoTable(doc, {
      startY: y,
      head: [[tr("Fecha"), tr("Consumo"), tr("Categoría"), tr("Monto")]],
      body: consumoRows,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [255, 179, 198], textColor: [90, 30, 45], fontStyle: 'bold', fontSize: 7 },
      alternateRowStyles: { fillColor: [255, 248, 250] },
      columnStyles: {
        0: { cellWidth: 24 },
        1: { cellWidth: 70 },
        2: { cellWidth: 34 },
        3: { cellWidth: 28, halign: 'right' },
      },
      margin: { left: margin, right: margin },
    })
    y = (doc as any).lastAutoTable.finalY + 6
  } else {
    y = emptyState(tr("Sin gastos hormiga registrados en este periodo. ¡Buen control!"), y)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // COMPARACIÓN VS MES ANTERIOR
  // ══════════════════════════════════════════════════════════════════════════

  // Verificar si hay más de un mes de data
  if (report.monthlySeries && report.monthlySeries.length >= 2) {
    const current = report.monthlySeries[report.monthlySeries.length - 1]
    const previous = report.monthlySeries[report.monthlySeries.length - 2]

    if (y > 240) { doc.addPage(); y = 20 }

    y = sectionTitle(tr("Comparación vs mes anterior"), y, tr("Si el número es negativo en egresos, ¡gastaste menos!")) + 1

    const compData = [
      { label: tr("Ingresos"), current: current.ingresos, previous: previous.ingresos },
      { label: tr("Egresos"), current: current.egresos, previous: previous.egresos },
      { label: tr("Balance"), current: current.ingresos - current.egresos, previous: previous.ingresos - previous.egresos },
    ]

    autoTable(doc, {
      startY: y,
      head: [[tr("Concepto"), tr("Mes actual"), tr("Mes anterior"), tr("Variación")]],
      body: compData.map(c => {
        const variation = previous.ingresos > 0 || previous.egresos > 0
          ? ((c.current - c.previous) / Math.max(Math.abs(c.previous), 1)) * 100
          : 0
        return [
          c.label,
          fmtMoney(c.current),
          fmtMoney(c.previous),
          fmtPct(variation),
        ]
      }),
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: PURPLE, textColor: 255, fontStyle: 'bold', fontSize: 8 },
      alternateRowStyles: { fillColor: [248, 248, 255] },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 35, halign: 'right' },
        2: { cellWidth: 35, halign: 'right' },
        3: { cellWidth: 30, halign: 'center' },
      },
      margin: { left: margin, right: margin },
      tableWidth: 140,
    })

    y = (doc as any).lastAutoTable.finalY + 6
  }

  // ══════════════════════════════════════════════════════════════════════════
  // TABLA DE TRANSACCIONES
  // ══════════════════════════════════════════════════════════════════════════

  if (y > 230) { doc.addPage(); y = 20 }

  y = sectionTitle(tr("Detalle de transacciones"), y, tr("Todo lo que se movió, del más reciente al más antiguo.")) + 1

  const txRows: string[][] = []

  // Income records
  for (const r of (report.incomeRecords ?? [])) {
    txRows.push([
      fmtDate(r.createdAt as string),
      (r.tipo as string) === 'salario' ? tr("Sueldo") : tr("Ingreso Extra"),
      (r.tipo as string) === 'salario' ? tr("Salario registrado") : tr("Ingreso extra"),
      `+${fmtMoney(num(r.monto))}`,
    ])
  }

  // Debt payments
  for (const p of (report.debtPayments ?? [])) {
    txRows.push([
      fmtDate(p.createdAt as string),
      tr("Pago deuda"),
      tr("{0} (Capital: {1}, Interés: {2})", [p.debtName ?? tr("Deuda"), fmtMoney(num(p.abonoCapital)), fmtMoney(num(p.pagoInteres))]),
      `-${fmtMoney(num(p.montoPagado))}`,
    ])
  }

  // Fixed expenses paid — ledger real (fixedExpensePayments), acotado por el
  // rango pedido, no fixedExpenses.pagadoEstePeriodo (siempre el mes actual).
  for (const p of (report.fixedExpensePayments ?? [])) {
    txRows.push([
      fmtDate(p.createdAt as string),
      tr("Gasto fijo"),
      limpio(p.nombre),
      `-${fmtMoney(num(p.montoPagado))}`,
    ])
  }

  // Impulse expenses (top 15)
  for (const e of report.impulseExpenses.slice(0, 15)) {
    txRows.push([
      fmtDate(e.createdAt as string),
      tr("Gasto hormiga"),
      `${limpio(e.nombre)} (${limpio(e.categoriaNombre || e.categoria || tr("Otro"))})`,
      `-${fmtMoney(num(e.monto))}`,
    ])
  }

  // Ordenar por fecha
  txRows.sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime())

  if (txRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [[tr("Fecha"), tr("Tipo"), tr("Descripción"), tr("Monto")]],
      body: txRows,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: DARK_GREEN, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [248, 250, 248] },
      columnStyles: {
        0: { cellWidth: 18 },
        1: { cellWidth: 20 },
        2: { cellWidth: 118 },
        3: { cellWidth: 24, halign: 'right' },
      },
      margin: { left: margin, right: margin },
    })

    y = (doc as any).lastAutoTable.finalY + 6
  } else {
    y = emptyState(tr("Sin transacciones registradas en este periodo."), y)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RESUMEN FINAL DEL MES
  // ══════════════════════════════════════════════════════════════════════════

  if (y > 255) { doc.addPage(); y = 20 }

  // Banner verde
  doc.setFillColor(245, 255, 250)
  doc.setDrawColor(GREEN[0], GREEN[1], GREEN[2])
  doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 3, 3, 'FD')

  // Ícono dibujado (barras) en vez de un emoji — las fuentes estándar de
  // jsPDF (Helvetica/Times/Courier) no tienen glyphs para emoji Unicode: al
  // pedirle que dibuje "📊" el resultado es texto ilegible tipo "Ø=ÜÊ", y
  // además desalinea el espaciado de TODO el texto que sigue en esa misma
  // línea (visible en el PDF exportado como "T u   s a l d o   n e t o...").
  const iconX = margin + 5
  const iconY = y + 7
  doc.setFillColor(GREEN[0], GREEN[1], GREEN[2])
  doc.rect(iconX, iconY - 3, 1.4, 3, 'F')
  doc.rect(iconX + 2, iconY - 5, 1.4, 5, 'F')
  doc.rect(iconX + 4, iconY - 2, 1.4, 2, 'F')

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(DARK_GREEN[0], DARK_GREEN[1], DARK_GREEN[2])
  doc.text(tr("Resumen del mes"), iconX + 8, y + 7)

  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(80, 100, 80)

  const balanceChange = s.totalIngreso - s.totalEgreso
  const balanceMsg = balanceChange >= 0
    ? tr("Tu saldo neto aumentó {0}. ¡Vas por buen camino!", [fmtMoney(balanceChange)])
    : tr("Tu saldo neto disminuyó {0}. Revisa tus gastos para el próximo mes.", [fmtMoney(Math.abs(balanceChange))])
  doc.text(balanceMsg, margin + 5, y + 13)

  // Mini stats en el banner
  const statsY = y + 17
  doc.setFontSize(7)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(GREEN[0], GREEN[1], GREEN[2])
  doc.text(tr("Ahorrado: {0}", [fmtMoney(s.totalSaved)]), margin + 5, statsY)

  doc.setTextColor(RED[0], RED[1], RED[2])
  doc.text(tr("Interés pagado: {0}", [fmtMoney(s.totalInteresPagado)]), margin + 55, statsY)

  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2])
  doc.text(tr("Capital abonado: {0}", [fmtMoney(s.totalCapitalAbonado)]), margin + 110, statsY)

  // ── Pie de página en todas las páginas ──
  const pageCount = (doc as any).internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setTextColor(160, 160, 180)
    doc.text(tr("Este reporte fue generado automáticamente por Kiri Finance."), pageWidth / 2, 286, { align: 'center' })
    doc.text(tr("Cuida tu dinero, cultiva tu tranquilidad."), pageWidth / 2, 290, { align: 'center' })
    doc.text(tr("Página {0} de {1}", [i, pageCount]), pageWidth - margin, 290, { align: 'right' })
  }

  doc.save(`${filename}.pdf`)
}
