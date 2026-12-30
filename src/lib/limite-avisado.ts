/**
 * El último tope de plan que ya se explicó con <LimitePlanDialog>. Quien hizo la
 * petición suele mostrar además su propio aviso rojo con el mismo texto: ese
 * segundo aviso sobra y el toast lo descarta.
 */
let ultimo: { mensaje: string; en: number } | null = null

export function marcarLimiteAvisado(mensaje: string) { ultimo = { mensaje, en: Date.now() } }

export function limiteYaAvisado(...textos: unknown[]): boolean {
  return !!ultimo && Date.now() - ultimo.en < 3000 && textos.includes(ultimo.mensaje)
}
