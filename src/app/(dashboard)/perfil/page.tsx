"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Moon, Sun, Lock, LogOut, ChevronRight, Mail, Camera, Pencil, Globe, Timer, HelpCircle, BookOpen, MessageCircle, Sparkles, Crown, Image as ImageIcon, X, Bell, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { useAppContext } from "@/lib/app-context"
import { useAuth } from "@/lib/auth-context"
import { usePlan } from "@/lib/plan-context"
import { api, userApi, supportApi } from "@/lib/api-client"
import { prepararFotoPerfil, resizeImageToDataUrl } from "@/lib/avatar-upload"
import { activarNotificaciones, enviarPrueba, estadoPush, registrarDispositivo, type EstadoPush } from "@/lib/push-client"
import { tr } from "@/lib/i18n"

// Directo a la sección de preguntas frecuentes de Kiri en la landing
const FAQ_URL = "https://www.cyclonet.com.co/kiri-finance/#faq"

import { EliminarCuenta } from "@/components/perfil/EliminarCuenta"

export default function PerfilPage() {
  const router = useRouter()
  const { user, setUser, isDarkMode, setIsDarkMode, inactivityTimeout, setInactivityTimeout, idioma, setIdioma } = useAppContext()
  const { signOut, user: authUser } = useAuth()
  const { plan } = usePlan()
  const displayEmail = authUser?.correo ?? user.correo
  const tier = plan?.tier ?? (/pro|cyclon/i.test(plan?.planName ?? "") ? "PRO" : /plus/i.test(plan?.planName ?? "") ? "PLUS" : "FREE")
  const isPlus = tier !== "FREE"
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

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-cyclon-lavender">{tr("Perfil")}</h1>
        <p className="text-muted-foreground text-sm">{tr("Configura tu experiencia.")}</p>
      </header>

      {/* User Info Card */}
      <Card className="border-none shadow-sm bg-card rounded-3xl overflow-hidden">
        <CardContent className="p-6 flex items-center gap-4">
          <Avatar className="h-16 w-16 border-4 border-cyclon-lavender/10">
            <AvatarImage src={user.avatarUrl} />
            <AvatarFallback className="bg-cyclon-lavender/10 text-cyclon-lavender font-bold text-lg">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold truncate">{user.nombre}</h2>
            <p className="text-sm text-muted-foreground truncate">{displayEmail}</p>
          </div>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={handleOpenEdit}>
            <Pencil className="h-5 w-5 text-muted-foreground" />
          </Button>
        </CardContent>
      </Card>

      {/* Plan Section */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider ml-1">{tr("Mi Plan")}</h3>
        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-0">
            <button
              onClick={() => router.push("/mi-plan")}
              className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${isPlus ? "bg-amber-100 text-amber-600" : "bg-muted text-muted-foreground"}`}>
                  {isPlus ? <Crown className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                </div>
                <div>
                  <span className="font-medium">{plan?.planName || tr("KIRI BÁSICO")}</span>
                  <p className="text-[10px] text-muted-foreground">{detallePlan}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {tier !== "PRO" && (
                  <span className="text-[10px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">{tr("Mejorar")}</span>
                )}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </button>
            {/* Movimientos del banco por correo (reemplaza la conexión con Belvo) */}
            <button
              onClick={() => router.push("/movimientos")}
              className="w-full flex items-center justify-between gap-3 p-4 border-t border-border hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${tier === "PRO" ? "bg-kiri-emerald/10 text-kiri-emerald" : "bg-muted text-muted-foreground"}`}>
                  {tier === "PRO" ? <Mail className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <span className="font-medium flex items-center gap-1.5">{tr("Movimientos automáticos")}<span className="text-[8px] font-black text-amber-700 dark:text-amber-300 bg-amber-400/25 px-1.5 py-0.5 rounded">{tr("PRO")}</span></span>
                  <p className="text-[10px] text-muted-foreground">{tr("Las alertas de tu banco se anotan solas en Kiri.")}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>
          </CardContent>
        </Card>
      </div>

      {/* App Settings */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider ml-1">{tr("Aplicación")}</h3>
        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-0 divide-y divide-border">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-cyclon-sky/10 flex items-center justify-center text-cyclon-sky">
                  {isDarkMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                </div>
                <Label htmlFor="dark-mode" className="font-medium">{tr("Modo Oscuro")}</Label>
              </div>
              <Switch id="dark-mode" checked={isDarkMode} onCheckedChange={setIsDarkMode} />
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-kiri-emerald/10 flex items-center justify-center text-kiri-emerald">
                  <Globe className="h-4 w-4" />
                </div>
                <Label className="font-medium">{tr("Idioma")}</Label>
              </div>
              <Select value={idioma} onValueChange={(v) => setIdioma(v as "es" | "en")}>
                <SelectTrigger className="w-[130px] h-9 border-none bg-muted/50 font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="es">{tr("🇨🇴 Español")}</SelectItem>
                  <SelectItem value="en">{tr("🇺🇸 English")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-cyclon-pink/10 flex items-center justify-center text-cyclon-pink">
                  <Timer className="h-4 w-4" />
                </div>
                <Label className="font-medium">{tr("Tiempo de inactividad")}</Label>
              </div>
              <Select value={inactivityTimeout} onValueChange={(v) => setInactivityTimeout(v as "2" | "5" | "10" | "never")}>
                <SelectTrigger className="w-[110px] h-9 border-none bg-muted/50 font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">{tr("2 min")}</SelectItem>
                  <SelectItem value="5">{tr("5 min")}</SelectItem>
                  <SelectItem value="10">{tr("10 min")}</SelectItem>
                  <SelectItem value="never">{tr("Nunca")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Notificaciones del celular (barra de estado) */}
            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-kiri-emerald/10 flex items-center justify-center text-kiri-emerald shrink-0">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{tr("Notificaciones del celular")}</p>
                    <p className={cn("text-[11px]", pushEstado === "activas" ? "text-kiri-emerald" : "text-muted-foreground")}>
                      {pushEstado === "activas" ? tr("Activadas en este dispositivo")
                        : pushEstado === "bloqueadas" ? tr("Bloqueadas: actívalas en los ajustes del navegador")
                        : pushEstado === "instalar-ios" ? tr("En iPhone: instala Kiri (Compartir → Agregar a inicio)")
                        : pushEstado === "no-soportado" ? tr("Este navegador no las soporta")
                        : tr("Sin activar")}
                    </p>
                  </div>
                </div>
                {pushEstado === "activas" ? (
                  <Button size="sm" variant="outline" className="rounded-xl h-8 text-xs shrink-0" onClick={probarPush}>{tr("Probar")}</Button>
                ) : pushEstado === "sin-activar" ? (
                  <Button size="sm" className="rounded-xl h-8 text-xs shrink-0 bg-kiri-emerald hover:bg-kiri-emerald/90 text-white" onClick={activarPush}>{tr("Activar")}</Button>
                ) : null}
              </div>
              {pushMsg && <p className="text-[11px] text-muted-foreground pl-11">{pushMsg}</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Security */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider ml-1">{tr("Seguridad")}</h3>
        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-0">
            <button onClick={() => setIsPasswordOpen(true)} className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-cyclon-pink/20 flex items-center justify-center text-cyclon-pink">
                  <Lock className="h-4 w-4" />
                </div>
                <span className="font-medium">{tr("Cambiar Contraseña")}</span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Ayuda */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider ml-1">{tr("Ayuda")}</h3>
        <Card className="border-none shadow-sm bg-card rounded-2xl">
          <CardContent className="p-0 divide-y divide-border">
            <button
              onClick={handleOpenGuia}
              className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-kiri-emerald/20 flex items-center justify-center text-kiri-emerald">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-medium">{tr("Guía Kiri")}</span>
                  <p className="text-[10px] text-muted-foreground">{tr("Descubre cómo funciona cada módulo")}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
            <button
              onClick={() => setIsSupportOpen(true)}
              className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-cyclon-sky/20 flex items-center justify-center text-cyclon-sky">
                  <MessageCircle className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-medium">{tr("Soporte")}</span>
                  <p className="text-[10px] text-muted-foreground">{tr("¿Necesitas ayuda? Escríbenos")}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
            <a href={FAQ_URL} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-cyclon-lavender/20 flex items-center justify-center text-cyclon-lavender">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-medium">{tr("Preguntas frecuentes")}</span>
                  <p className="text-[10px] text-muted-foreground">{tr("Resuelve tus dudas")}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </a>
            <a href="/legal/terminos" className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-kiri-forest/15 flex items-center justify-center text-kiri-forest dark:text-kiri-cream">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-medium">Términos y privacidad</span>
                  <p className="text-[10px] text-muted-foreground">Términos y Condiciones y tratamiento de tus datos</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </a>
          </CardContent>
        </Card>
      </div>

      <Button
        variant="destructive"
        onClick={handleLogout}
        className="w-full h-14 rounded-2xl text-lg font-bold flex items-center gap-2 shadow-lg shadow-destructive/20"
      >
        <LogOut className="h-5 w-5" />{tr("Cerrar Sesión")}</Button>

      <EliminarCuenta onEliminada={handleLogout} />

      <div className="text-center pt-4">
        <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-tighter">{tr("Kiri Finance v1.0.0")}</p>
      </div>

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
