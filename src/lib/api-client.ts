"use client"

/**
 * Cliente HTTP centralizado para comunicarse con el backend Kiri.
 * Reemplaza todas las llamadas directas a Supabase.
 *
 * Maneja:
 * - Bearer token en cada request
 * - Auto-refresh cuando el token expira
 * - Almacenamiento seguro de tokens en localStorage
 * - Tipado de respuestas
 */

import { obligacionesPendientesActuales } from "@/lib/obligaciones-actuales"
import type { MissionsResponse, RewardResult, SocialUser, FriendsGardenResponse, ConnectionSharedResponse, SharedDebt, ConnectionRole, DebtType, AvisoCupo, ObligacionCompartida } from './types'
import { LEGAL_VERSIONS } from "./legal/kiri-legal"
import { marcarLluviaDeAhorro, marcarGastoHormiga, marcarSolDeIngreso, marcarPagoRealizado } from './garden-events'
import { tr, idioma } from "@/lib/i18n"
import { marcarLimiteAvisado } from "@/lib/limite-avisado"

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api'

// ─── Storage Keys ─────────────────────────────────────────────────────────────

const STORAGE_KEYS = {
  accessToken: 'kiri_access_token',
  refreshToken: 'kiri_refresh_token',
  userId: 'kiri_user_id',
  // Tras un reset desde Authoriza: la app no se usa hasta cambiar la contraseña
  mustChangePassword: 'kiri_must_change_password',
} as const

// ─── Token Management ─────────────────────────────────────────────────────────

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(STORAGE_KEYS.accessToken)
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(STORAGE_KEYS.refreshToken)
}

export function getUserId(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(STORAGE_KEYS.userId)
}

export function setTokens(access: string, refresh: string, userId: string) {
  localStorage.setItem(STORAGE_KEYS.accessToken, access)
  localStorage.setItem(STORAGE_KEYS.refreshToken, refresh)
  localStorage.setItem(STORAGE_KEYS.userId, userId)
}

export function clearTokens() {
  localStorage.removeItem(STORAGE_KEYS.accessToken)
  localStorage.removeItem(STORAGE_KEYS.refreshToken)
  localStorage.removeItem(STORAGE_KEYS.userId)
  localStorage.removeItem(STORAGE_KEYS.mustChangePassword)
}

export function mustChangePassword(): boolean {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(STORAGE_KEYS.mustChangePassword) === '1'
}

export function clearMustChangePassword() {
  localStorage.removeItem(STORAGE_KEYS.mustChangePassword)
}

export function isAuthenticated(): boolean {
  return !!getAccessToken()
}

// ─── Refresh Logic ────────────────────────────────────────────────────────────

let refreshPromise: Promise<boolean> | null = null

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false

  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })

    if (!res.ok) {
      clearTokens()
      return false
    }

    const data = await res.json()
    const userId = getUserId()
    if (data.accessToken && data.refreshToken && userId) {
      setTokens(data.accessToken, data.refreshToken, userId)
      return true
    }

    clearTokens()
    return false
  } catch {
    clearTokens()
    return false
  }
}

// ─── Core Fetch Wrapper ───────────────────────────────────────────────────────

interface ApiOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  skipAuth?: boolean
}

export interface ApiResponse<T = unknown> {
  data: T | null
  error: string | null
  status: number
}

/** Detalle del evento 'kiri:limite' (el backend dijo que el plan no alcanza). */
export interface LimitePlanEvento {
  codigo: 'LIMITE' | 'FUNCION' | 'CUOTA_IA'
  mensaje: string
  plan?: string
  mejora?: { plan: string; maxValue?: number } | null
}

/**
 * GETs idénticos simultáneos comparten una sola petición. Al abrir el
 * Dashboard varios componentes pedían lo mismo a la vez (24 llamadas, 15
 * distintas: /auth/me ×2, /budget-categories/resumen ×3…) y, con mucho
 * tráfico, eso era casi 40 % de carga extra para el servidor. Cada quien que
 * se suma recibe su propia copia de los datos (por si alguno los modifica).
 */
const enVuelo = new Map<string, Promise<ApiResponse<unknown>>>()

export async function api<T = unknown>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<ApiResponse<T>> {
  const metodo = (options.method ?? 'GET').toUpperCase()
  if (metodo !== 'GET' || options.body !== undefined) return apiDirecto<T>(endpoint, options)
  const clave = `${endpoint}|${options.skipAuth ? '' : getAccessToken() ?? ''}|${idioma()}`
  const existente = enVuelo.get(clave)
  if (existente) {
    const r = await existente
    return { ...r, data: r.data == null ? r.data : structuredClone(r.data) } as ApiResponse<T>
  }
  const p = apiDirecto<T>(endpoint, options).finally(() => enVuelo.delete(clave))
  enVuelo.set(clave, p as Promise<ApiResponse<unknown>>)
  return p
}

async function apiDirecto<T = unknown>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<ApiResponse<T>> {
  const { body, skipAuth = false, headers: customHeaders, ...rest } = options

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // Errores y mensajes del backend (y Kiri Coach) en el idioma de la app
    'x-kiri-idioma': idioma(),
    ...((customHeaders as Record<string, string>) || {}),
  }

  if (!skipAuth) {
    const token = getAccessToken()
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }
  }

  const config: RequestInit = {
    ...rest,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }

  try {
    let res = await fetch(`${API_URL}${endpoint}`, config)

    // Si el token expiró, intentar refresh y reintentar
    if (res.status === 401 && !skipAuth) {
      const errorData = await res.json().catch(() => ({}))

      if (errorData.code === 'TOKEN_EXPIRED') {
        // Evita múltiples refreshes simultáneos
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => {
            refreshPromise = null
          })
        }

        const refreshed = await refreshPromise
        if (refreshed) {
          // Reintentar con el nuevo token
          headers['Authorization'] = `Bearer ${getAccessToken()}`
          config.headers = headers
          res = await fetch(`${API_URL}${endpoint}`, config)
        } else {
          return { data: null, error: tr("Sesión expirada"), status: 401 }
        }
      } else if (errorData.code === 'SESSION_REVOKED') {
        // La sesión se cerró desde el servidor (contraseña restablecida o
        // cuenta bloqueada en Authoriza): limpiar y volver a iniciar sesión.
        clearTokens()
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
        return { data: null, error: errorData.error || tr("Tu sesión ya no es válida"), status: 401 }
      } else {
        // Sin ningún token guardado la sesión ya no existe (cerró sesión en
        // otra pestaña, se borraron los datos del sitio…): antes cada acción
        // mostraba "Token de autorización requerido" y la pantalla quedaba
        // con datos viejos que ya no se podían tocar. Se manda a iniciar sesión.
        if (!getAccessToken() && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
        return { data: null, error: errorData.error || tr("No autorizado"), status: 401 }
      }
    }

    const data = await res.json().catch(() => null)

    if (!res.ok) {
      // Límite del plan (403 LIMITE/FUNCION) o cuota de IA agotada (429): se
      // avisa a <LimitePlanDialog> para ofrecer "Ver planes" en cualquier pantalla.
      const codigo = data?.codigo as string | undefined
      if (codigo === 'LIMITE' || codigo === 'FUNCION' || codigo === 'CUOTA_IA') {
        const mensaje = (codigo === 'CUOTA_IA' ? data?.error : data?.message) || tr("Tu plan no incluye esto.")
        if (typeof window !== 'undefined') {
          marcarLimiteAvisado(mensaje)
          window.dispatchEvent(new CustomEvent<LimitePlanEvento>('kiri:limite', {
            detail: { codigo, mensaje, plan: data?.plan, mejora: data?.mejora ?? null },
          }))
        }
        return { data: null, error: mensaje, status: res.status }
      }
      return {
        data: null,
        error: data?.error || tr("Error {0}", [res.status]),
        status: res.status,
      }
    }

    return { data: data as T, error: null, status: res.status }
  } catch (err) {
    return {
      data: null,
      error: tr("Error de conexión con el servidor"),
      status: 0,
    }
  }
}

// ─── Auth API ─────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string
  nombre: string
  correo: string
  onboardingDone: boolean
}

export interface LoginResponse {
  user: AuthUser
  accessToken: string
  refreshToken: string
  mustChangePassword?: boolean
}

export const authApi = {
  async register(nombre: string, correo: string, password: string, documentType?: string, documentNumber?: string, firstName?: string, secondName?: string, firstSurname?: string, secondSurname?: string, aceptaDocumentos = false) {
    // Llegó con un enlace de invitación (/invitacion/[code]): se conecta en
    // Social con quien lo invitó apenas se crea la cuenta.
    let invitacion: string | undefined
    try { invitacion = localStorage.getItem(INVITACION_KEY) ?? undefined } catch { /* sin storage */ }
    const res = await api<LoginResponse>('/auth/register', {
      method: 'POST',
      body: {
        nombre, correo, password, documentType, documentNumber, firstName, secondName, firstSurname, secondSurname, invitacion,
        // Términos y autorización de datos (versión vigente): el backend los exige
        ...(aceptaDocumentos ? { acceptTerms: true, acceptHabeasData: true, termsVersion: LEGAL_VERSIONS.terms, habeasDataVersion: LEGAL_VERSIONS.habeasData } : {}),
      },
      skipAuth: true,
    })
    if (!res.error) { try { localStorage.removeItem(INVITACION_KEY) } catch { /* sin storage */ } }
    if (res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken, res.data.user.id)
    }
    return res
  },

  async login(correo: string, password: string) {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { correo, password },
      skipAuth: true,
    })
    if (res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken, res.data.user.id)
      if (res.data.mustChangePassword) localStorage.setItem(STORAGE_KEYS.mustChangePassword, '1')
      else localStorage.removeItem(STORAGE_KEYS.mustChangePassword)
    }
    return res
  },

  async logout() {
    const refreshToken = getRefreshToken()
    await api('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
    })
    clearTokens()
  },

  async me() {
    return api<{ user: Record<string, unknown> }>('/auth/me')
  },
}

// ─── User Profile API ─────────────────────────────────────────────────────────

export const userApi = {
  async getProfile() {
    return api<{ user: Record<string, unknown> }>('/auth/me')
  },
  /** Elimina la cuenta de Kiri y todos sus datos (no se puede deshacer). */
  async eliminarCuenta() {
    return api<{ ok: boolean }>('/users/cuenta', { method: 'DELETE', body: { confirmacion: 'ELIMINAR' } })
  },

  async updateProfile(data: Record<string, unknown>) {
    return api<{ user: Record<string, unknown> }>('/users/profile', {
      method: 'PATCH',
      body: data,
    })
  },

  async updateBalance(monto: number, tipo: 'ingreso' | 'reset') {
    return api<{ cashBalance: number }>('/users/balance', {
      method: 'PATCH',
      body: { monto, tipo },
    })
  },

  async getDashboardSummary() {
    return api<{
      user: Record<string, unknown>
      debts: Record<string, unknown>[]
      fixedExpenses: Record<string, unknown>[]
      savingsHistory: Record<string, unknown>[]
      extraIncomes: Record<string, unknown>[]
      impulseExpenses: Record<string, unknown>[]
    }>('/users/dashboard-summary')
  },

  // ─── Wallet API ─────────────────────────────────────────────────────────────

  async getWallet() {
    return api<{ wallet: WalletState }>('/users/wallet')
  },

  /** descripcion: qué fue (ej. "Freelance") — se muestra en Balance en vez de "Ingreso extra" */
  /**
   * `obligaciones` = pendientes del periodo que ve el usuario (por defecto, las
   * últimas que calculó la app); definen cuánto de este ingreso se sugiere
   * ahorrar. `sinAhorro` para plata que vuelve (ej. un préstamo cancelado).
   */
  async walletIncome(monto: number, tipo: 'salario' | 'extra', descripcion?: string, opciones: { obligaciones?: number; sinAhorro?: boolean; fecha?: string } = {}) {
    const obligaciones = opciones.sinAhorro ? 1e12 : (opciones.obligaciones ?? obligacionesPendientesActuales() ?? 0)
    const res = await api<{ record: Record<string, unknown>; wallet: WalletState }>('/users/wallet/income', {
      method: 'POST',
      body: {
        monto, tipo, ...(descripcion?.trim() ? { descripcion: descripcion.trim().slice(0, 120) } : {}),
        obligacionesPendientes: Math.max(0, Math.min(Math.round(obligaciones), 1e12)),
        ...(opciones.fecha ? { fecha: opciones.fecha } : {}),
      },
    })
    // El árbol celebra con sol y monedas (ver lib/garden-events.ts)
    if (res.data) marcarSolDeIngreso(monto)
    return res
  },

  /**
   * Avance de tarjeta de crédito: `monto` entra a la billetera y en la tarjeta
   * queda monto + comisión, dividido en `cuotas` desde el próximo extracto.
   * En Balance sale como "Avance TC" y no cuenta como ingreso real.
   */
  async walletAvanceTarjeta(body: { tarjetaId: string; monto: number; cuotas: number; comision: number; descripcion?: string; fecha?: string }) {
    return api<{ record: Record<string, unknown>; wallet: WalletState; avisoCupo: AvisoCupo | null }>('/users/wallet/avance-tarjeta', {
      method: 'POST',
      body: { ...body, descripcion: body.descripcion?.trim() ? body.descripcion.trim().slice(0, 120) : undefined },
    })
  },

  /** Lo que tiene hoy en total (test inicial): punto de partida del Sueldo Real, no un ingreso. */
  async walletSaldoInicial(monto: number) {
    return api<{ wallet: WalletState }>('/users/wallet/saldo-inicial', { method: 'POST', body: { monto } })
  },

  /** Elimina un ingreso como si nunca hubiera existido (la billetera pierde lo que sumó). */
  async deleteIncome(id: string) {
    return api<{ message: string; monto: number; tipo: string; wallet: WalletState }>(`/users/wallet/income/${id}`, { method: 'DELETE' })
  },

  async walletDeduct(monto: number, bolsillo: 'obligaciones' | 'libre' | 'ahorro') {
    return api<{ wallet: WalletState }>('/users/wallet/deduct', {
      method: 'POST',
      body: { monto, bolsillo },
    })
  },

  async walletWithdraw(monto: number, bolsillo: 'obligaciones' | 'libre' | 'ahorro' | 'endeudamiento') {
    return api<{ withdrawn: number; wallet: WalletState }>('/users/wallet/withdraw', {
      method: 'POST',
      body: { monto, bolsillo },
    })
  },

  async walletReset() {
    return api<{ wallet: WalletState }>('/users/wallet/reset', {
      method: 'POST',
    })
  },

  // ─── Búsqueda de usuarios (Social) — coincidencia exacta únicamente ────────

  async searchUser(method: 'username' | 'correo', value: string) {
    return api<{ user: SocialUser | null }>(`/users/search?method=${method}&value=${encodeURIComponent(value)}`)
  },
}

/**
 * Sube la foto de perfil (data URL ya redimensionada) a Authoriza A TRAVÉS del
 * backend de Kiri: el avatar vive en Authoriza y se refleja en todas las apps,
 * pero el token de Kiri no es válido contra Authoriza, así que el navegador no
 * puede subirla directo allá (antes fallaba siempre con 401).
 */
export async function uploadAvatarToAuthoriza(dataUrl: string): Promise<{ url: string | null; error: string | null }> {
  const { data, error } = await api<{ url: string }>('/users/avatar', { method: 'POST', body: { dataUrl } })
  if (error || !data?.url) return { url: null, error: error || tr("No se pudo subir la foto") }
  return { url: data.url, error: null }
}

export interface WalletState {
  cashBalance: number
  ahorro: number
  obligaciones: number
  libre: number
  endeudamiento: number
  /** Ahorrado en el periodo de cobro actual (GET /users/wallet y al registrar un ingreso) */
  ahorradoPeriodo?: number
  /** Suma del ahorro sugerido de cada ingreso del periodo: cada ingreso nuevo pide su parte */
  metaAhorroIngresos?: number
}

export type UndoAlcance = 'ultimo' | 'todo'

// ─── Debts API ────────────────────────────────────────────────────────────────

export const debtsApi = {
  async list(estado = 'activa') {
    return api<{ debts: Record<string, unknown>[] }>(`/debts?estado=${estado}`)
  },

  async create(data: { nombre: string; montoTotal: number; saldoRestante?: number; cuotaPeriodo: number; cupoTotal?: number | null; acreedor?: string; frecuenciaPago?: string; diasPago?: string; tasaInteres?: number; prioridad?: string; bankEntityId?: string | null; tipoDeuda?: DebtType; yaPagoEstePeriodo?: boolean; nuevaProximoPeriodo?: boolean; budgetCategoryId?: string | null; esCompartida?: boolean; connectionId?: string; montoParticipanteA?: number; montoParticipanteB?: number }) {
    return api<{ debt: Record<string, unknown> }>('/debts', {
      method: 'POST',
      body: data,
    })
  },

  async listShared() {
    return api<{ debts: SharedDebt[] }>('/debts/shared')
  },

  /** "Me prestaron más" / "Bajó la deuda": sube o baja total y saldo por el mismo valor (no es un pago). */
  async ajustarMonto(id: string, tipo: 'aumentar' | 'disminuir', monto: number) {
    return api<{ debt: Record<string, unknown> }>(`/debts/${id}/ajustar-monto`, { method: 'POST', body: { tipo, monto } })
  },

  async update(id: string, data: Record<string, unknown>) {
    return api<{ debt: Record<string, unknown> }>(`/debts/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  /** periodo: 'actual' (default) | 'siguiente' (adelantar) | periodo de una cuota atrasada, ej. "2026-08". */
  /**
   * opciones.saldoReal: saldo que quedó según el banco (el interés real sale de ahí).
   * opciones.cuotaCompleta: con este valor quedó pagada la cuota del periodo.
   */
  async pay(id: string, monto?: number, periodo?: string, opciones: { saldoReal?: number; cuotaCompleta?: boolean; fecha?: string } = {}) {
    const res = await api<{ debt: Record<string, unknown>; pagoId?: string; pagado: number; saldoNuevo: number; liquidada: boolean; enCeros?: boolean; periodo: string; esPeriodoActual: boolean; amortizacion: { montoPagado: number; pagoInteres: number; abonoCapital: number }; tasaObservadaMensual: number | null; cuotaAjustada: boolean }>(`/debts/${id}/pay`, {
      method: 'POST',
      body: { ...(monto ? { monto } : {}), ...(periodo ? { periodo } : {}), ...opciones },
    })
    // Monedas del árbol: el servidor ya las abonó; el Jardín se entera (ver lib/garden-events.ts)
    if (res.data) marcarPagoRealizado(id, res.data.liquidada)
    return res
  },

  /** "Esa cuota atrasada ya la había pagado por fuera de Kiri" — no toca la billetera. */
  async marcarPagado(id: string, periodo: string) {
    return api<{ debt: Record<string, unknown> }>(`/debts/${id}/marcar-pagado`, {
      method: 'POST',
      body: { periodo },
    })
  },

  async delete(id: string) {
    return api(`/debts/${id}`, { method: 'DELETE' })
  },

  /** alcance 'ultimo' = solo el pago más reciente del periodo (ej. un abono); 'todo' = todos los del periodo. */
  async undoPay(id: string, alcance: UndoAlcance = 'todo', periodo: 'actual' | 'siguiente' = 'actual') {
    return api<{ debt: Record<string, unknown>; montoDevuelto: number; pagosDeshechos: number; revertidoDeTarjeta: { tarjetaId: string; monto: number }[] | null; wallet: WalletState }>(`/debts/${id}/undo-pay`, {
      method: 'POST',
      body: { alcance, periodo },
    })
  },

  async payWithCard(data: { tarjetaId: string; monto: number; cuotas: number; sourceType: 'debt' | 'fixed'; sourceId: string }) {
    const res = await api<{ success: boolean; tarjeta: { id: string; nombre: string; saldoRestante: number; cuotaPeriodo: number } | null; avisoCupo: AvisoCupo | null; cuotasAgregadas: number; incrementoCuota: number; montoTotalAgregado: number }>('/debts/pay-with-card', {
      method: 'POST',
      body: data,
    })
    if (res.data) marcarPagoRealizado(data.sourceId)
    return res
  },

  /**
   * "Actualizar saldo": lo que dice el banco que se debe. Si es más que en Kiri,
   * la diferencia son intereses y cargos (motivo 'interes') o compras que no se
   * registraron ('compras', solo tarjetas); si es menos, es una corrección.
   */
  async ajustarSaldo(id: string, saldoBanco: number, motivo: 'interes' | 'compras' = 'interes') {
    return api<{ debt: Record<string, unknown>; ajuste: { tipo: 'interes' | 'compras' | 'correccion'; monto: number; tasaObservadaMensual: number | null } | null; avisoCupo?: AvisoCupo | null }>(`/debts/${id}/ajustar-saldo`, {
      method: 'POST',
      body: { saldoBanco, motivo },
    })
  },
}

// ─── Fixed Expenses API ───────────────────────────────────────────────────────

export const fixedExpensesApi = {
  async list() {
    return api<{ fixedExpenses: Record<string, unknown>[] }>('/fixed-expenses')
  },

  async create(data: { nombre: string; monto: number; fechaCorte: string; categoria?: string; frecuencia?: string; metodoPago?: string; renovacionAuto?: boolean; pagoAutomatico?: boolean; yaPagoEstePeriodo?: boolean; nuevaProximoPeriodo?: boolean; tarjetaVinculadaId?: string | null; budgetCategoryId?: string | null }) {
    return api<{ fixedExpense: Record<string, unknown> }>('/fixed-expenses', {
      method: 'POST',
      body: data,
    })
  },

  async update(id: string, data: Record<string, unknown>) {
    return api<{ fixedExpense: Record<string, unknown> }>(`/fixed-expenses/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  /** periodo: 'actual' | 'siguiente' (adelantar) | periodo de una cuota atrasada, ej. "2026-08". */
  async pay(id: string, monto?: number, periodo?: string, cuotaCompleta?: boolean) {
    const res = await api<{ fixedExpense: Record<string, unknown>; pagoConTarjeta: boolean; tarjetaNombre?: string; nuevoSaldoTarjeta?: number }>(`/fixed-expenses/${id}/pay`, {
      method: 'PATCH',
      body: { ...(monto ? { monto } : {}), ...(periodo ? { periodo } : {}), ...(cuotaCompleta ? { cuotaCompleta } : {}) },
    })
    if (res.data) marcarPagoRealizado(id)
    return res
  },

  async delete(id: string) {
    return api(`/fixed-expenses/${id}`, { method: 'DELETE' })
  },

  /** "Esa cuota atrasada ya la había pagado por fuera de Kiri" — no toca la billetera. */
  async marcarPagado(id: string, periodo: string) {
    return api<{ ok: boolean }>(`/fixed-expenses/${id}/marcar-pagado`, { method: 'POST', body: { periodo } })
  },

  async undoPay(id: string, alcance: UndoAlcance = 'todo', periodo: 'actual' | 'siguiente' = 'actual') {
    return api<{ fixedExpense: Record<string, unknown>; montoDevuelto: number; pagosDeshechos: number; revertidoDeTarjeta: { tarjetaId: string; monto: number }[] | null; wallet: WalletState }>(`/fixed-expenses/${id}/undo-pay`, {
      method: 'POST',
      body: { alcance, periodo },
    })
  },
}

// ─── Savings API ──────────────────────────────────────────────────────────────

export const savingsApi = {
  async list(limit = 12) {
    return api<{ history: Record<string, unknown>[]; totalAhorrado: number }>(`/savings?limit=${limit}`)
  },

  async create(monto: number, tipo: 'ahorro' | 'sin_ahorro', periodo?: string) {
    return api<{ entry: Record<string, unknown> }>('/savings', {
      method: 'POST',
      body: { monto, tipo, periodo },
    })
  },
}

// ─── Extra Incomes API ────────────────────────────────────────────────────────

export const extraIncomesApi = {
  async list() {
    return api<{ extraIncomes: Record<string, unknown>[] }>('/extra-incomes')
  },

  async create(data: { nombre: string; monto: number; temporalidad: string; mesesRestantes?: number | null; fechaRecepcion?: string }) {
    return api<{ extraIncome: Record<string, unknown> }>('/extra-incomes', {
      method: 'POST',
      body: data,
    })
  },

  async update(id: string, data: Record<string, unknown>) {
    return api<{ extraIncome: Record<string, unknown> }>(`/extra-incomes/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  async delete(id: string) {
    return api(`/extra-incomes/${id}`, { method: 'DELETE' })
  },
}

// ─── Impulse Expenses API ─────────────────────────────────────────────────────

export const impulseApi = {
  // Todos los gastos del periodo actual: antes el tope era 50, y un usuario
  // con más registros en la quincena veía totales (hormiga, por categoría)
  // calculados solo sobre los 50 más recientes.
  async list(limit = 1000) {
    return api<{ expenses: Record<string, unknown>[]; totalThisPeriod: number; currentPeriodo: string }>(`/impulse-expenses?limit=${limit}`)
  },

  /**
   * `esHormiga` omitido = el backend lo clasifica solo. `budgetCategoryId`
   * omitido = Kiri sugiere la categoría (historial o palabras clave); null =
   * sin categoría. `descontarBilletera` = el backend descuenta el bolsillo
   * libre en la misma transacción (si no, lo hace quien llama). `fecha` = cuándo
   * se hizo, si se registra después (sale así en el historial).
   */
  async create(data: { nombre: string; monto: number; categoria: string; tarjetaId?: string; cuotas?: number; esHormiga?: boolean; budgetCategoryId?: string | null; sharedCategoryId?: string | null; descontarBilletera?: boolean; fecha?: string }) {
    const res = await api<{ expense: Record<string, unknown>; categoriaAutomatica?: 'historial' | 'palabra_clave' | null; alertaCategoria?: AlertaCategoria | null; hogar?: HogarAlerta | null; avisoCupo?: AvisoCupo | null; billeteraDescontada?: boolean; esPeriodoActual?: boolean }>('/impulse-expenses', {
      method: 'POST',
      body: data,
    })
    // El árbol reacciona con tormenta (ver lib/garden-events.ts)
    if (res.data?.expense?.esHormiga) marcarGastoHormiga(String(res.data.expense.nombre ?? data.nombre), Number(res.data.expense.monto ?? data.monto) || 0)
    return res
  },

  async update(id: string, data: { esHormiga?: boolean; categoria?: string; budgetCategoryId?: string | null }) {
    return api<{ expense: Record<string, unknown> }>(`/impulse-expenses/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  /** Revierte el gasto por completo (billetera o tarjeta) — `reversion` dice qué se devolvió. */
  async delete(id: string) {
    return api<{ message: string; reversion: { tipo: 'billetera' | 'tarjeta'; monto: number; tarjetaNombre?: string | null } }>(`/impulse-expenses/${id}`, { method: 'DELETE' })
  },

  async topConsumos(params?: { categoria?: string; limit?: number; periodo?: string; alcance?: 'periodo' | 'mes'; soloHormiga?: boolean }) {
    const searchParams = new URLSearchParams()
    if (params?.alcance) searchParams.set('alcance', params.alcance)
    if (params?.soloHormiga) searchParams.set('soloHormiga', 'true')
    if (params?.categoria) searchParams.set('categoria', params.categoria)
    if (params?.limit) searchParams.set('limit', String(params.limit))
    if (params?.periodo) searchParams.set('periodo', params.periodo)
    const qs = searchParams.toString()
    return api<TopConsumosResponse>(`/impulse-expenses/top-consumos${qs ? `?${qs}` : ''}`)
  },
}

export interface AlertaCategoria {
  nivel: 'alerta' | 'excedido'
  categoria: string
  categoryId: string
  gastado: number
  limite: number
  porcentaje: number
  /** El límite es del mes o de la quincena */
  frecuenciaLimite?: FrecuenciaLimite
}

/** GET /budget-categories/resumen — gasto por categoría calculado en el servidor (fuente única). */
export interface ResumenCategoria {
  id: string
  nombre: string
  icono: string
  color: string
  /** mensual: el límite es para todo el mes de pago | quincenal: es por quincena */
  frecuenciaLimite: FrecuenciaLimite
  /** Rango donde se suma el gasto de esta categoría (su mes o su quincena) */
  periodo: { inicio: string; fin: string }
  /** Límite tal como lo puso el usuario */
  limiteConfigurado: number
  /** Límite comparable con el rango (igual al configurado, salvo en la vista de mes calendario) */
  limite: number
  gastado: number
  disponible: number
  porcentaje: number
  /** Gasto proyectado al cierre del periodo al ritmo actual. */
  proyeccion: number
  estado: 'sin_limite' | 'ok' | 'alerta' | 'excedido'
  gastadoAnterior: number
  variacionPct: number | null
  cantidad: number
  items: { nombre: string; monto: number; cantidad: number; tipo: 'variable' | 'fijo' | 'deuda' }[]
  movimientos: { monto: number; fecha: string }[]
}

export interface ResumenCategorias {
  alcance: 'periodo' | 'mes'
  frecuencia: string
  rango: { inicio: string; fin: string; diasTotales: number; diasTranscurridos: number }
  categorias: ResumenCategoria[]
  sinCategoria: { gastado: number; cantidad: number; gastos: { id: string; nombre: string; monto: number; fecha: string; esHormiga: boolean }[] }
  totales: { limite: number; gastado: number; gastadoConSinCategoria: number; gastadoAnterior: number }
}

export interface TopConsumoItem {
  nombre: string
  totalGastado: number
  cantidad: number
  porcentaje: number
}

export interface TopConsumosResponse {
  items: TopConsumoItem[]
  totalGastado: number
  periodo: string
  alcance: 'periodo' | 'mes'
}

// ─── "Me deben" — préstamos a personas que no usan Kiri ────────────────────────

export interface ExternalLoanPayment {
  id: string
  monto: number
  entraABilletera: boolean
  nota: string | null
  createdAt: string
}

export interface ExternalLoan {
  id: string
  persona: string
  telefono: string | null
  montoPrestado: number
  saldoPendiente: number
  montoRecuperado: number
  montoDesdeBilletera: number
  fechaPrestamo: string
  fechaCompromiso: string | null
  /** Días hasta la fecha prometida (negativo = vencido); null sin fecha. */
  diasParaCompromiso: number | null
  vencido: boolean
  nota: string | null
  estado: 'activo' | 'pagado' | 'perdonado'
  cerradoEn: string | null
  createdAt: string
  payments: ExternalLoanPayment[]
}

export interface ExternalLoansResumen {
  porCobrar: number
  personas: number
  vencidos: number
  recuperadoTotal: number
  perdonadoTotal: number
}

export const externalLoansApi = {
  async list() {
    return api<{ loans: ExternalLoan[]; resumen: ExternalLoansResumen; disponible: { gastoLibre: number; total: number } }>('/external-loans')
  },
  async create(data: { persona: string; telefono?: string | null; monto: number; fechaPrestamo?: string; fechaCompromiso?: string | null; nota?: string | null; salioDeBilletera: boolean }) {
    return api<{ loan: ExternalLoan; disponible?: number }>('/external-loans', { method: 'POST', body: data })
  },
  async update(id: string, data: { persona?: string; telefono?: string | null; fechaCompromiso?: string | null; nota?: string | null }) {
    return api<{ loan: ExternalLoan }>(`/external-loans/${id}`, { method: 'PATCH', body: data })
  },
  async abono(id: string, data: { monto: number; entraABilletera: boolean; nota?: string | null }) {
    return api<{ loan: ExternalLoan; saldado: boolean }>(`/external-loans/${id}/abono`, { method: 'POST', body: data })
  },
  async deshacerAbono(id: string, paymentId: string) {
    return api<{ loan: ExternalLoan }>(`/external-loans/${id}/abono/${paymentId}`, { method: 'DELETE' })
  },
  async ampliar(id: string, data: { monto: number; salioDeBilletera: boolean; nota?: string | null }) {
    return api<{ loan: ExternalLoan }>(`/external-loans/${id}/ampliar`, { method: 'POST', body: data })
  },
  async perdonar(id: string) {
    return api<{ loan: ExternalLoan }>(`/external-loans/${id}/perdonar`, { method: 'POST' })
  },
  async reabrir(id: string) {
    return api<{ loan: ExternalLoan }>(`/external-loans/${id}/reabrir`, { method: 'POST' })
  },
  async delete(id: string) {
    return api<{ message: string; ajusteBilletera: number }>(`/external-loans/${id}`, { method: 'DELETE' })
  },
}

// ─── Emergency Fund API ───────────────────────────────────────────────────────

export const emergencyFundApi = {
  async get() {
    return api<{ fondoActual: number; history: Record<string, unknown>[] }>('/emergency-fund')
  },

  async transaction(monto: number, tipo: 'aporte' | 'retiro', nota?: string) {
    return api<{ fondoActual: number; message: string }>('/emergency-fund/transaction', {
      method: 'POST',
      body: { monto, tipo, nota },
    })
  },
}

// ─── Gamification API ─────────────────────────────────────────────────────────

/** Lo que hay hoy en el árbol: frutos por cosechar, sacudida y riego del día. */
export interface EstadoJardin {
  fecha: string
  frutos: { indice: number; dorado: boolean; cosechado: boolean }[]
  frutosMaximo: number
  /** Los frutos salen desde el nivel `nivelFrutos` (4); antes no hay frutos */
  frutosDesbloqueados: boolean
  nivelFrutos: number
  /** Cuántos frutos más puede dar hoy registrando movimientos */
  frutosPorGanar: number
  xpFruto: number
  xpDorado: number
  sacudida: { etiqueta: string; xp: number } | null
  /** Toques en el día que sueltan el premio mayor (50) y si ya se ganó hoy */
  toquesPremio: number
  premioToques: { etiqueta: string; xp: number } | null
  regado: boolean
  xpRiego: number
  xpHoy: number
  xpJardin: number
  boost: boolean
}

/** Tienda del árbol 3D: saldo, catálogo con precios, inventario, lo equipado y cofres por abrir. */
export type TipoCosmetico = 'especie' | 'color' | 'hormiguero' | 'cerca' | 'regadera' | 'frutos' | 'habitante' | 'aspectoGnomo' | 'aspectoChanchito' | 'aspectoPajaros'
/** Espacios de un solo artículo; los habitantes van en una lista (pueden estar varios en la isla). */
export type RanuraCosmetico = Exclude<TipoCosmetico, 'habitante'>
export type EquipadoTienda = Record<RanuraCosmetico, string> & { habitantes: string[] }
export interface ArticuloTienda { clave: string; precio: number; incluido: boolean; tiene: boolean; /** Viene con ese plan (no se compra) */ exclusivo?: 'PLUS' | 'PRO' | null }
export interface EstadoTienda {
  monedas: number
  equipado: EquipadoTienda
  /** Artículo del día con descuento (el servidor cobra este precio) */
  oferta: { tipo: TipoCosmetico; clave: string; precio: number; precioNormal: number; fecha: string } | null
  /** Bono de bienvenida por pasarse a un plan pago (una sola vez por plan); regaloRecibido > 0 si se abonó en esta consulta */
  plan: { tier: string; bono: number; regaloRecibido: number; bonoPlan: Record<string, number>; regaloPlan?: Record<string, string> }
  catalogo: Record<TipoCosmetico, ArticuloTienda[]>
  /** `de`: nombre de quien lo regaló (cofres regalados por un amigo de Social) */
  cofres: { id: string; tipo: 'comun' | 'raro' | 'legendario'; origen: string; de: string | null }[]
  cofresInfo: { tipo: 'comun' | 'raro' | 'legendario'; monedasMin: number; monedasMax: number; probAspecto: number; probColor: number; precio: number; origen: string }[]
  /** `producto`: ID en App Store / Google Play (en la app nativa se compran con la tienda) */
  paquetes: { id: string; producto: string; monedas: number; precioCop: number; bono: number; disponible: boolean }[]
  /** La primera compra de monedas trae el doble */
  primeraCompraDoble: boolean
  abonos: { ahorro: { monedas: number; maxDia: number; hoy: number }; obligaciones: { monedas: number; ganadasEstePeriodo: boolean }; deuda: { monedas: number }
    semana: { monedas: number }; amigo: { monedas: number }
    /** Lo que dan las misiones al reclamarlas (diaria = [mínimo, máximo]) */
    misiones: { diaria: [number, number]; diaCompleto: number; semanal: number; primerosPasos: number } }
}
export interface PremioCofre { tipo: string; monedas: number; articulo: { tipo: TipoCosmetico; clave: string } | null }

/** Capullos de la racha (ver backend lib/capullos.ts) */
export interface EstadoCapullos { porSemana: number; semana: number; ganados: number; total: number; ultimoUso: string | null }

export interface MonedaGanada {
  id: string
  delta: number
  motivo: 'ahorro' | 'obligaciones' | 'deuda' | 'semana' | 'amigo' | 'plan' | string
  detalle: string | null
  createdAt: string
}

/** Racha global: ranking de rachas de toda la comunidad Kiri (backend lib/racha-global.ts) */
export interface PuestoRacha { puesto: number; nombre: string; iniciales: string; racha: number; mejor: number; esYo: boolean }
export interface RachaGlobal {
  top: PuestoRacha[]
  yo: { puesto: number | null; racha: number; mejor: number }
  comunidad: { conRacha: number; cuidaronHoy: number; rachaMasLarga: number }
}

export const gamificationApi = {
  /** Ranking de rachas de toda la comunidad Kiri */
  async rachaGlobal() {
    return api<RachaGlobal>('/gamification/racha-global')
  },

  /** Insignias (máximo 3, en orden) que se muestran en la tarjeta de Social */
  async insigniasTarjeta(ids: string[]) {
    return api<{ tarjeta: string[] }>('/gamification/badges/tarjeta', { method: 'POST', body: { ids } })
  },

  /** Monedas ganadas después de `desde` (ISO), para el aviso en pantalla */
  async monedasGanadas(desde: string) {
    return api<{ ahora: string; ganadas: MonedaGanada[] }>(`/gamification/monedas/ganadas?desde=${encodeURIComponent(desde)}`)
  },

  async getStatus() {
    return api<{ streak: { actual: number; mejor: number; ultimoCheck: string | null }; badges: Record<string, unknown>[]; xpFromMissions: number; xpFromWatering: number; xpFromJardin?: number; xpFromRacha?: number; capullos?: EstadoCapullos | null }>('/gamification/status')
  },

  /** Entrar a la app cuenta para la racha del día (y da la XP del día al árbol) */
  async checkin() {
    return api<{ streak: { actual: number; mejor: number; ultimoCheck: string | null } }>('/gamification/checkin', { method: 'POST' })
  },

  // ── Tienda del árbol 3D: monedas, cosméticos y cofres (todo lo decide el servidor) ──
  async tienda() {
    return api<EstadoTienda>('/gamification/jardin/tienda')
  },
  async comprar(tipo: string, clave: string) {
    return api<{ tienda: EstadoTienda; cofre?: { id: string; tipo: 'comun' | 'raro' | 'legendario' } }>('/gamification/jardin/tienda/comprar', { method: 'POST', body: { tipo, clave } })
  },
  /** Regalar un cofre a un amigo de Social (se cobra al que regala) */
  async regalarCofre(amigoId: string, tipo: 'comun' | 'raro' | 'legendario') {
    return api<{ tienda: EstadoTienda; regalo: { id: string; tipo: string; para: string } }>('/gamification/jardin/tienda/regalar', { method: 'POST', body: { amigoId, tipo } })
  },
  async equipar(tipo: string, clave: string) {
    return api<{ equipado: EstadoTienda['equipado'] }>('/gamification/jardin/tienda/equipar', { method: 'POST', body: { tipo, clave } })
  },
  /** Cofres que le regalaron y aún no abre (aviso con animación al entrar a la app) */
  async cofresRecibidos() {
    return api<{ cofres: { id: string; tipo: 'comun' | 'raro' | 'legendario'; origen: string; createdAt: string; de: string | null }[] }>('/gamification/jardin/cofres/regalados')
  },
  async abrirCofre(id: string) {
    return api<{ premio: PremioCofre; tienda: EstadoTienda }>(`/gamification/jardin/cofres/${id}/abrir`, { method: 'POST' })
  },

  // ── Minijuego del árbol (el servidor decide la XP; aquí solo se anima) ──
  async jardin() {
    return api<EstadoJardin>('/gamification/jardin')
  },
  async cosechar(indice: number) {
    return api<{ ok: true; xp: number; dorado: boolean; doble: boolean }>('/gamification/jardin/cosechar', { method: 'POST', body: { indice } })
  },
  async sacudir() {
    return api<{ ok: true; tipo: 'xp' | 'boost'; xp: number; etiqueta: string; icono: string }>('/gamification/jardin/sacudir', { method: 'POST' })
  },
  async regar() {
    return api<{ ok: true; xp: number }>('/gamification/jardin/regar', { method: 'POST' })
  },
  async premioToques() {
    return api<{ ok: true; tipo: 'xp' | 'boost'; xp: number; etiqueta: string; icono: string }>('/gamification/jardin/toques', { method: 'POST' })
  },

  async updateStreak(streakActual: number, streakMejor?: number) {
    return api<{ streak: Record<string, unknown> }>('/gamification/streak', {
      method: 'PATCH',
      body: { streakActual, streakMejor },
    })
  },

  async unlockBadge(badgeId: string) {
    return api<{ badge: Record<string, unknown> }>('/gamification/badges', {
      method: 'POST',
      body: { badgeId },
    })
  },

  async getBadges() {
    return api<{ badges: Record<string, unknown>[] }>('/gamification/badges')
  },
}

// ─── Missions API (Fase 3) ─────────────────────────────────────────────────────

// ─── Presupuesto del hogar (categorías compartidas en pareja) ────────────────

export interface HogarCategoria {
  id: string
  nombre: string
  icono: string
  color: string
  montoLimite: number
  gastado: number
  gastadoYo: number
  gastadoPareja: number
  porcentaje: number
  disponible: number
}

export interface HogarResumen {
  conectado: boolean
  /** El hogar es de KIRI PRO: basta con que uno de los dos lo tenga. */
  habilitado?: boolean
  connectionId?: string
  pareja?: { id: string; nombre: string }
  /** El tope de las categorías es por mes o por quincena (1–15 / 16–fin) */
  periodo?: 'mensual' | 'quincenal'
  /** Ej: "1 – 30 sep" o "16 – 30 sep" */
  etiquetaPeriodo?: string
  mes?: string
  categorias?: HogarCategoria[]
  total?: { limite: number; gastado: number }
  recientes?: { id: string; nombre: string; monto: number; fecha: string; quien: 'yo' | 'pareja'; categoria: string }[]
}

export interface HogarAlerta { categoria: string; icono: string; gastado: number; limite: number; porcentaje: number; alerta: 'alerta' | 'excedido' | null; periodo?: 'mensual' | 'quincenal' }

export const hogarApi = {
  async resumen() {
    return api<HogarResumen>('/hogar')
  },
  async crear(data: { nombre: string; icono?: string; color?: string; montoLimite: number }) {
    return api<{ categoria: Record<string, unknown> }>('/hogar/categorias', { method: 'POST', body: data })
  },
  async actualizar(id: string, data: { nombre?: string; icono?: string; color?: string; montoLimite?: number }) {
    return api<{ categoria: Record<string, unknown> }>(`/hogar/categorias/${id}`, { method: 'PATCH', body: data })
  },
  async eliminar(id: string) {
    return api<{ message: string }>(`/hogar/categorias/${id}`, { method: 'DELETE' })
  },
  /** Mensual ⇄ quincenal. convertirTopes: $600.000/mes → $300.000/quincena (y al revés). */
  async cambiarPeriodo(periodo: 'mensual' | 'quincenal', convertirTopes = true) {
    return api<{ periodo: string; cambiado: boolean }>('/hogar/periodo', { method: 'PATCH', body: { periodo, convertirTopes } })
  },
}

// ─── Invitaciones por enlace ─────────────────────────────────────────────────

/** Código de invitación pendiente de usar (se guarda al abrir /invitacion/[code]). */
export const INVITACION_KEY = 'kiri_invitacion'

export interface InvitacionPublica {
  code: string
  role: ConnectionRole
  /** false = solo invita a Kiri, no quedan conectados en Social */
  conectar?: boolean
  inviter: { id: string; nombre: string; username: string; avatarUrl: string | null }
}

export const inviteLinksApi = {
  /** Mi enlace para ese tipo de relación (se crea la primera vez). */
  async get(role: ConnectionRole, conectar = true) {
    return api<{ code: string; role: ConnectionRole; conectar: boolean; usos: number; referidos: number }>(`/invite-links?role=${role}${conectar ? '' : '&conectar=0'}`)
  },
  /** Quién invita — funciona sin sesión. */
  async publico(code: string) {
    return api<InvitacionPublica>(`/invite-links/publico/${encodeURIComponent(code)}`, { skipAuth: true })
  },
  /** Ya tenía cuenta: conectarse directo con quien invitó. */
  async aceptar(code: string) {
    return api<{ role: ConnectionRole; inviter: { id: string; nombre: string }; yaConectados: boolean; sinConexion?: boolean }>(`/invite-links/${encodeURIComponent(code)}/aceptar`, { method: 'POST' })
  },
}

/** Dominio público de Kiri — los enlaces de invitación siempre apuntan aquí. */
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://kiri.cyclonet.com.co'

/**
 * URL pública del enlace de invitación. En desarrollo (localhost) usa el
 * origen local para poder probar el flujo completo; en cualquier otro caso,
 * el dominio público.
 */
export function urlInvitacion(code: string): string {
  const local = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
  const origin = local ? window.location.origin : APP_URL
  return `${origin.replace(/\/$/, '')}/invitacion/${code}`
}

export const missionsApi = {
  async getMissions() {
    return api<MissionsResponse>('/missions')
  },

  async claim(missionKey: string) {
    return api<{ reward: RewardResult }>(`/missions/${missionKey}/claim`, {
      method: 'POST',
    })
  },
}

// ─── Support API ────────────────────────────────────────────────────────────

/** Kiri Coach te escribe: el resumen de la semana pasada (KIRI PLUS y PRO) */
export interface ResumenCoach { id: string; semana: string; titulo: string; mensaje: string; consejo: string | null; fecha: string }
export const resumenCoachApi = {
  async actual() {
    return api<{ resumen: ResumenCoach | null }>('/resumen-coach')
  },
  async visto(id: string) {
    return api<{ ok: boolean }>(`/resumen-coach/${id}/visto`, { method: 'POST' })
  },
}

export const supportApi = {
  /** `imagenesBase64` acepta hasta 3 imágenes — el backend las adjunta todas
   * al correo de soporte. */
  async create(data: { titulo: string; descripcion: string; imagenesBase64?: string[] }) {
    return api<{ message: string }>('/support', {
      method: 'POST',
      body: data,
    })
  },
}

// ─── Reports API ──────────────────────────────────────────────────────────────

export type Timeframe = 'week' | 'month' | 'year' | 'all' | 'custom'

export interface BalanceReport {
  timeframe: Timeframe
  from: string
  to: string
  /** El plan recortó el rango pedido (KIRI FREE ve 3 meses; PLUS 24). */
  historialLimitado?: { meses: number; desde: string; plan: string; mejora: { plan: string; maxValue: number } | null } | null
  summary: {
    totalIngreso: number
    totalEgreso: number
    ingresoBase: number
    totalIngresosHistorico: number
    totalEgresosHistorico: number
    totalExtra: number
    totalDebts: number
    totalFixed: number
    totalFixedPaid: number
    totalImpulse: number
    totalSaved: number
    cashBalance: number
    frecuenciaIngreso: string
    totalInteresPagado: number
    totalCapitalAbonado: number
    totalPagosDeuda: number
    totalInteresHistorico: number
    totalCapitalHistorico: number
    interesEvitado: number
  }
  categoryDistribution: { name: string; value: number; color: string }[]
  monthlySeries: { month: string; ingresos: number; egresos: number }[]
  impulseExpenses: Record<string, unknown>[]
  savingsHistory: Record<string, unknown>[]
  extraIncomes: Record<string, unknown>[]
  debts: Record<string, unknown>[]
  fixedExpenses: Record<string, unknown>[]
  incomeRecords: Record<string, unknown>[]
  debtPayments: Record<string, unknown>[]
  fixedExpensePayments: Record<string, unknown>[]
  /** "Me deben": préstamos y abonos del rango (no suman a ingresos/egresos). */
  prestamosExternos?: {
    prestamos: { id: string; persona: string; monto: number; desdeBilletera: boolean; fecha: string }[]
    abonos: { id: string; persona: string; monto: number; entraABilletera: boolean; fecha: string }[]
  }
  /** Social: préstamos entre usuarios, sus abonos y ahorros compartidos del rango. */
  social?: {
    prestamos: { id: string; conQuien: string; rol: 'preste' | 'me_prestaron'; monto: number; previo: boolean; descripcion: string | null; fecha: string }[]
    abonos: { id: string; conQuien: string; rol: 'recibi' | 'pague'; monto: number; fecha: string }[]
    ahorros: { id: string; bolsillo: string; tipo: 'aporte' | 'previo' | 'retiro'; monto: number; fecha: string }[]
  }
}

// ─── Movimiento unificado — Balance/Historial ─────────────────────────────────
// Forma compartida de "un renglón" del historial financiero, sin importar si es
// un pago de deuda, un gasto fijo, un gasto hormiga, un ingreso o un ahorro.

export type MovementType = "deudas" | "gastos_fijos" | "hormiga" | "ingresos" | "ahorros" | "prestamos"

export interface Movement {
  id: string
  fecha: string
  nombre: string
  tipo: MovementType
  tipoLabel: string
  monto: number
  estado: "pagado" | "pendiente" | "parcial"
  // Desglose de amortización — solo presente para tipo === "deudas"
  abonoCapital?: number
  pagoInteres?: number
  saldoAnterior?: number
  saldoPosterior?: number
  tasaInteres?: string
  acreedor?: string
  /** Ingreso que fue un avance de tarjeta de crédito (no cuenta como ingreso real;
   * eliminarlo también revierte la deuda en la tarjeta). */
  esAvance?: boolean
  /** Si el pago se hizo con tarjeta de crédito, el nombre de esa tarjeta —
   * null/undefined significa que salió del disponible en efectivo. */
  tarjetaNombre?: string | null
  /** 'entrada' para movimientos que devuelven dinero al saldo disponible (ej.
   * retirar de un bolsillo de ahorro) aunque su `tipo` no sea "ingresos" —
   * sin esto se mostrarían en rojo como un gasto, cuando en realidad el
   * dinero está volviendo a estar disponible. */
  direccion?: 'entrada' | 'salida'
  /** Se lista para explicar, pero no movió la billetera (ej. un préstamo que
   * se registró sin sacar plata): no cuenta en "Entró / Salió". */
  noMueveBilletera?: boolean
  // ── Detalle (modal al tocar el movimiento) ──
  /** Categoría de presupuesto (ej. "Mercado") */
  categoriaNombre?: string | null
  /** Tipo de gasto variable: cafe | comida | transporte | antojo | salida | otro */
  categoria?: string
  esHormiga?: boolean
  /** Periodo al que se abonó (deudas y gastos fijos), ej. "2026-10" o "2026-10-Q1" */
  periodo?: string
  /** Descripción o nota libre (ej. lo que escribió al registrar un préstamo) */
  nota?: string | null
  /** Cómo se repartió un ingreso en la billetera */
  reparto?: { ahorro: number; obligaciones: number; libre: number; endeudamiento: number } | null
}

export const reportsApi = {
  /** `range` permite pedir un rango de fechas exacto (timeframe='custom') —
   * usado por la exportación de PDF por mes elegido, que antes no tenía
   * forma de pedirle al backend otro periodo que no fuera "el actual". */
  async getBalance(timeframe: Timeframe = 'month', range?: { from: string; to: string }) {
    const qs = timeframe === 'custom' && range
      ? `timeframe=custom&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
      : `timeframe=${timeframe}`
    return api<BalanceReport>(`/reports/balance?${qs}`)
  },

  async deleteIncomeRecord(id: string) {
    return api(`/reports/income-records/${id}`, { method: 'DELETE' })
  },

  async deleteSavingsRecord(id: string) {
    return api(`/savings/${id}`, { method: 'DELETE' })
  },
}

// ─── Social: Connections API ──────────────────────────────────────────────────

export const connectionsApi = {
  async list() {
    return api<{
      accepted:        Record<string, unknown>[]
      pendingReceived: Record<string, unknown>[]
      pendingSent:     Record<string, unknown>[]
    }>('/connections')
  },
  async invite(method: 'username' | 'correo', value: string, role?: 'FRIEND' | 'FAMILY' | 'PARTNER') {
    return api<{ connection: Record<string, unknown>; addressee: Record<string, unknown> }>('/connections/invite', {
      method: 'POST', body: { method, value, role },
    })
  },
  async accept(connectionId: string) {
    return api<{ connection: Record<string, unknown> }>('/connections/accept', {
      method: 'POST', body: { connectionId },
    })
  },
  async reject(connectionId: string) {
    return api<{ connection: Record<string, unknown> }>('/connections/reject', {
      method: 'POST', body: { connectionId },
    })
  },
  async remove(id: string) {
    return api(`/connections/${id}`, { method: 'DELETE' })
  },
  /** Propone cambiar el rol de la conexión — NO aplica al instante, queda
   * pendiente hasta que la otra persona lo aprueba (ver `respondRole`). */
  async requestRole(id: string, role: 'FRIEND' | 'FAMILY' | 'PARTNER') {
    return api<{ connection: Record<string, unknown> }>(`/connections/${id}/role-request`, {
      method: 'POST', body: { role },
    })
  },
  async respondRole(id: string, accept: boolean) {
    return api<{ connection: Record<string, unknown> }>(`/connections/${id}/role-respond`, {
      method: 'POST', body: { accept },
    })
  },
  async getShared(connectionId: string) {
    return api<ConnectionSharedResponse>(`/connections/${connectionId}/shared`)
  },

  // ─── Fase 4: racha entre amigos, jardines vecinos, riego ───────────────────

  async getFriendsGarden() {
    return api<FriendsGardenResponse>('/connections/friends-garden')
  },
  async water(connectionId: string) {
    return api<{ watered: boolean; xpGiven: number }>(`/connections/${connectionId}/water`, { method: 'POST' })
  },
}

// ─── Social: Shared Pockets API ───────────────────────────────────────────────

export const sharedPocketsApi = {
  async list() {
    return api<{ pockets: Record<string, unknown>[] }>('/shared-pockets')
  },
  /** montoInicial: lo que ya tenían ahorrado antes de Kiri (no se descuenta de la billetera) */
  async create(partnerIds: string[], nombre: string, meta?: number, montoInicial?: number, tipoGrupo?: 'AMIGOS' | 'FAMILIA' | 'PAREJA') {
    return api<{ pocket: Record<string, unknown> }>('/shared-pockets', {
      method: 'POST', body: { partnerIds, nombre, meta, ...(montoInicial ? { montoInicial } : {}), ...(tipoGrupo ? { tipoGrupo } : {}) },
    })
  },
  /** yaAhorrado: plata que ya estaba ahorrada por fuera — suma al bolsillo sin descontar de la billetera */
  async deposit(pocketId: string, monto: number, nota?: string, tipo?: 'aporte' | 'retiro', yaAhorrado = false) {
    const res = await api<{ deposit: Record<string, unknown>; requiresApproval: boolean }>(`/shared-pockets/${pocketId}/deposit`, {
      method: 'POST', body: { monto, nota, tipo: tipo ?? 'aporte', ...(yaAhorrado ? { yaAhorrado: true } : {}) },
    })
    if (res.data && (tipo ?? 'aporte') === 'aporte') marcarLluviaDeAhorro(monto)
    return res
  },
  async approveDeposit(pocketId: string, depositId: string) {
    return api<{ newBalance: number }>(`/shared-pockets/${pocketId}/deposit/${depositId}/approve`, {
      method: 'POST',
    })
  },
  async rejectDeposit(pocketId: string, depositId: string) {
    return api<{ message: string }>(`/shared-pockets/${pocketId}/deposit/${depositId}/reject`, {
      method: 'POST',
    })
  },
  /** Subir o bajar la meta (o renombrar); a los demás miembros les llega aviso */
  async update(pocketId: string, data: { nombre?: string; meta?: number }) {
    return api<{ pocket: Record<string, unknown> }>(`/shared-pockets/${pocketId}`, { method: 'PATCH', body: data })
  },
  async remove(pocketId: string) {
    return api<{ message: string; immediate: boolean; expiresAt?: string }>(`/shared-pockets/${pocketId}`, {
      method: 'DELETE',
    })
  },
  async splitCalculator(partnerId: string, gasto: number) {
    return api<{
      gasto: number
      userA: Record<string, unknown>
      userB: Record<string, unknown>
    }>(`/shared-pockets/split-calculator?partnerId=${partnerId}&gasto=${gasto}`)
  },
}

// ─── Social: Loans API ────────────────────────────────────────────────────────

/** Obligaciones compartidas con familia o pareja (Social > Obligaciones). */
export const sharedObligationsApi = {
  async list() {
    return api<{ obligaciones: ObligacionCompartida[] }>('/shared-obligations')
  },
  /** Mis deudas y gastos fijos que todavía no comparto */
  async compartibles() {
    return api<{ deudas: { id: string; nombre: string; cuota: number; frecuencia: string; saldo: number }[]; gastosFijos: { id: string; nombre: string; cuota: number; frecuencia: string }[] }>('/shared-obligations/compartibles')
  },
  async crear(data: { debtId?: string; fixedExpenseId?: string; miembros: { userId: string; porcentaje: number }[]; tipoGrupo?: 'AMIGOS' | 'FAMILIA' | 'PAREJA' }) {
    return api<{ obligacion: ObligacionCompartida }>('/shared-obligations', { method: 'POST', body: data })
  },
  async editar(id: string, miembros: { userId: string; porcentaje: number }[], tipoGrupo?: 'AMIGOS' | 'FAMILIA' | 'PAREJA') {
    return api<{ obligacion: ObligacionCompartida }>(`/shared-obligations/${id}`, { method: 'PATCH', body: { miembros, ...(tipoGrupo ? { tipoGrupo } : {}) } })
  },
  /** Dueño: deja de compartirla. Miembro: se sale (su % vuelve al dueño). */
  async quitar(id: string) {
    return api<{ ok: boolean }>(`/shared-obligations/${id}`, { method: 'DELETE' })
  },
  /** "Ya le pasé mi parte" */
  async pagar(id: string, monto?: number, nota?: string) {
    return api<{ obligacion: ObligacionCompartida; confirmado: boolean }>(`/shared-obligations/${id}/pagar`, { method: 'POST', body: { monto, nota } })
  },
  async responderPago(pagoId: string, aceptar: boolean) {
    return api<{ obligacion: ObligacionCompartida }>(`/shared-obligations/pagos/${pagoId}/responder`, { method: 'POST', body: { aceptar } })
  },
}

export const loansApi = {
  async list() {
    return api<{ loans: Record<string, unknown>[] }>('/loans')
  },
  async request(data: { lenderId: string; amount: number; descripcion?: string; fechaCompromiso?: string | null; cuotas?: number; frecuenciaCuotas?: 'quincenal' | 'mensual'; grupoId?: string; grupoTipo?: 'AMIGOS' | 'FAMILIA' }) {
    return api<{ loan: Record<string, unknown> }>('/loans/request', {
      method: 'POST', body: data,
    })
  },
  /** Préstamo que YA existía (no mueve plata): la otra persona lo confirma */
  async existente(data: { otroId: string; rol: 'yo_preste' | 'me_prestaron'; monto: number; pendiente: number; descripcion?: string; fechaCompromiso?: string | null }) {
    return api<{ loan: Record<string, unknown> }>('/loans/existente', { method: 'POST', body: data })
  },
  /**
   * Subir o bajar lo que se debe (quien prestó: las dos; quien debe: solo subir).
   * enMiSaldo: la plata nueva salió/entró de MI saldo en Kiri.
   */
  async ajustar(loanId: string, data: { tipo: 'aumentar' | 'disminuir'; monto: number; nota?: string; enMiSaldo?: boolean }) {
    return api<{ loan: Record<string, unknown> }>(`/loans/${loanId}/ajustar`, { method: 'POST', body: data })
  },
  /**
   * Cambiar la fecha de pago y, si se quiere, pagarlo a cuotas (cualquiera de
   * los dos; al otro le llega aviso). Las cuotas reparten lo que falta hoy.
   */
  async cambiarFecha(loanId: string, fechaCompromiso: string | null, plan?: { cuotas: number; frecuenciaCuotas: 'quincenal' | 'mensual' }) {
    return api<{ fechaCompromiso: string | null; diasParaCompromiso: number | null }>(`/loans/${loanId}/fecha`, {
      method: 'PATCH', body: { fechaCompromiso, ...(plan ?? {}) },
    })
  },
  async approve(loanId: string, tasaInteres?: number) {
    return api<{ loan: Record<string, unknown>; requiresConfirmation?: boolean }>('/loans/approve', {
      method: 'POST', body: { loanId, tasaInteres: tasaInteres ?? 0 },
    })
  },
  async borrowerConfirm(loanId: string, accept: boolean) {
    return api<{ loan: Record<string, unknown>; accepted: boolean }>('/loans/borrower-confirm', {
      method: 'POST', body: { loanId, accept },
    })
  },
  async reject(loanId: string) {
    return api<{ loan: Record<string, unknown> }>('/loans/reject', {
      method: 'POST', body: { loanId },
    })
  },
  /** Avisarle a quien debe (una vez al día por préstamo) */
  async recordar(loanId: string) {
    return api<{ message: string }>(`/loans/${loanId}/recordar`, { method: 'POST' })
  },
  async cancel(loanId: string) {
    return api<{ message: string }>('/loans/cancel', {
      method: 'POST', body: { loanId },
    })
  },
  async payment(loanId: string, monto: number, nota?: string) {
    return api<{ payment: Record<string, unknown> }>('/loans/payment', {
      method: 'POST', body: { loanId, monto, nota },
    })
  },
  async confirmPayment(paymentId: string) {
    return api<{ payment: Record<string, unknown>; loan: Record<string, unknown> }>('/loans/payment/confirm', {
      method: 'POST', body: { paymentId },
    })
  },
  async rejectPayment(paymentId: string) {
    return api<{ payment: Record<string, unknown> }>('/loans/payment/reject', {
      method: 'POST', body: { paymentId },
    })
  },
}

// ─── Mi plan: cambiarse de plan y acceso a FactoNet ───────────────────────────

export interface PlanDisponible {
  packageId: string
  displayName: string
  name: string
  description: string | null
  price: number
  isHighlighted: boolean
  displayOrder: number
  badge: string | null
  /** Precio del año (con descuento); null si el plan no tiene pago anual. */
  annualPrice?: number | null
  features: string[]
}

/** Uso de los recursos contables del plan (GET /usage-status). */
export interface UsoPlan {
  packageName: string
  tier?: string
  fuente?: string
  /** `extra`: usos de IA ganados invitando amigos, ya sumados a maxValue */
  variables: { variableName: string; displayName: string; maxValue: number; ilimitado: boolean; currentCount: number; usagePercentage: number; extra?: number }[]
}

export interface FacturaPendiente {
  codigo: string
  valor: number
  emitida?: string | null
  vence?: string | null
  estado?: string
  plan?: string | null
  evento: 'emitida' | 'vence_hoy' | 'aviso_mora' | 'recargo' | 'suspendida' | 'pago_rechazado'
  actualizada: string
}

export interface FactonetInfo {
  url: string
  correo: string
  facturaPendiente: FacturaPendiente | null
  /** Enlace directo a pagar la factura pendiente en FactoNet */
  urlPagar?: string | null
  cambioPlan: { packageId: string; plan: string | null; fecha: string; ciclo?: "mensual" | "anual"; descuentoPrimerMes?: number; firmado?: boolean } | null
}

/** Factura del plan de Kiri (emitida en Authoriza, se paga en FactoNet) para la vista previa de Mi plan. */
export type EstadoFacturaKiri = 'por_pagar' | 'vence_hoy' | 'vencida' | 'suspendida' | 'en_revision' | 'pagada'
export interface FacturaKiri {
  id: number
  codigo: string
  estado: EstadoFacturaKiri
  emitida: string | null
  vence: string | null
  pagada: string | null
  periodo: { desde: string | null; hasta: string | null }
  concepto: string | null
  plan: { nombre: string | null; modo: string | null } | null
  /** Precio del plan del periodo antes de descuentos (solo si hubo descuento) */
  precioPlan: number | null
  descuento: number
  subtotal: number
  cargos: { codigo: string; nombre: string; valor: number; resta: boolean; porcentaje: number | null }[]
  complementos: { nombre: string; valor: number }[]
  total: number
  tipoDocumento: 'factura' | 'cuenta_cobro'
  resolucion: { numero: string; fecha: string | null; desde: number | null; hasta: number | null; prefijo: string | null } | null
  notaIva: string | null
  urlFactonet: string
}

/** Suscripción al plan pagada con App Store o Google Play (la factura Apple o Google; registrada en Authoriza). Las monedas ya no se venden con dinero. */
export interface PagoTiendaKiri {
  id: string
  tienda: 'app_store' | 'play_store' | 'otra'
  /** Compra de prueba (sandbox) */
  prueba: boolean
  descripcion: string
  evento: 'compra' | 'renovacion'
  precioBienvenida: boolean
  valor: number | null
  moneda: string | null
  fecha: string
  hasta: string | null
  estado: 'pagado' | 'reembolsado'
  renovacion: 'activa' | 'cancelada' | 'vencida' | 'renovada' | null
}

/** Términos y Condiciones y autorización de tratamiento de datos. */
export const legalApi = {
  estado: () => api<{ pendiente: boolean; vigentes: { terms: string; habeasData: string }; aceptadas: { terms: string | null; habeasData: string | null; fecha: string | null } }>('/auth/consentimiento'),
  aceptar: () => api<{ ok: boolean }>('/auth/consentimiento', {
    method: 'POST',
    body: { acceptTerms: true, acceptHabeasData: true, termsVersion: LEGAL_VERSIONS.terms, habeasDataVersion: LEGAL_VERSIONS.habeasData },
  }),
}

export const planApi = {
  disponibles: () => api<PlanDisponible[]>('/plan/available'),
  factonet: () => api<FactonetInfo>('/plan/factonet'),
  /** Facturas del plan (vista previa con diseño Kiri; el detalle completo está en FactoNet) */
  facturas: () => api<{ disponible: boolean; facturas: FacturaKiri[]; pagosTienda?: PagoTiendaKiri[]; urlFactonet: string }>('/plan/facturas'),
  /** Cambio de plan: Authoriza valida la contraseña, crea el contrato y da acceso a FactoNet */
  cambiar: (data: { packageId: string; packageName: string; password?: string; acceptTerms: boolean; acceptHabeasData: boolean; billingCycle?: 'monthly' | 'annual'; origen?: string }) =>
    api<{ success: boolean; message?: string }>('/plan/upgrade', { method: 'POST', body: { ...data, termsVersion: LEGAL_VERSIONS.terms, habeasDataVersion: LEGAL_VERSIONS.habeasData } }),
  uso: () => api<UsoPlan>('/usage-status'),
  /** Medición: se vio o se tocó una oferta de plan (origen = dónde) */
  evento: (tipo: 'oferta_vista' | 'oferta_click', origen: string) =>
    api<{ ok: boolean }>('/plan/evento', { method: 'POST', body: { tipo, origen } }),
}

// ─── Savings Pockets API (Bolsillos de Ahorro Personales) ─────────────────────

export interface SavingsPocket {
  id: string
  userId: string
  nombre: string
  meta: number
  montoActual: number
  color: string
  icono: string
  descripcion?: string | null
  pagoAutomatico: boolean
  tipoMeta: 'libre' | 'fecha'
  fechaLimite?: string | null
  createdAt: string
  updatedAt: string
}

export const savingsPocketsApi = {
  /** Listar todos los bolsillos del usuario autenticado */
  async list() {
    return api<{ pockets: SavingsPocket[] }>('/savings-pockets')
  },

  /** Crear un nuevo bolsillo de ahorro */
  async create(data: { nombre: string; meta?: number; montoActual?: number; color?: string; icono?: string; descripcion?: string; pagoAutomatico?: boolean; tipoMeta?: 'libre' | 'fecha'; fechaLimite?: string }) {
    return api<{ pocket: SavingsPocket }>('/savings-pockets', {
      method: 'POST',
      body: data,
    })
  },

  /** Actualizar un bolsillo existente */
  async update(id: string, data: Partial<Omit<SavingsPocket, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) {
    return api<{ pocket: SavingsPocket }>(`/savings-pockets/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  /** Eliminar un bolsillo — si tenía saldo, el backend lo devuelve a la billetera antes de borrar */
  async delete(id: string) {
    return api<{ message: string; devuelto: number }>(`/savings-pockets/${id}`, { method: 'DELETE' })
  },

  /** Aportar al bolsillo — descuenta la billetera y suma el bolsillo, atómico en el backend */
  async deposit(id: string, monto: number) {
    const res = await api<{ pocket: SavingsPocket }>(`/savings-pockets/${id}/deposit`, {
      method: 'POST',
      body: { monto },
    })
    // El árbol celebra con lluvia (ver lib/garden-events.ts)
    if (res.data) marcarLluviaDeAhorro(monto)
    return res
  },

  /** Retirar del bolsillo — devuelve el dinero a la billetera, atómico en el backend */
  async withdraw(id: string, monto: number) {
    return api<{ pocket: SavingsPocket }>(`/savings-pockets/${id}/withdraw`, {
      method: 'POST',
      body: { monto },
    })
  },

  /** Bulk insert — usado en la migración desde localStorage */
  async bulkCreate(pockets: { nombre: string; meta?: number; montoActual?: number; color?: string; icono?: string; descripcion?: string; pagoAutomatico?: boolean; tipoMeta?: 'libre' | 'fecha'; fechaLimite?: string }[]) {
    return api<{ count: number; message: string }>('/savings-pockets/bulk', {
      method: 'POST',
      body: { pockets },
    })
  },
}

// ─── Budget Categories API (Categorías de Presupuesto) ────────────────────────

export interface BudgetCategory {
  id: string
  userId: string
  nombre: string
  icono: string
  color: string
  tipo: 'gasto' | 'ingreso' | 'ahorro'
  montoLimite: number
  frecuenciaLimite: FrecuenciaLimite
  linkedFixedExpenseIds: string[]
}

export type FrecuenciaLimite = 'mensual' | 'quincenal'

export const budgetCategoriesApi = {
  /** Listar categorías del usuario (opcionalmente filtra por tipo) */
  async list(tipo?: 'gasto' | 'ingreso' | 'ahorro') {
    const qs = tipo ? `?tipo=${tipo}` : ''
    return api<{ categories: BudgetCategory[] }>(`/budget-categories${qs}`)
  },

  /** Crear una nueva categoría */
  async create(data: { nombre: string; icono?: string; color?: string; tipo?: 'gasto' | 'ingreso' | 'ahorro'; montoLimite?: number; frecuenciaLimite?: FrecuenciaLimite; linkedFixedExpenseIds?: string[] }) {
    return api<{ category: BudgetCategory }>('/budget-categories', {
      method: 'POST',
      body: data,
    })
  },

  /** Actualizar una categoría existente */
  async update(id: string, data: Partial<Omit<BudgetCategory, 'id' | 'userId'>>) {
    return api<{ category: BudgetCategory }>(`/budget-categories/${id}`, {
      method: 'PATCH',
      body: data,
    })
  },

  /** Eliminar una categoría — sus gastos quedan "Sin categoría" (no se borran). */
  async delete(id: string) {
    return api(`/budget-categories/${id}`, { method: 'DELETE' })
  },

  /** Gasto por categoría del periodo (o mes) — misma cifra en todas las pantallas. */
  async resumen(alcance: 'periodo' | 'mes' = 'periodo') {
    return api<ResumenCategorias>(`/budget-categories/resumen?alcance=${alcance}`)
  },

  /** Categoría sugerida para una descripción de gasto (aprende del historial del usuario). */
  async sugerir(nombre: string) {
    return api<{ sugerencia: { categoryId: string; nombre: string; fuente: 'historial' | 'palabra_clave' } | null }>(`/budget-categories/sugerir?nombre=${encodeURIComponent(nombre)}`)
  },

  /** Bulk insert — usado en la migración desde localStorage */
  async bulkCreate(categories: { nombre: string; icono?: string; color?: string; tipo?: 'gasto' | 'ingreso' | 'ahorro' }[]) {
    return api<{ count: number; message: string }>('/budget-categories/bulk', {
      method: 'POST',
      body: { categories },
    })
  },
}

// ─── Sincronización localStorage → Base de Datos ──────────────────────────────

const SYNC_FLAG_KEY = 'kiri_local_data_synced'
// OJO: la página de Ahorro siempre guardó sus bolsillos bajo "kiri_saving_pockets"
// (singular) — esta constante decía "kiri_savings_pockets" (plural) por error, así
// que esta migración nunca encontraba nada real que migrar. Debe apuntar a la
// llave que el frontend REALMENTE escribe, no a la que "debería" ser.
const LS_POCKETS_KEY = 'kiri_saving_pockets'
const LS_CATEGORIES_KEY = 'kiri_budget_categories'

/**
 * syncLocalDataToDB()
 *
 * Lee los bolsillos de ahorro y categorías de presupuesto almacenados en
 * localStorage, los envía al backend mediante bulk insert, y limpia el
 * localStorage para evitar duplicidades.
 *
 * Debe llamarse UNA SOLA VEZ tras el primer login exitoso post-migración.
 * Usa un flag (kiri_local_data_synced) para no repetir la operación entre
 * sesiones — pero ese flag solo se escribe al TERMINAR, así que si dos
 * llamadas caen casi al mismo tiempo dentro de la misma pestaña (p. ej. el
 * doble-render de Strict Mode en desarrollo), ambas lo verían todavía sin
 * poner y duplicarían el bulk-insert. `syncInFlight` cierra esa ventana:
 * la segunda llamada reutiliza la promesa de la primera en vez de repetir
 * el trabajo, sin sacrificar el reintento en una sesión futura si la
 * primera falló de verdad.
 */
let syncInFlight: Promise<{ pocketsSynced: number; categoriesSynced: number }> | null = null

export async function syncLocalDataToDB(): Promise<{ pocketsSynced: number; categoriesSynced: number }> {
  if (syncInFlight) return syncInFlight
  syncInFlight = syncLocalDataToDBImpl().finally(() => { syncInFlight = null })
  return syncInFlight
}

async function syncLocalDataToDBImpl(): Promise<{ pocketsSynced: number; categoriesSynced: number }> {
  if (typeof window === 'undefined') return { pocketsSynced: 0, categoriesSynced: 0 }

  // Si ya se sincronizó previamente, no repetir
  if (localStorage.getItem(SYNC_FLAG_KEY) === 'true') {
    return { pocketsSynced: 0, categoriesSynced: 0 }
  }

  let pocketsSynced = 0
  let categoriesSynced = 0

  try {
    // ─── Migrar Bolsillos de Ahorro ─────────────────────────────────────────
    const rawPockets = localStorage.getItem(LS_POCKETS_KEY)
    if (rawPockets) {
      const localPockets = JSON.parse(rawPockets) as Array<{
        name?: string; nombre?: string; goal?: number; meta?: number;
        // "acumulado" es el nombre real que usa (y siempre usó) la página de
        // Ahorro — currentAmount/montoActual son alias de compatibilidad.
        acumulado?: number; currentAmount?: number; montoActual?: number;
        color?: string; icon?: string; icono?: string;
        descripcion?: string; pagoAutomatico?: boolean;
        tipoMeta?: 'libre' | 'fecha'; fechaLimite?: string
      }>

      if (localPockets.length > 0) {
        const pocketsPayload = localPockets.map(p => ({
          nombre: p.nombre || p.name || tr("Sin nombre"),
          meta: p.meta ?? p.goal ?? 0,
          montoActual: p.acumulado ?? p.montoActual ?? p.currentAmount ?? 0,
          color: p.color || '#10B981',
          icono: p.icono || p.icon || 'piggy-bank',
          descripcion: p.descripcion,
          pagoAutomatico: p.pagoAutomatico,
          tipoMeta: p.tipoMeta,
          fechaLimite: p.fechaLimite,
        }))

        const res = await savingsPocketsApi.bulkCreate(pocketsPayload)
        if (!res.error) {
          pocketsSynced = res.data?.count ?? 0
          localStorage.removeItem(LS_POCKETS_KEY)
        }
      }
    }

    // ─── Migrar Categorías de Presupuesto ───────────────────────────────────
    const rawCategories = localStorage.getItem(LS_CATEGORIES_KEY)
    if (rawCategories) {
      const localCategories = JSON.parse(rawCategories) as Array<{
        name?: string; nombre?: string; icon?: string; icono?: string;
        color?: string; type?: string; tipo?: string
      }>

      if (localCategories.length > 0) {
        const categoriesPayload = localCategories.map(c => ({
          nombre: c.nombre || c.name || tr("Sin nombre"),
          icono: c.icono || c.icon || 'tag',
          color: c.color || '#6366F1',
          tipo: (c.tipo || c.type || 'gasto') as 'gasto' | 'ingreso' | 'ahorro',
        }))

        const res = await budgetCategoriesApi.bulkCreate(categoriesPayload)
        if (!res.error) {
          categoriesSynced = res.data?.count ?? 0
          localStorage.removeItem(LS_CATEGORIES_KEY)
        }
      }
    }

    // Marcar como sincronizado para no repetir
    localStorage.setItem(SYNC_FLAG_KEY, 'true')
  } catch (error) {
    console.error('[syncLocalDataToDB] Error durante la migración:', error)
  }

  return { pocketsSynced, categoriesSynced }
}

// ─── Movimientos del banco por correo ─────────────────────────────────────────
// El usuario reenvía las alertas de su banco a su dirección de Kiri; cada
// alerta queda por confirmar. Al confirmar, la app crea el gasto o el ingreso
// con sus rutas de siempre y lo marca aquí como registrado.

export interface EstadoMovimientosBanco {
  /** false mientras el buzón de correo no esté montado en el servidor */
  disponible: boolean
  direccion: string
  activo: boolean
  desde: string | null
  reenvioGmailUrl: string | null
  pendientes: number
  bancos: string[]
  /** Bancos con sus dominios, para armar el filtro del correo */
  bancosDetalle?: { id: string; nombre: string; dominios: string[] }[]
  /** Correo con el que entra a Kiri */
  correoCuenta?: string | null
  /** Correos que reenviaron alertas y no se sabe si son suyos */
  porAprobar?: { correo: string; movimientos: number }[]
  /** Lo último que llegó y no se pudo usar */
  ultimoCorreo?: { resultado: 'remitente_no_valido' | 'firma_no_valida' | 'no_es_movimiento'; de: string; firmado: boolean; cuando: string } | null
}

export interface MovimientoBanco {
  id: string
  tipo: 'gasto' | 'ingreso'
  monto: number
  comercio: string
  banco: string
  ultimos4: string | null
  medio: 'tarjeta_credito' | 'debito' | 'cuenta' | null
  fecha: string
  budgetCategoryId: string | null
  /** Qué cree Kiri que fue ("Gasolina EDS La 45"); null si no lo supo */
  nombreSugerido: string | null
  rubro: string | null
  esHormiga: boolean | null
  /** Categoría que propone crear cuando ninguna de las suyas encaja */
  categoriaNueva: { nombre: string; icono: string; color: string } | null
  /** El texto de la alerta del banco */
  texto: string
  createdAt: string
  /** Qué se hizo (solo gastos): una compra, un avance de tarjeta o el pago de una tarjeta o crédito */
  operacion?: 'compra' | 'avance' | 'pago_credito' | null
  /** A cuántas cuotas, si la alerta lo dice */
  cuotas?: number | null
  /** La tarjeta o crédito del usuario al que va, si Kiri lo reconoció */
  creditoSugeridoId?: string | null
  /** Parece su sueldo: se acerca o pasa del sueldo base, o el banco lo llama nómina */
  nomina?: 'monto' | 'texto' | null
  /** Lo mandó alguien que le debe plata al usuario. yaAnotadoId: ese pago ya estaba registrado */
  prestamo?: { clave: string; persona: string; yaAnotadoId: string | null } | null
}

/** Alguien que le debe al usuario, sumando sus préstamos ("Me deben" y Social) */
export interface Deudor { clave: string; persona: string; origen: 'social' | 'externo'; saldo: number }

/** Una salida y una entrada que parecen una transferencia entre las cuentas del usuario */
export interface TraspasoBanco {
  monto: number
  salida: { id: string; banco: string; ultimos4: string | null; fecha: string }
  entrada: { id: string; banco: string; ultimos4: string | null; fecha: string }
  /** Una mitad ya se había registrado: hay que deshacerla al confirmar */
  yaRegistrado: { lado: 'gasto' | 'ingreso'; registroId: string } | null
}

export const movimientosBancoApi = {
  async estado() {
    return api<EstadoMovimientosBanco>('/movimientos-banco/estado')
  },
  async nuevaDireccion() {
    return api<{ direccion: string }>('/movimientos-banco/direccion', { method: 'POST' })
  },
  async gmailListo() {
    return api<{ ok: true }>('/movimientos-banco/gmail-listo', { method: 'POST' })
  },
  async lista() {
    return api<{ movimientos: MovimientoBanco[]; traspasos?: TraspasoBanco[]; deudores?: Deudor[] }>('/movimientos-banco')
  },
  /** Responde "¿este correo es tuyo?" */
  async remitente(correo: string, esMio: boolean) {
    return api<{ ok: true }>('/movimientos-banco/remitente', { method: 'POST', body: { correo, esMio } })
  },
  /** Fue entre sus propias cuentas: no es gasto ni ingreso */
  async traspaso(ids: string[]) {
    return api<{ ok: true }>('/movimientos-banco/traspaso', { method: 'POST', body: { ids } })
  },
  /** No lo fue: cada uno se registra aparte */
  async separar(ids: string[]) {
    return api<{ ok: true }>('/movimientos-banco/separar', { method: 'POST', body: { ids } })
  },
  async registrado(id: string, ref: { gastoId: string } | { ingresoId: string } | { pagoId: string } | { abonoId: string }) {
    return api<{ ok: true }>(`/movimientos-banco/${id}/registrado`, { method: 'POST', body: ref })
  },
  /** Fue el pago de una deuda o de un gasto fijo. yaAnotado: ese pago ya estaba, solo se enlaza */
  async obligacion(id: string, body: { tipo: 'deuda' | 'fijo'; obligacionId: string; fecha: string; periodo?: string; cuotaCompleta?: boolean; tarjeta?: { id: string; cuotas: number } | null; yaAnotado?: boolean }) {
    return api<{ ok: true; pagoId: string; liquidada: boolean }>(`/movimientos-banco/${id}/obligacion`, { method: 'POST', body })
  },
  /** Le pagaron un préstamo: baja lo que esa persona debe y la plata entra (lo que sobre, como plata extra) */
  async abono(id: string, body: { clave: string; fecha: string } | { yaAnotadoId: string }) {
    return api<{ ok: true; abonado: number; sobra: number; restante?: number; persona?: string }>(`/movimientos-banco/${id}/abono`, { method: 'POST', body })
  },
  async descartar(id: string) {
    return api<{ ok: true }>(`/movimientos-banco/${id}/descartar`, { method: 'POST' })
  },
}

// ─── Projections API (Análisis predictivo de gasto) ───────────────────────────

export interface SpendingProjection {
  walletLibre: number
  gastoPromediodiario7d: number
  gastoPromediodiario30d: number
  diasRestantes: number
  diasHastaPago: number
  presupuestoDiarioRecomendado: number
  diferencia: number
  tendencia: 'estable' | 'creciente' | 'decreciente'
  riesgo: 'bajo' | 'medio' | 'alto' | 'critico'
  recomendacion: string
  stats: {
    gastoSemanaActual: number
    gastoSemanaAnterior: number
    gastoMes: number
    transaccionesSemana: number
    transaccionesMes: number
  }
}

export const projectionsApi = {
  /** Obtiene la proyección de gasto actual del usuario */
  async getSpending() {
    return api<{ projection: SpendingProjection }>('/projections/spending')
  },
  /** Gastos (sin tarjeta) y ahorros de los últimos ~4 meses, para promedios reales */
  async movimientos() {
    return api<{ gastos: { monto: number; fecha: string; hormiga: boolean }[]; ahorros: { monto: number; fecha: string }[] }>('/projections/movimientos')
  },
  /** Escenarios guardados (KIRI PRO) */
  escenarios: () => api<{ escenarios: EscenarioProyeccion[] }>('/projections/escenarios'),
  guardarEscenario: (data: { nombre: string; aporteExtra: number; recortarHormiga: boolean; meses: number }) =>
    api<{ escenario: EscenarioProyeccion }>('/projections/escenarios', { method: 'POST', body: data }),
  borrarEscenario: (id: string) => api<{ message: string }>(`/projections/escenarios/${id}`, { method: 'DELETE' }),
}

export interface EscenarioProyeccion { id: string; nombre: string; aporteExtra: number; recortarHormiga: boolean; meses: number; createdAt: string }

// ─── Plan semanal (Billetera) — ver Backend lib/plan-semanal.ts ───────────────

export type EstadoSemanaPlan = "actual" | "proxima" | "lograda" | "fallida" | "sin_plan" | "pasada_sin_plan"

export interface SemanaPlan {
  indice: number
  inicio: string
  fin: string
  dias: number
  meta: number
  gastado: number
  estado: EstadoSemanaPlan
  monedas: number
}

export type ConsejoPlan =
  | { tipo: "sobrecargado"; faltante: number }
  | { tipo: "pasado_semana"; exceso: number }
  | { tipo: "ritmo_rapido"; hoy: number }
  | { tipo: "ritmo_bien" }
  | { tipo: "deuda_cara"; nombre: string; tasa: number }
  | { tipo: "deuda_pequena"; nombre: string; saldo: number }
  | { tipo: "hormiga"; monto: number }
  | { tipo: "sobrante" }
  | { tipo: "sin_saldo" }

export interface PlanSemanal {
  frecuencia: "quincenal" | "mensual"
  periodo: { inicio: string; fin: string; proximoCobro: string; diasRestantes: number }
  saldo: number
  obligaciones: number
  remanente: number
  /** Lo que FALTA ahorrar este periodo (0 si ya cumplió la meta: el plan no lo vuelve a pedir) */
  ahorro: number
  /** Lo ya ahorrado en el periodo y la meta de ahorro del periodo */
  ahorroHecho: number
  metaAhorro: number
  disponible: number
  semanaActual: number
  hoyPuedes: number
  diasQuedanSemana: number
  racha: number
  semanas: SemanaPlan[]
  consejos: ConsejoPlan[]
}

export const planSemanalApi = {
  /** `obligaciones` = lo pendiente del periodo que muestra Billetera */
  get: (obligaciones: number) => api<PlanSemanal>(`/plan-semanal?obligaciones=${Math.max(0, Math.round(obligaciones))}`),
  /** Para el Jardín: ritmo de la semana en curso y la última semana cerrada */
  arbol: () => api<PlanSemanalArbol>("/plan-semanal/arbol"),
  /** Semanas del plan que empiezan entre `desde` y `hasta` (YYYY-MM-DD, incluidos) — Historial */
  semanas: (desde: string, hasta: string) => api<{ semanas: SemanaPlanGuardada[] }>(`/plan-semanal/semanas?desde=${desde}&hasta=${hasta}`),
}

export interface SemanaPlanGuardada {
  inicio: string
  fin: string
  indice: number
  meta: number
  gastado: number | null
  estado: "abierta" | "lograda" | "fallida" | "sin_plan"
  monedas: number
  congelada: boolean
}

export interface PlanSemanalArbol {
  ritmo: "bien" | "rapido" | "pasado" | null
  ultima: { estado: "lograda" | "fallida"; indice: number; monedas: number; fin: string } | null
  racha: number
}

// ─── Notificaciones (campana) — persistidas en el backend ─────────────────────
// `event`/`data` tienen la misma forma que espera KiriNotification en
// socket-context.tsx, para no tener que reescribir cómo se arma cada tipo.

export interface StoredNotification {
  id: string
  event: string
  data: Record<string, unknown>
  read: boolean
  createdAt: string
}

export const notificationsApi = {
  async list() {
    return api<{ notifications: StoredNotification[] }>('/notifications')
  },
  async markAllRead() {
    return api('/notifications/read-all', { method: 'POST' })
  },
  /** Marca leídas solo las notificaciones de esos eventos (ej. las de Social). */
  async markRead(events: string[]) {
    return api('/notifications/read', { method: 'POST', body: { events } })
  },
  async clear() {
    return api('/notifications', { method: 'DELETE' })
  },
}
