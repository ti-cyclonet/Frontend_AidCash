
/**
 * Clasificación automática de gasto hormiga — espejo de
 * Backend_AidCash/src/lib/hormiga.ts (si se cambia una, cambiar la otra). Acá
 * solo se usa para pre-marcar el interruptor "Gasto hormiga" al registrar; la
 * fuente de verdad es el campo `esHormiga` que guarda el backend.
 */

export const HORMIGA_MONTO_MAX = 50_000

const HORMIGA_KEYWORDS: string[] = [
  "café", 'cafe', 'starbucks', 'tinto', 'capuchino', 'latte', 'espresso', 'juan valdez',
  'almuerzo', 'desayuno', 'hamburguesa', 'pizza', 'empanada', 'arepa', 'sandwich', 'perro', 'perrito',
  "buñuelo", 'domicilio', 'rappi', 'ifood', 'uber eats', 'didi food', 'snack', 'helado', 'postre', 'comida rapida',
  'uber', 'indriver', 'in driver', 'didi', 'cabify', 'picap', 'taxi', 'bus', 'transmilenio', 'metro', 'pasaje',
  'parqueadero', 'peaje',
  'dulce', 'chocolate', 'galleta', 'chicle', 'golosina', 'antojo', 'vending', 'papas', 'gaseosa', 'jugo',
  'cerveza', 'trago', 'cover', 'boleta', 'cine',
  'propina', 'fotocopia', 'impresion', 'recarga',
]

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

const KEYWORD_REGEXES = HORMIGA_KEYWORDS
  .map(normalizar)
  .map(k => new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))

export function esGastoHormiga(nombre: string, monto: number): boolean {
  if (monto > 0 && monto <= HORMIGA_MONTO_MAX) return true
  const n = normalizar(nombre)
  return KEYWORD_REGEXES.some(r => r.test(n))
}

/** Nombre sin etiqueta de categoría ("[Cat] X" o "X [Cat]") ni 🐜 legacy — para mostrar y agrupar. */
export function nombreBaseGasto(nombre: string): string {
  return nombre
    .replace(/^🐜\s*/u, '')
    .replace(/^\[[^\]]*\]\s*/, '')
    .replace(/\s*\[[^\]]*\]$/, '')
    .replace(/\s*\(gasto fijo\)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Lo que carga la hormiga de un gasto (el mismo objeto en el árbol 3D y en Gestión > Gastos). */
export type ObjetoHormiga = "domicilio" | "cafe" | "pizza" | "hamburguesa" | "carro" | "gaseosa" | "helado" | "boleta"

/** `siNada`: qué devolver si no se reconoce (el árbol 3D usa un domicilio; la UI, "otro"). */
export function objetoParaGasto<T extends string = "domicilio">(nombre: string, siNada: T = "domicilio" as T): ObjetoHormiga | T {
  const n = normalizar(String(nombre || "")), has = (l: string[]) => l.some(k => new RegExp("(^|[^a-z])" + k).test(n))
  if (has(["domicilio", "rappi", "ifood", "uber eats", "didi food"])) return "domicilio"
  if (has(["cafe", "tinto", "starbucks", "capuchino", "latte", "espresso", "juan valdez"])) return "cafe"
  if (has(["pizza"])) return "pizza"
  if (has(["hamburguesa", "almuerzo", "desayuno", "perro", "sandwich", "arepa", "empanada", "comida", "bunuelo"])) return "hamburguesa"
  if (has(["uber", "indriver", "in driver", "didi", "cabify", "picap", "taxi", "bus", "transmilenio", "metro", "pasaje", "parqueadero", "peaje", "gasolina"])) return "carro"
  if (has(["gaseosa", "jugo", "cerveza", "trago", "agua", "bebida", "coca"])) return "gaseosa"
  if (has(["helado", "postre", "dulce", "chocolate", "galleta", "chicle", "golosina", "snack", "papas", "antojo"])) return "helado"
  if (has(["cine", "boleta", "cover", "netflix", "spotify", "juego"])) return "boleta"
  return siNada
}

