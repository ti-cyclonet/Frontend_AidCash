"use client"

import { useState, useEffect, useCallback } from "react"
import { gamificationApi } from "@/lib/api-client"
import { useAuth } from "@/lib/auth-context"
import { IncomeFrequency } from "@/lib/types"
import { tr } from "@/lib/i18n"

// ─── Definición de Insignias ──────────────────────────────────────────────────

export interface BadgeDefinition {
  id: string
  nombre: string
  getDescripcion: (freq: IncomeFrequency) => string
  icono: string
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
    icono: '🌱',
    getCondicion: () => tr("1 día en racha"),
    minStreak: 1,
  },
  {
    id: 'dos_periodos',
    nombre: tr("Vas Bien"),
    getDescripcion: () => tr("3 días seguidos usando Kiri."),
    icono: '🌿',
    getCondicion: () => tr("3 días en racha"),
    minStreak: 3,
  },
  {
    id: 'tres_periodos',
    nombre: tr("Racha de una Semana"),
    getDescripcion: () => tr("7 días consecutivos con tus finanzas en orden."),
    icono: '🌻',
    getCondicion: () => tr("7 días en racha"),
    minStreak: 7,
  },
  {
    id: 'cuatro_periodos',
    nombre: tr("Hábito Formado"),
    getDescripcion: () => tr("14 días sin romper la racha."),
    icono: '🌳',
    getCondicion: () => tr("14 días en racha"),
    minStreak: 14,
  },
  {
    id: 'seis_periodos',
    nombre: tr("Disciplina de Acero"),
    getDescripcion: () => tr("30 días seguidos. Tu jardín florece."),
    icono: '🏆',
    getCondicion: () => tr("30 días en racha"),
    minStreak: 30,
  },
  {
    id: 'doce_periodos',
    nombre: tr("Leyenda Financiera"),
    getDescripcion: () => tr("100 días. Eres un ejemplo."),
    icono: '👑',
    getCondicion: () => tr("100 días en racha"),
    minStreak: 100,
  },
  {
    id: 'fin_semana_sin_gastos',
    nombre: tr("Fin de Semana Zen"),
    getDescripcion: () => tr("Un fin de semana sin gastos hormiga."),
    icono: '🧘',
    getCondicion: () => tr("Registrar un fin de semana sin gastos extra"),
    minStreak: 0,
  },
  {
    id: 'ahorro_completo',
    nombre: tr("Autopagarme Primero"),
    getDescripcion: () => tr("Registraste el ahorro sugerido completo."),
    icono: '💰',
    getCondicion: () => tr("Ahorrar el monto sugerido del periodo"),
    minStreak: 0,
  },
  // ── Exclusivas de KIRI PRO ──
  {
    id: 'pro_jardin_dorado',
    nombre: tr("Jardín Dorado"),
    getDescripcion: () => tr("Eres KIRI PRO: tu jardín brilla en dorado."),
    icono: '🌟',
    getCondicion: () => tr("Tener KIRI PRO"),
    minStreak: 0,
    pro: true,
  },
  {
    id: 'pro_hogar_equipo',
    nombre: tr("Hogar en Equipo"),
    getDescripcion: () => tr("Crearon su primer presupuesto del hogar en pareja."),
    icono: '💞',
    getCondicion: () => tr("Con KIRI PRO, crear una categoría del hogar"),
    minStreak: 0,
    pro: true,
  },
  {
    id: 'pro_estratega',
    nombre: tr("Estratega"),
    getDescripcion: () => tr("Guardaste tu primer escenario de proyección."),
    icono: '♟️',
    getCondicion: () => tr("Con KIRI PRO, guardar un escenario de Kiri Coach"),
    minStreak: 0,
    pro: true,
  },
  // ── Invita y gana (las entrega el backend: lib/referidos.ts) ──
  {
    id: 'ref_primer_brote',
    nombre: tr("Primer brote"),
    getDescripcion: () => tr("Tu primer amigo ya usa Kiri con tu enlace."),
    icono: '🌱',
    getCondicion: () => tr("1 amigo invitado que use Kiri"),
    minStreak: 0,
  },
  {
    id: 'ref_jardinero_social',
    nombre: tr("Jardinero social"),
    getDescripcion: () => tr("5 amigos usan Kiri gracias a ti."),
    icono: '🌳',
    getCondicion: () => tr("5 amigos invitados que usen Kiri"),
    minStreak: 0,
  },
  {
    id: 'ref_embajador',
    nombre: tr("Embajador Kiri"),
    getDescripcion: () => tr("10 amigos usan Kiri gracias a ti."),
    icono: '👑',
    getCondicion: () => tr("10 amigos invitados que usen Kiri (2 con plan)"),
    minStreak: 0,
  },
]

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface StreakData {
  streakActual: number
  streakMejor: number
  ultimoCheck: string | null
  badgesDesbloqueados: string[]
  xpFromMissions: number
  xpFromWatering: number
  /** XP del minijuego del árbol (frutos, sacudida, riego) */
  xpFromJardin: number
  /** XP acumulada por días de racha (no baja al perder la racha) */
  xpFromRacha: number
  loading: boolean
}

export function useStreaks(incomeFrequency: IncomeFrequency = 'mensual') {
  const { user: authUser } = useAuth()
  const userId = authUser?.id ?? null

  const [data, setData] = useState<StreakData>({
    streakActual: 0,
    streakMejor: 0,
    ultimoCheck: null,
    badgesDesbloqueados: [],
    xpFromMissions: 0,
    xpFromWatering: 0,
    xpFromJardin: 0,
    xpFromRacha: 0,
    loading: true,
  })

  const periodDays = incomeFrequency === 'quincenal' ? 15 : 30

  const fetchStreaks = useCallback(async () => {
    if (!userId) { setData(prev => ({ ...prev, loading: false })); return }

    try {
      const { data: result } = await gamificationApi.getStatus()

      if (result) {
        setData({
          streakActual: result.streak.actual,
          streakMejor: result.streak.mejor,
          ultimoCheck: result.streak.ultimoCheck,
          badgesDesbloqueados: (result.badges ?? []).map((b: Record<string, unknown>) => b.badgeId as string),
          xpFromMissions: result.xpFromMissions ?? 0,
          xpFromWatering: result.xpFromWatering ?? 0,
          xpFromJardin: result.xpFromJardin ?? 0,
          xpFromRacha: result.xpFromRacha ?? 0,
          loading: false,
        })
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

  return {
    ...data,
    periodDays,
    incomeFrequency,
    breakStreak,
    unlockBadge,
    refetch: fetchStreaks,
  }
}
