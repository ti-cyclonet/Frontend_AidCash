"use client"

import { useState, useRef, useEffect } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Moon, Sun, Lock, LogOut, ChevronRight, Mail, Camera, Pencil, Globe, Timer, HelpCircle, BookOpen, MessageCircle, Sparkles, Crown, Image as ImageIcon, X, Bell, ShieldCheck, Flame, TreeDeciduous, Coins, Sprout, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useStreaks } from "@/hooks/use-streaks"
import { calculateGardenXP, nivelDelArbol } from "@/lib/garden-xp"
import { Segmentado } from "@/components/formularios/Campos"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { useAppContext } from "@/lib/app-context"
import { useAuth } from "@/lib/auth-context"
import { usePlan } from "@/lib/plan-context"
import { api, userApi, supportApi, gamificationApi } from "@/lib/api-client"
import { prepararFotoPerfil, resizeImageToDataUrl } from "@/lib/avatar-upload"
import { activarNotificaciones, enviarPrueba, estadoPush, registrarDispositivo, type EstadoPush } from "@/lib/push-client"
import { tr } from "@/lib/i18n"

// Directo a la sección de preguntas frecuentes de Kiri en la landing
const FAQ_URL = "https://www.cyclonet.com.co/kiri-finance/#faq"

import { EliminarCuenta } from "@/components/perfil/EliminarCuenta"

export default function PerfilPage() {
  const router = useRouter()
  const { user, setUser, isDarkMode, setIsDarkMode, inactivityTimeout, setInactivityTimeout, idioma, setIdioma, incomeFrequency } = useAppContext()
  const { signOut, user: authUser } = useAuth()
  const { plan } = usePlan()
  const displayEmail = authUser?.correo ?? user.correo
  const tier = plan?.tier ?? (/pro|cyclon/i.test(plan?.planName ?? "") ? "PRO" : /plus/i.test(plan?.planName ?? "") ? "PLUS" : "FREE")
  const diasPrueba = (plan?.fuente === "prueba" || plan?.fuente === "sin_conexion") && plan.pruebaHasta
    ? Math.max(0, Math.ceil((new Date(plan.pruebaHasta).getTime() - Date.now()) / 86_400_000))
    : null
  const detallePlan = diasPrueba !== null
    ? tr("Días gratis · {0}", [diasPrueba <= 1 ? tr("terminan hoy") : tr("te quedan {0} días", [diasPrueba])])
    : tier === "PRO" ? tr("Registros sin límite, hogar y más IA")
      : tier === "PLUS" ? tr("Más espacio, PDF, préstamos y más IA")
      : plan?.acceso === "prueba" ? tr("Prueba gratis · te quedan {0} días", [plan.pruebaBasico?.diasRestantes ?? 0])
      : plan?.acceso === "vencido" ? tr("Terminó tu prueba · elige tu plan")
      : tr("Tu quincena en orden · mira lo que desbloqueas")

  const handleLogout = async () => {
    await signOut()
    router.replace("/login")
  }

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({ nombre: user.nombre, correo: user.correo, username: user.username, avatarUrl: user.avatarUrl, firstName: '', secondName: '', firstSurname: '', secondSurname: '' })
  const [avatarChanged, setAvatarChanged] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [isPasswordOpen, setIsPasswordOpen] = useState(false)
  const [isSupportOpen, setIsSupportOpen] = useState(false)
  const handleOpenGuia = () => router.push("/guia-kiri")

  // Notificaciones del celular
  const [pushEstado, setPushEstado] = useState<EstadoPush | null>(null)
  const [pushMsg, setPushMsg] = useState<string | null>(null)
  useEffect(() => { setPushEstado(estadoPush()) }, [])
  const activarPush = async () => {
    const e = await activarNotificaciones()
    setPushEstado(e)
    setPushMsg(e === "activas" ? tr("¡Listo! Toca Probar para recibir una notificación de prueba.") : e === "bloqueadas" ? tr("El navegador las bloqueó. Actívalas en los ajustes del sitio.") : null)
  }
  const probarPush = async () => {
    setPushMsg("Enviando…")
    await registrarDispositivo().catch(() => false)
    const n = await enviarPrueba()
    setPushMsg(n > 0 ? tr("Enviada a {0} dispositivo{1}. Debería aparecer en tu barra de notificaciones.", [n, n === 1 ? "" : "s"]) : tr("Este dispositivo no quedó registrado. Toca Activar de nuevo."))
  }
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = "" // permite volver a elegir el mismo archivo si falla
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setAvatarError(tr("Selecciona un archivo de imagen."))
      return
    }
    setAvatarError(null)
    const { url, preview, error } = await prepararFotoPerfil(file)
    if (preview) setEditForm(f => ({ ...f, avatarUrl: preview }))
    if (error || !url) { setAvatarError(error || tr("No se pudo subir la foto. Intenta con otra.")); return }
    setEditForm(f => ({ ...f, avatarUrl: url }))
    setAvatarChanged(true)
  }

  const handleSaveProfile = async () => {
    // Build concatenated nombre for Kiri DB
    const limpio = (v: string) => v.replace(/\s+/g, ' ').trim()
    const partes = {
      primerNombre: limpio(editForm.firstName), segundoNombre: limpio(editForm.secondName),
      primerApellido: limpio(editForm.firstSurname), segundoApellido: limpio(editForm.secondSurname),
    }
    const fullName = [partes.primerNombre, partes.segundoNombre, partes.primerApellido, partes.segundoApellido].filter(Boolean).join(' ')
    const updatedForm = { ...editForm, nombre: fullName, ...partes }
    setUsernameError(null)

    // Send extra fields to backend (which syncs con Authoriza) — el avatar solo
    // se reenvía si cambió, para no resubir la foto entera en cada edición.
    const { error } = await userApi.updateProfile({
      nombre: fullName,
      username: editForm.username,
      ...(avatarChanged ? { avatarUrl: editForm.avatarUrl } : {}),
      firstName: partes.primerNombre,
      secondName: partes.segundoNombre,
      firstSurname: partes.primerApellido,
      secondSurname: partes.segundoApellido,
    })

    if (error) {
      setUsernameError(error)
      return
    }

    setUser(updatedForm)
    setAvatarChanged(false)
    setIsEditOpen(false)
  }

  const handleOpenEdit = () => {
    const fullName = user.nombre || authUser?.nombre || ""
    const parts = fullName.trim().split(' ')
    setEditForm({
      nombre: fullName,
      correo: user.correo || displayEmail || "",
      username: user.username,
      avatarUrl: user.avatarUrl,
      // Las partes guardadas (el backend las trae de Kiri o de Authoriza).
      // Solo si no hay, la suposición a partir del nombre completo.
      ...(user.primerNombre ? {
        firstName: user.primerNombre, secondName: user.segundoNombre ?? '',
        firstSurname: user.primerApellido ?? '', secondSurname: user.segundoApellido ?? '',
      } : {
        firstName: parts[0] || '',
        secondName: parts.length >= 4 ? parts.slice(1, parts.length - 2).join(' ') : '',
        firstSurname: parts.length >= 3 ? parts[parts.length - 2] : (parts[1] || ''),
        secondSurname: parts.length >= 3 ? parts[parts.length - 1] : '',
      }),
    })
    setAvatarChanged(false)
    setAvatarError(null)
    setUsernameError(null)
    setIsEditOpen(true)
  }

  const initials = user.nombre.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()

  // Lo que el árbol lleva de ti: racha, nivel e insignias (mismo cálculo que /jardin)
  const { streakActual, streakMejor, badgesDesbloqueados, xpFromMissions, xpFromWatering, xpFromJardin, xpFromRacha, loading: cargandoArbol } = useStreaks(incomeFrequency)
  const nivel = nivelDelArbol(calculateGardenXP(xpFromRacha, badgesDesbloqueados.length, xpFromMissions, xpFromWatering, xpFromJardin))
  const [monedas, setMonedas] = useState<number | null>(null)
  useEffect(() => { gamificationApi.tienda().then(({ data }) => { if (data) setMonedas(data.monedas) }) }, [])
  const reducir = useReducedMotion()
  const aparece = (i: number) => reducir ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] as const } }

  const estiloPlan = tier === "PRO"
    ? { tarjeta: "from-amber-400/25 via-amber-300/10 to-transparent border-amber-400/30", icono: "bg-gradient-to-br from-amber-400 to-orange-500 text-white", pastilla: "bg-amber-400/90 text-amber-950" }
    : tier === "PLUS"
      ? { tarjeta: "from-violet-500/20 via-violet-400/10 to-transparent border-violet-400/30", icono: "bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white", pastilla: "bg-violet-500/90 text-white" }
      : { tarjeta: "from-kiri-emerald/20 via-kiri-emerald/5 to-transparent border-kiri-emerald/25", icono: "bg-gradient-to-br from-kiri-emerald to-kiri-forest text-white", pastilla: "bg-white/90 text-kiri-forest" }

  return (
    <div className="space-y-5 pb-4">
      {/* Tarjeta de la persona: foto, nombre, plan y lo que lleva su árbol */}
      <motion.section {...aparece(0)} className="relative overflow-hidden rounded-[28px] text-white shadow-xl shadow-kiri-forest/20"
        /* el degradado va en línea: no depende de clases generadas (con CSS viejo en caché se veía casi blanco) */
        style={{ background: "linear-gradient(135deg, #1B4332 0%, #1f5a40 55%, #0f2b20 100%)" }}>
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-emerald-300/15 blur-2xl" />
        <span aria-hidden className="pointer-events-none absolute -left-8 bottom-0 h-28 w-28 rounded-full bg-amber-200/10 blur-2xl" />
        <motion.span aria-hidden className="pointer-events-none absolute right-6 top-16 text-emerald-200/20"
          animate={reducir ? undefined : { rotate: [0, 8, 0], y: [0, -4, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
          <Sprout className="h-16 w-16" />
        </motion.span>

        <div className="relative p-5 pb-4">
          <div className="flex items-start gap-4">
            <button type="button" onClick={handleOpenEdit} className="relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60" aria-label={tr("Cambiar foto")}>
              <Avatar className="h-20 w-20 ring-4 ring-white/15">
                <AvatarImage src={user.avatarUrl} />
                <AvatarFallback className="bg-white/15 text-white font-black text-2xl">{initials}</AvatarFallback>
              </Avatar>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-kiri-forest shadow-md">
                <Camera className="h-3.5 w-3.5" />
              </span>
            </button>
            <div className="min-w-0 flex-1 pt-1">
              <h1 className="text-lg font-black leading-tight line-clamp-2 break-words">{user.nombre || tr("Perfil")}</h1>
              {user.username && <p className="text-[13px] font-semibold text-emerald-100/80 truncate">@{user.username}</p>}
              <p className="text-[11px] text-white/55 truncate">{displayEmail}</p>
              <span className={cn("mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black tracking-wide", estiloPlan.pastilla)}>
                {tier === "FREE" ? <Sparkles className="h-3 w-3" /> : <Crown className="h-3 w-3" />}
                {plan?.planName || tr("KIRI BÁSICO")}
              </span>
            </div>
            <button type="button" onClick={handleOpenEdit} aria-label={tr("Editar Perfil")}
              className="shrink-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors">
              <Pencil className="h-4 w-4" />
            </button>
          </div>

          {/* Racha, árbol y monedas: cada uno lleva a su pantalla */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <DatoArbol href="/racha" icono={Flame} color="text-orange-300" valor={cargandoArbol ? "…" : String(streakActual)}
              etiqueta={streakActual === 1 ? tr("día de racha") : tr("días de racha")} detalle={tr("Mejor: {0}", [streakMejor])} />
            <DatoArbol href="/jardin" icono={TreeDeciduous} color="text-emerald-300" valor={cargandoArbol ? "…" : tr("Nivel {0}", [nivel.nivel])}
              etiqueta={tr(nivel.nombre)} detalle={nivel.siguiente ? tr("{0}% del nivel", [nivel.progreso.pct]) : tr("Nivel máximo")} progreso={nivel.progreso.pct} />
            <DatoArbol href="/jardin" icono={Coins} color="text-amber-300" valor={monedas === null ? "…" : monedas.toLocaleString("es-CO")}
              etiqueta={tr("monedas")} detalle={tr("{0} insignias", [badgesDesbloqueados.length])} />
          </div>
        </div>
      </motion.section>

      {/* Mi plan */}
      <motion.div {...aparece(1)}>
        <Grupo titulo={tr("Mi Plan")}>
          <button onClick={() => router.push("/mi-plan")}
            className={cn("relative w-full overflow-hidden flex items-center gap-3 p-4 text-left bg-gradient-to-r border-b transition-colors hover:bg-muted/30", estiloPlan.tarjeta)}>
            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-md", estiloPlan.icono)}>
              {tier === "FREE" ? <Sparkles className="h-5 w-5" /> : <Crown className="h-5 w-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-black">{plan?.planName || tr("KIRI BÁSICO")}</span>
              <span className="block text-[11px] text-muted-foreground leading-snug">{detallePlan}</span>
            </span>
            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black", tier !== "PRO" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
              {tier !== "PRO" ? tr("Mejorar") : tr("Ver")}
            </span>
          </button>
          {/* Movimientos del banco por correo (reemplaza la conexión con Belvo) */}
          <Fila onClick={() => router.push("/movimientos")} icono={tier === "PRO" ? Mail : Lock}
            color={tier === "PRO" ? "bg-kiri-emerald/10 text-kiri-emerald" : "bg-muted text-muted-foreground"}
            titulo={<>{tr("Movimientos automáticos")}<span className="ml-1.5 text-[8px] font-black text-amber-700 dark:text-amber-300 bg-amber-400/25 px-1.5 py-0.5 rounded align-middle">{tr("PRO")}</span></>}
            detalle={tr("Las alertas de tu banco se anotan solas en Kiri.")} />
        </Grupo>
      </motion.div>

      {/* Aplicación */}
      <motion.div {...aparece(2)}>
        <Grupo titulo={tr("Aplicación")}>
          <Fila icono={isDarkMode ? Moon : Sun} color="bg-cyclon-sky/10 text-cyclon-sky" titulo={tr("Tema")}
            derecha={<Segmentado className="w-[150px]" valor={isDarkMode ? "oscuro" : "claro"} onChange={v => setIsDarkMode(v === "oscuro")}
              opciones={[{ v: "claro", t: tr("Claro"), icono: Sun }, { v: "oscuro", t: tr("Oscuro"), icono: Moon }]} />} />
          <Fila icono={Globe} color="bg-kiri-emerald/10 text-kiri-emerald" titulo={tr("Idioma")}
            derecha={<Segmentado className="w-[150px]" valor={idioma} onChange={v => setIdioma(v)}
              opciones={[{ v: "es", t: "Español" }, { v: "en", t: "English" }]} />} />
          <Fila icono={Timer} color="bg-cyclon-pink/10 text-cyclon-pink" titulo={tr("Tiempo de inactividad")} detalle={tr("Kiri se bloquea si no la usas")}
            derecha={
              <Select value={inactivityTimeout} onValueChange={(v) => setInactivityTimeout(v as "2" | "5" | "10" | "never")}>
                <SelectTrigger className="w-[100px] h-9 border-none bg-muted/50 font-bold rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">{tr("2 min")}</SelectItem>
                  <SelectItem value="5">{tr("5 min")}</SelectItem>
                  <SelectItem value="10">{tr("10 min")}</SelectItem>
                  <SelectItem value="never">{tr("Nunca")}</SelectItem>
                </SelectContent>
              </Select>
            } />
          {/* Notificaciones del celular (barra de estado) */}
          <div>
            <Fila icono={Bell} color={pushEstado === "activas" ? "bg-kiri-emerald/15 text-kiri-emerald" : "bg-muted text-muted-foreground"} titulo={tr("Notificaciones del celular")}
              detalle={<span className={cn(pushEstado === "activas" && "text-kiri-emerald font-semibold")}>
                {pushEstado === "activas" ? tr("Activadas en este dispositivo")
                  : pushEstado === "bloqueadas" ? tr("Bloqueadas: actívalas en los ajustes del navegador")
                  : pushEstado === "instalar-ios" ? tr("En iPhone: instala Kiri (Compartir → Agregar a inicio)")
                  : pushEstado === "no-soportado" ? tr("Este navegador no las soporta")
                  : tr("Sin activar")}
              </span>}
              derecha={pushEstado === "activas" ? (
                <Button size="sm" variant="outline" className="rounded-xl h-8 text-xs" onClick={probarPush}>{tr("Probar")}</Button>
              ) : pushEstado === "sin-activar" ? (
                <Button size="sm" className="rounded-xl h-8 text-xs bg-kiri-emerald hover:bg-kiri-emerald/90 text-white" onClick={activarPush}>{tr("Activar")}</Button>
              ) : null} />
            <AnimatePresence>
              {pushMsg && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className="text-[11px] text-muted-foreground px-4 pb-3 pl-[60px] -mt-1">{pushMsg}</motion.p>
              )}
            </AnimatePresence>
          </div>
        </Grupo>
      </motion.div>

      {/* Seguridad */}
      <motion.div {...aparece(3)}>
        <Grupo titulo={tr("Seguridad")}>
          <Fila onClick={() => setIsPasswordOpen(true)} icono={Lock} color="bg-cyclon-pink/15 text-cyclon-pink" titulo={tr("Cambiar Contraseña")} />
        </Grupo>
      </motion.div>

      {/* Ayuda: cuatro mosaicos */}
      <motion.div {...aparece(4)} className="space-y-2">
        <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-wider ml-1">{tr("Ayuda")}</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <Mosaico onClick={handleOpenGuia} icono={BookOpen} color="from-kiri-emerald/15 text-kiri-emerald" titulo={tr("Guía Kiri")} detalle={tr("Descubre cómo funciona cada módulo")} />
          <Mosaico onClick={() => setIsSupportOpen(true)} icono={MessageCircle} color="from-sky-500/15 text-sky-500" titulo={tr("Soporte")} detalle={tr("¿Necesitas ayuda? Escríbenos")} />
          <Mosaico href={FAQ_URL} externo icono={HelpCircle} color="from-violet-500/15 text-violet-500" titulo={tr("Preguntas frecuentes")} detalle={tr("Resuelve tus dudas")} />
          <Mosaico href="/legal/terminos" icono={ShieldCheck} color="from-amber-500/15 text-amber-600 dark:text-amber-400" titulo={tr("Términos y privacidad")} detalle={tr("Términos y Condiciones y tratamiento de tus datos")} />
        </div>
      </motion.div>

      <motion.div {...aparece(5)} className="space-y-4 pt-1">
        <button type="button" onClick={handleLogout}
          className="w-full h-12 rounded-2xl border-2 border-destructive/25 bg-destructive/5 text-destructive font-bold flex items-center justify-center gap-2 hover:bg-destructive/10 transition-colors">
          <LogOut className="h-4 w-4" />{tr("Cerrar Sesión")}
        </button>
        <EliminarCuenta onEliminada={handleLogout} />
        <p className="text-center text-[10px] text-muted-foreground font-medium uppercase tracking-tighter">{tr("Kiri Finance v1.0.0")}</p>
      </motion.div>

      {/* Edit Profile Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent >
          <DialogHeader>
            <DialogTitle>{tr("Editar Perfil")}</DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Avatar picker */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <Avatar className="h-24 w-24 border-4 border-cyclon-lavender/20">
                  <AvatarImage src={editForm.avatarUrl} />
                  <AvatarFallback className="bg-cyclon-lavender/10 text-cyclon-lavender font-bold text-2xl">
                    {editForm.nombre.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 h-8 w-8 bg-cyclon-lavender rounded-full flex items-center justify-center shadow-lg"
                >
                  <Camera className="h-4 w-4 text-white" />
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <p className="text-xs text-muted-foreground">{tr("Toca el ícono para cambiar la foto")}</p>
              {avatarError && <p className="text-xs text-destructive font-medium">{avatarError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{tr("Primer Nombre *")}</Label>
                <Input
                  value={editForm.firstName}
                  onChange={e => setEditForm(f => ({ ...f, firstName: e.target.value }))}
                  placeholder={tr("Primer nombre")}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tr("Segundo Nombre")}</Label>
                <Input
                  value={editForm.secondName}
                  onChange={e => setEditForm(f => ({ ...f, secondName: e.target.value }))}
                  placeholder={tr("Segundo nombre")}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{tr("Primer Apellido *")}</Label>
                <Input
                  value={editForm.firstSurname}
                  onChange={e => setEditForm(f => ({ ...f, firstSurname: e.target.value }))}
                  placeholder={tr("Primer apellido")}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{tr("Segundo Apellido")}</Label>
                <Input
                  value={editForm.secondSurname}
                  onChange={e => setEditForm(f => ({ ...f, secondSurname: e.target.value }))}
                  placeholder={tr("Segundo apellido")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">{tr("Correo")}</Label>
              <Input
                type="email"
                value={editForm.correo}
                readOnly
                disabled
                className="bg-muted/50"
              />
              <p className="text-[10px] text-muted-foreground">{tr("Es tu correo para iniciar sesión; no se cambia desde aquí.")}</p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">{tr("Nombre de usuario")}</Label>
              <Input
                value={editForm.username}
                onChange={e => setEditForm(f => ({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') }))}
                placeholder="tu_usuario"
              />
              <p className="text-[10px] text-muted-foreground">{tr("Así te encuentran tus amigos en Social — @{0}", [editForm.username || tr("usuario")])}</p>
              {usernameError && <p className="text-[10px] text-destructive">{usernameError}</p>}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setIsEditOpen(false)}>{tr("Cancelar")}</Button>
            <Button
              onClick={handleSaveProfile}
              disabled={!editForm.firstName.trim() || !editForm.firstSurname.trim()}
              className="bg-cyclon-lavender text-white font-bold rounded-xl px-8"
            >{tr("Guardar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Password Modal */}
      <ChangePasswordDialog open={isPasswordOpen} onOpenChange={setIsPasswordOpen} />

      {/* Support Modal */}
      <SupportModal open={isSupportOpen} onOpenChange={setIsSupportOpen} />
    </div>
  )
}

// ─── Support Modal ─────────────────────────────────────────────────────────

const SUPPORT_MAX_IMAGES = 3

function SupportModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [titulo, setTitulo] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [imagenes, setImagenes] = useState<string[]>([])
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    setTitulo("")
    setDescripcion("")
    setImagenes([])
    setError("")
    setSuccess(false)
  }

  const handleClose = (v: boolean) => {
    if (!v) reset()
    onOpenChange(v)
  }

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ""
    if (files.length === 0) return
    const remaining = SUPPORT_MAX_IMAGES - imagenes.length
    if (remaining <= 0) return
    const toAdd = files.slice(0, remaining)
    try {
      const resized = await Promise.all(toAdd.map(f => resizeImageToDataUrl(f, 1024, 0.85)))
      setImagenes(prev => [...prev, ...resized])
      setError("")
    } catch {
      setError(tr("No se pudo procesar una de las imágenes."))
    }
  }

  const removeImage = (i: number) => setImagenes(prev => prev.filter((_, idx) => idx !== i))

  const handleSubmit = async () => {
    setError("")
    if (!titulo.trim() || !descripcion.trim()) {
      setError(tr("Completa el título y la descripción."))
      return
    }

    setLoading(true)
    const { error: apiError } = await supportApi.create({
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      imagenesBase64: imagenes.length > 0 ? imagenes : undefined,
    })
    setLoading(false)

    if (apiError) {
      setError(apiError)
      return
    }

    setSuccess(true)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("Soporte")}</DialogTitle>
        </DialogHeader>

        {success ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto">
              <MessageCircle className="h-5 w-5 text-green-600" />
            </div>
            <p className="text-sm font-medium">{tr("¡Listo! Ya recibimos tu mensaje.")}</p>
            <Button onClick={() => handleClose(false)} className="mt-2">{tr("Cerrar")}</Button>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{tr("Título")}</Label>
                <Input
                  value={titulo}
                  onChange={e => setTitulo(e.target.value)}
                  placeholder={tr("Resume tu problema o pregunta")}
                  maxLength={150}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("Descripción")}</Label>
                <Textarea
                  value={descripcion}
                  onChange={e => setDescripcion(e.target.value)}
                  placeholder={tr("Cuéntanos con detalle qué pasó")}
                  rows={4}
                  maxLength={5000}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("Imágenes (opcional, hasta {0})", [SUPPORT_MAX_IMAGES])}</Label>
                <div className="flex flex-wrap gap-2">
                  {imagenes.map((img, i) => (
                    <div key={i} className="relative w-fit">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt={tr("Adjunto {0}", [i + 1])} className="h-24 w-24 rounded-lg border border-border object-cover" />
                      <button
                        onClick={() => removeImage(i)}
                        className="absolute -top-2 -right-2 h-6 w-6 bg-destructive rounded-full flex items-center justify-center shadow-lg"
                      >
                        <X className="h-3.5 w-3.5 text-white" />
                      </button>
                    </div>
                  ))}
                  {imagenes.length < SUPPORT_MAX_IMAGES && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 h-24 w-24 flex-col"
                    >
                      <ImageIcon className="h-5 w-5" />
                      <span className="text-[10px]">{tr("Agregar")}</span>
                    </Button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageChange}
                />
              </div>
              {error && (
                <p className="text-sm text-red-500 bg-red-50 dark:bg-red-950/30 rounded-lg p-2">{error}</p>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => handleClose(false)}>{tr("Cancelar")}</Button>
              <Button
                onClick={handleSubmit}
                disabled={loading || !titulo.trim() || !descripcion.trim()}
                className="bg-cyclon-lavender text-white font-bold rounded-xl px-8"
              >
                {loading ? "Enviando..." : tr("Enviar")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ─── Change Password Dialog ───────────────────────────────────────────────────

function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  const reset = () => {
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setError("")
    setSuccess(false)
  }

  const handleClose = (v: boolean) => {
    if (!v) reset()
    onOpenChange(v)
  }

  const handleSubmit = async () => {
    setError("")

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(tr("Completa todos los campos."))
      return
    }
    if (newPassword.length < 6) {
      setError(tr("La nueva contraseña debe tener al menos 6 caracteres."))
      return
    }
    if (newPassword !== confirmPassword) {
      setError(tr("Las contraseñas no coinciden."))
      return
    }

    setLoading(true)
    const { error: apiError } = await api<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    })
    setLoading(false)

    if (apiError) {
      setError(apiError)
      return
    }

    setSuccess(true)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("Cambiar Contraseña")}</DialogTitle>
        </DialogHeader>

        {success ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto">
              <Lock className="h-5 w-5 text-green-600" />
            </div>
            <p className="text-sm font-medium">{tr("Contraseña actualizada exitosamente")}</p>
            <Button onClick={() => handleClose(false)} className="mt-2">{tr("Cerrar")}</Button>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{tr("Contraseña actual")}</Label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("Nueva contraseña")}</Label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder={tr("Mínimo 6 caracteres")}
                />
              </div>
              <div className="space-y-2">
                <Label>{tr("Confirmar nueva contraseña")}</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder={tr("Repite la nueva contraseña")}
                />
              </div>
              {error && (
                <p className="text-sm text-red-500 bg-red-50 dark:bg-red-950/30 rounded-lg p-2">{error}</p>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => handleClose(false)}>{tr("Cancelar")}</Button>
              <Button
                onClick={handleSubmit}
                disabled={loading}
                className="bg-cyclon-lavender text-white font-bold rounded-xl px-8"
              >
                {loading ? "Guardando..." : tr("Cambiar contraseña")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ─── Piezas del perfil ─────────────────────────────────────────────────────

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-black text-muted-foreground uppercase tracking-wider ml-1">{titulo}</h3>
      <div className="overflow-hidden rounded-3xl bg-card shadow-sm divide-y divide-border">{children}</div>
    </section>
  )
}

/** Una fila de ajustes: ícono de color, título y detalle; a la derecha un control o una flecha si se puede tocar. */
function Fila({ icono: Icono, color, titulo, detalle, derecha, onClick }: {
  icono: LucideIcon; color: string; titulo: React.ReactNode; detalle?: React.ReactNode; derecha?: React.ReactNode; onClick?: () => void
}) {
  const cuerpo = (
    <>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", color)}><Icono className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight">{titulo}</span>
        {detalle && <span className="block text-[11px] text-muted-foreground leading-snug mt-0.5">{detalle}</span>}
      </span>
      {derecha !== undefined ? <span className="shrink-0">{derecha}</span> : onClick ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /> : null}
    </>
  )
  return onClick
    ? <button type="button" onClick={onClick} className="w-full flex items-center gap-3 p-4 text-left hover:bg-muted/30 transition-colors">{cuerpo}</button>
    : <div className="flex items-center gap-3 p-4">{cuerpo}</div>
}

function Mosaico({ icono: Icono, color, titulo, detalle, onClick, href, externo }: {
  icono: LucideIcon; color: string; titulo: string; detalle: string; onClick?: () => void; href?: string; externo?: boolean
}) {
  const clase = cn("group relative flex flex-col items-start gap-2 overflow-hidden rounded-3xl bg-card bg-gradient-to-br to-transparent p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 active:scale-[0.98]", color)
  const cuerpo = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-card/80 shadow-sm"><Icono className="h-4 w-4" /></span>
      <span className="block text-[13px] font-bold leading-tight text-foreground">{titulo}</span>
      <span className="block text-[10.5px] leading-snug text-muted-foreground line-clamp-2">{detalle}</span>
    </>
  )
  if (href) return <a href={href} className={clase} {...(externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{cuerpo}</a>
  return <button type="button" onClick={onClick} className={clase}>{cuerpo}</button>
}

/** Un dato del árbol en la tarjeta de arriba (racha, nivel o monedas). */
function DatoArbol({ href, icono: Icono, color, valor, etiqueta, detalle, progreso }: {
  href: string; icono: LucideIcon; color: string; valor: string; etiqueta: string; detalle: string; progreso?: number
}) {
  return (
    <Link href={href} className="relative flex flex-col rounded-2xl bg-white/10 p-2.5 backdrop-blur-sm transition-colors hover:bg-white/15 active:scale-[0.98]">
      <Icono className={cn("h-4 w-4 mb-1", color)} />
      <span className="text-base font-black leading-none tabular-nums truncate">{valor}</span>
      <span className="text-[10px] font-semibold text-white/75 leading-tight mt-0.5 truncate">{etiqueta}</span>
      {progreso !== undefined && (
        <span className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full bg-emerald-300" style={{ width: `${progreso}%` }} />
        </span>
      )}
      <span className="text-[9.5px] text-white/50 leading-tight mt-1 truncate">{detalle}</span>
    </Link>
  )
}
