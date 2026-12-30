/** Tasa efectiva anual (E.A., como sale en el extracto) → mensual equivalente */
export const eaAMensual = (ea: number) => (Math.pow(1 + ea / 100, 1 / 12) - 1) * 100

/** Más de 6% al mes pasa del 100% al año: casi siempre es la anual en el campo mensual. */
export const pareceAnual = (tasaMensual: number) => tasaMensual > 6
