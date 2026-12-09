"use client"

import { useState, useEffect, useCallback } from "react"
import { missionsApi } from "@/lib/api-client"
import { useAuth } from "@/lib/auth-context"
import type { Mission, RewardResult } from "@/lib/types"

export interface MissionsState {
  daily: Mission[]
  weekly: Mission | null
  /** Las de la semana: racha perfecta, regalar un cofre, conexión nueva */
  semanales: Mission[]
  onboarding: Mission[]
  loading: boolean
}

export function useMissions() {
  const { user: authUser } = useAuth()
  const userId = authUser?.id ?? null

  const [data, setData] = useState<MissionsState>({ daily: [], weekly: null, semanales: [], onboarding: [], loading: true })

  const fetchMissions = useCallback(async () => {
    if (!userId) { setData(prev => ({ ...prev, loading: false })); return }
    try {
      const { data: result } = await missionsApi.getMissions()
      if (result) {
        setData({
          daily: result.daily, weekly: result.weekly,
          semanales: result.semanales ?? (result.weekly ? [result.weekly] : []),
          onboarding: result.onboarding, loading: false,
        })
      } else {
        setData(prev => ({ ...prev, loading: false }))
      }
    } catch {
      setData(prev => ({ ...prev, loading: false }))
    }
  }, [userId])

  useEffect(() => { fetchMissions() }, [fetchMissions])

  /** Reclama una misión. La recompensa la decide siempre el backend. */
  const claim = useCallback(async (missionKey: string): Promise<RewardResult | null> => {
    const { data: result, error } = await missionsApi.claim(missionKey)
    if (error || !result) return null
    const marcar = (l: Mission[]) => l.map(m => m.key === missionKey ? { ...m, claimed: true } : m)
    setData(prev => ({
      ...prev,
      daily: marcar(prev.daily),
      weekly: prev.weekly?.key === missionKey ? { ...prev.weekly, claimed: true } : prev.weekly,
      semanales: marcar(prev.semanales),
      onboarding: marcar(prev.onboarding),
    }))
    return result.reward
  }, [])

  return { ...data, claim, refetch: fetchMissions }
}
