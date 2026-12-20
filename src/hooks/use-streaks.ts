"use client"

import { useState, useEffect, useCallback } from "react"
import { gamificationApi, type EstadoCapullos } from "@/lib/api-client"
import { useAuth } from "@/lib/auth-context"
import { IncomeFrequency } from "@/lib/types"
import { tr } from "@/lib/i18n"

// ─── Definición de Insignias ──────────────────────────────────────────────────

export interface BadgeDefinition {
  id: string
  nombre: string
  getDescripcion: (freq: IncomeFrequency) => string
  getCondicion: (freq: IncomeFrequency) => string
  minStreak: number
  /** Exclusiva de KIRI PRO (la otorga el backend: ver lib/planes.ts) */
  pro?: boolean
}

// streakActual es una racha de DÍAS consecutivos entrando a la app o con alguna acción
// real (ver recordDailyStreak en el backend) — igual que ya la trata la
// misión semanal "Racha perfecta" (tope en 7) y como siempre la etiquetó la
// UI de Jardín/Misiones ("X días"). Estos tramos antes hablaban de "meses"/
// "quincenas" — una racha de días real los habría desbloqueado en cuestión
// de días, contradiciendo su propia descripción. Se alinean con los mismos
// hitos de 7/30/100 días que ya usa la pantalla de Misiones.
export const BADGES: BadgeDefinition[] = [
  {
    id: 'primer_periodo',
    nombre: tr("Primer Paso"),
    getDescripcion: () => tr("Usaste Kiri hoy — tu racha empezó."),
    getCondicion: () => tr("1 día en racha"),
    minStreak: 1,
  },
  {
    id: 'dos_periodos',
    nombre: tr("Vas Bien"),
    getDescripcion: () => tr("3 días seguidos usando Kiri."),
    getCondicion: () => tr("3 días en racha"),
    minStreak: 3,
  },
  {
    id: 'racha_5',
    nombre: tr("Calentando Motores"),
    getDescripcion: () => tr("5 días seguidos: ya le estás cogiendo el ritmo."),
    getCondicion: () => tr("5 días en racha"),
    minStreak: 5,
  },
  {
    id: 'tres_periodos',
    nombre: tr("Racha de una Semana"),
    getDescripcion: () => tr("7 días consecutivos con tus finanzas en orden."),
    getCondicion: () => tr("7 días en racha"),
    minStreak: 7,
  },
  {
    id: 'racha_10',
    nombre: tr("Diez de Diez"),
    getDescripcion: () => tr("10 días sin fallarle a tu plata."),
    getCondicion: () => tr("10 días en racha"),
    minStreak: 10,
  },
  {
    id: 'cuatro_periodos',
    nombre: tr("Hábito Formado"),
    getDescripcion: () => tr("14 días sin romper la racha."),
    getCondicion: () => tr("14 días en racha"),
    minStreak: 14,
  },
  {
    id: 'racha_21',
    nombre: tr("Hábito de Hierro"),
    getDescripcion: () => tr("21 días: dicen que así se forma un hábito."),
    getCondicion: () => tr("21 días en racha"),
    minStreak: 21,
  },
  {
    id: 'seis_periodos',
    nombre: tr("Disciplina de Acero"),
    getDescripcion: () => tr("30 días seguidos. Tu jardín florece."),
    getCondicion: () => tr("30 días en racha"),
    minStreak: 30,
  },
  {
    id: 'racha_50',
    nombre: tr("Medio Centenar"),
    getDescripcion: () => tr("50 días seguidos. Ya es parte de tu vida."),
    getCondicion: () => tr("50 días en racha"),
    minStreak: 50,
  },
  {
    id: 'racha_60',
    nombre: tr("Dos Meses Firmes"),
    getDescripcion: () => tr("60 días: dos meses cuidando cada peso."),
    getCondicion: () => tr("60 días en racha"),
    minStreak: 60,
  },
  {
    id: 'doce_periodos',
    nombre: tr("Leyenda Financiera"),
    getDescripcion: () => tr("100 días. Eres un ejemplo."),
    getCondicion: () => tr("100 días en racha"),
    minStreak: 100,
  },
  {
    id: 'racha_150',
    nombre: tr("Imparable"),
    getDescripcion: () => tr("150 días. Nada te frena."),
    getCondicion: () => tr("150 días en racha"),
    minStreak: 150,
  },
  {
    id: 'racha_200',
    nombre: tr("Raíces Profundas"),
    getDescripcion: () => tr("200 días. Tu árbol tiene raíces de verdad."),
    getCondicion: () => tr("200 días en racha"),
    minStreak: 200,
  },
  {
    id: 'racha_365',
    nombre: tr("Un Año Contigo"),
    getDescripcion: () => tr("365 días seguidos. Un año entero cuidando tu plata."),
    getCondicion: () => tr("365 días en racha"),
    minStreak: 365,
  },
  {
    id: 'fin_semana_sin_gastos',
    nombre: tr("Fin de Semana Zen"),
    getDescripcion: () => tr("Un fin de semana sin gastos hormiga."),
    getCondicion: () => tr("Registrar un fin de semana sin gastos extra"),
    minStreak: 0,
  },
  {
    id: 'ahorro_completo',
    nombre: tr("Autopagarme Primero"),
    getDescripcion: () => tr("Registraste el ahorro sugerido completo."),
    getCondicion: () => tr("Ahorrar el monto sugerido del periodo"),
    minStreak: 0,
  },
  // ── Exclusivas de KIRI PRO ──
  {
    id: 'pro_jardin_dorado',
    nombre: tr("Jardín Dorado"),
    getDescripcion: () => tr("Eres KIRI PRO: tu jardín brilla en dorado."),
    getCondicion: () => tr("Tener KIRI PRO"),
    minStreak: 0,
    pro: true,
  },
  {
    id: 'pro_hogar_equipo',
    nombre: tr("Hogar en Equipo"),
    getDescripcion: () => tr("Crearon su primer presupuesto del hogar en pareja."),
    getCondicion: () => tr("Con KIRI PRO, crear una categoría del hogar"),
    minStreak: 0,
    pro: true,
  },
  {
    id: 'pro_estratega',
    nombre: tr("Estratega"),
    getDescripcion: () => tr("Guardaste tu primer escenario de proyección."),
    getCondicion: () => tr("Con KIRI PRO, guardar un escenario de Kiri Coach"),
    minStreak: 0,
    pro: true,
  },
  // ── Invita y gana (las entrega el backend: lib/referidos.ts) ──
  {
    id: 'ref_primer_brote',
    nombre: tr("Primer brote"),
    getDescripcion: () => tr("Tu primer amigo ya usa Kiri con tu enlace."),
    getCondicion: () => tr("1 amigo invitado que use Kiri"),
    minStreak: 0,
  },
  {
    id: 'ref_jardinero_social',
    nombre: tr("Jardinero social"),
    getDescripcion: () => tr("5 amigos usan Kiri gracias a ti."),
    getCondicion: () => tr("5 amigos invitados que usen Kiri"),
    minStreak: 0,
  },
  {
    id: 'ref_embajador',
    nombre: tr("Embajador Kiri"),
    getDescripcion: () => tr("10 amigos usan Kiri gracias a ti."),
    getCondicion: () => tr("10 amigos invitados que usen Kiri (2 con plan)"),
    minStreak: 0,
  },
  // ── Logros con la plata (las entrega el backend: lib/insignias.ts) ──
  { id: 'primer_sueldo', nombre: tr("Primer sueldo"), getDescripcion: () => tr("Registraste tu primer sueldo en la billetera."), getCondicion: () => tr("Registrar un sueldo"), minStreak: 0 },
  { id: 'todo_al_dia', nombre: tr("Todo al día"), getDescripcion: () => tr("Pagaste todas tus obligaciones del periodo."), getCondicion: () => tr("Quedar al día con todas las obligaciones de un periodo"), minStreak: 0 },
  { id: 'deuda_saldada', nombre: tr("Deuda saldada"), getDescripcion: () => tr("Terminaste de pagar una deuda."), getCondicion: () => tr("Saldar una deuda por completo"), minStreak: 0 },
  { id: 'cerca_completa', nombre: tr("Cerca completa"), getDescripcion: () => tr("Tu fondo de emergencia llegó al 100 %: los gastos hormiga ya no alcanzan tu árbol."), getCondicion: () => tr("Completar el fondo de emergencia"), minStreak: 0 },
  { id: 'plan_4_semanas', nombre: tr("Un mes en plan"), getDescripcion: () => tr("Lograste 4 semanas seguidas de tu plan semanal."), getCondicion: () => tr("4 semanas del plan logradas seguidas"), minStreak: 0 },
  { id: 'primera_meta', nombre: tr("Meta cumplida"), getDescripcion: () => tr("Llenaste un bolsillo de ahorro hasta su meta."), getCondicion: () => tr("Cumplir la meta de un bolsillo"), minStreak: 0 },
  { id: 'buen_vecino', nombre: tr("Buen vecino"), getDescripcion: () => tr("Regaste el árbol de tus amigos 7 días."), getCondicion: () => tr("Regar a un amigo en 7 días distintos"), minStreak: 0 },
  { id: 'arbol_grande', nombre: tr("Árbol grande"), getDescripcion: () => tr("Tu árbol llegó al nivel 5."), getCondicion: () => tr("Llevar el árbol al nivel 5"), minStreak: 0 },
  { id: 'primer_regalo', nombre: tr("Detallista"), getDescripcion: () => tr("Le regalaste un cofre a un amigo."), getCondicion: () => tr("Regalar un cofre"), minStreak: 0 },
  { id: 'semana_sin_hormigas', nombre: tr("Semana sin hormigas"), getDescripcion: () => tr("Lograste una semana del plan sin pasarte en gastos hormiga."), getCondicion: () => tr("Semana del plan lograda con gastos hormiga bajo el 15 % de lo planeado"), minStreak: 0 },
]

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface StreakData {
  streakActual: number
  streakMejor: number
  ultimoCheck: string | null
  badgesDesbloqueados: string[]
  /** Insignias que muestra en su tarjeta de Social (máximo 3, en orden) */
  enTarjeta: string[]
  /** Cuándo ganó cada insignia (las que están guardadas) */
  fechasInsignias: Record<string, string>
  xpFromMissions: number
  xpFromWatering: number
  /** XP del minijuego del árbol (frutos, sacudida, riego) */
  xpFromJardin: number
  /** XP acumulada por días de racha (no baja al perder la racha) */
  xpFromRacha: number
  /** Capullos que salvan la racha si un día no entras */
  capullos: EstadoCapullos
  loading: boolean
}

// Última racha conocida (por usuario): al volver al Jardín o a Misiones se
// muestra al instante y se refresca por detrás, sin pantalla de carga.
let cacheRacha: { userId: string; data: StreakData } | null = null
const SIN_CAPULLOS: EstadoCapullos = { porSemana: 0, semana: 0, ganados: 0, total: 0, ultimoUso: null }

type EstadoServidor = Awaited<ReturnType<typeof gamificationApi.getStatus>>['data']
function aDatos(result: NonNullable<EstadoServidor>): StreakData {
  return {
    streakActual: result.streak.actual,
    streakMejor: result.streak.mejor,
    ultimoCheck: result.streak.ultimoCheck,
    badgesDesbloqueados: (result.badges ?? []).map((b: Record<string, unknown>) => b.badgeId as string),
    enTarjeta: (result.badges ?? [])
      .filter((b: Record<string, unknown>) => typeof b.enTarjeta === "number")
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) => (a.enTarjeta as number) - (b.enTarjeta as number))
      .map((b: Record<string, unknown>) => b.badgeId as string),
    fechasInsignias: Object.fromEntries((result.badges ?? []).map((b: Record<string, unknown>) => [b.badgeId as string, b.unlockedAt as string])),
    xpFromMissions: result.xpFromMissions ?? 0,
    xpFromWatering: result.xpFromWatering ?? 0,
    xpFromJardin: result.xpFromJardin ?? 0,
    xpFromRacha: result.xpFromRacha ?? 0,
    capullos: result.capullos ?? SIN_CAPULLOS,
    loading: false,
  }
}

/** Trae la racha antes de que el usuario abra el Jardín (lo llama el layout). */
export async function precargarRacha(userId: string, forzar = false): Promise<void> {
  if (!forzar && cacheRacha?.userId === userId) return
  try {
    const { data: result } = await gamificationApi.getStatus()
    if (result) cacheRacha = { userId, data: aDatos(result) }
  } catch { /* se intentará al abrir la página */ }
}

export function useStreaks(incomeFrequency: IncomeFrequency = 'mensual') {
  const { user: authUser } = useAuth()
  const userId = authUser?.id ?? null

  const [data, setData] = useState<StreakData>(() => cacheRacha && cacheRacha.userId === userId ? cacheRacha.data : {
    streakActual: 0,
    streakMejor: 0,
    ultimoCheck: null,
    badgesDesbloqueados: [],
    enTarjeta: [],
    fechasInsignias: {},
    xpFromMissions: 0,
    xpFromWatering: 0,
    xpFromJardin: 0,
    xpFromRacha: 0,
    capullos: SIN_CAPULLOS,
    loading: true,
  })

  const periodDays = incomeFrequency === 'quincenal' ? 15 : 30

  const fetchStreaks = useCallback(async () => {
    if (!userId) { setData(prev => ({ ...prev, loading: false })); return }

    try {
      const { data: result } = await gamificationApi.getStatus()

      if (result) {
        const nuevos = aDatos(result)
        cacheRacha = { userId, data: nuevos }
        setData(nuevos)
      } else {
        setData(prev => ({ ...prev, loading: false }))
      }
    } catch {
      setData(prev => ({ ...prev, loading: false }))
    }
  }, [userId])

  useEffect(() => { fetchStreaks() }, [fetchStreaks])
  // Entrar a la app cuenta como día de racha (ver providers/RachaDiaria)
  useEffect(() => {
    const alActualizar = () => { fetchStreaks() }
    window.addEventListener("kiri:racha-actualizada", alActualizar)
    return () => window.removeEventListener("kiri:racha-actualizada", alActualizar)
  }, [fetchStreaks])

  // Ya no se rompe la racha desde aquí: entrar a la app registra el día en el
  // servidor (POST /gamification/checkin), que la reinicia en 1 si hubo un
  // hueco. Romperla aquí podía pisar ese check-in con un 0 si llegaba después.

  // ── Romper racha ──────────────────────────────────────────────────────────
  // OJO: no toca `ultimoCheck` — ni aquí ni en el backend (ver PATCH
  // /gamification/streak). Si lo estampara como "hoy", una acción real que el
  // usuario haga más tarde el mismo día no incrementaría la racha (el backend
  // la vería como "ya contada hoy") en vez de arrancar una racha nueva en 1.
  const breakStreak = useCallback(async () => {
    if (!userId) return
    await gamificationApi.updateStreak(0)
    setData(prev => ({ ...prev, streakActual: 0 }))
  }, [userId])

  // ── Desbloquear badge manual ──────────────────────────────────────────────
  const unlockBadge = useCallback(async (badgeId: string) => {
    if (!userId) return
    if (data.badgesDesbloqueados.includes(badgeId)) return
    await gamificationApi.unlockBadge(badgeId)
    setData(prev => ({
      ...prev,
      badgesDesbloqueados: [...prev.badgesDesbloqueados, badgeId],
    }))
  }, [userId, data.badgesDesbloqueados])

  // ── Insignias de la tarjeta de Social (hasta 3) ──────────────────────────
  const guardarTarjeta = useCallback(async (ids: string[]) => {
    const antes = data.enTarjeta
    setData(prev => ({ ...prev, enTarjeta: ids }))
    const { error } = await gamificationApi.insigniasTarjeta(ids)
    if (error) { setData(prev => ({ ...prev, enTarjeta: antes })); return error }
    if (cacheRacha && cacheRacha.userId === userId) cacheRacha = { userId, data: { ...cacheRacha.data, enTarjeta: ids } }
    return null
  }, [data.enTarjeta, userId])

  return {
    ...data,
    guardarTarjeta,
    periodDays,
    incomeFrequency,
    breakStreak,
    unlockBadge,
    refetch: fetchStreaks,
  }
}
