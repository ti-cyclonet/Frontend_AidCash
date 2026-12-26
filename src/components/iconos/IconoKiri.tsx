/**
 * Íconos en lugar de emojis. Las categorías (de presupuesto y del hogar)
 * guardan una clave ("utensils", "home"...); las del hogar creadas antes
 * guardaban un emoji, y aquí se traducen al ícono equivalente.
 */
import type { LucideIcon } from "lucide-react"
import {
  AlertTriangle, Apple, Bell, BatteryMedium, BarChart3, Building2, Bug, Calculator, Calendar, CalendarDays, Camera,
  CheckCircle2, CircleHelp, Cloud, CloudLightning, CloudRain, Coins, CreditCard, Crown, Droplets, FileText, Flame,
  Handshake, History, Leaf, LineChart, Mail, MapPin, MessageCircle, Mic, Mountain, Palette, PiggyBank, Pointer,
  Receipt, Ruler, Search, ShieldCheck, Siren, Sparkles, Sprout, Star, Sun, Target, Trash2, TreeDeciduous, Trophy,
  Users, Wallet, Zap, Lock, Smile, Gem, Construction, Globe, Smartphone, Laptop, Forward,
  Baby, Banknote, Beer, Bike, Car, CarTaxiFront, Clapperboard, Coffee, Dog, Dumbbell, Fuel, Gamepad2, Gift,
  GraduationCap, Heart, Home, Lightbulb, MoreHorizontal, PartyPopper, PawPrint, Pill, Pizza, Plane, Shirt,
  ShoppingBag, ShoppingCart, Tag, Tv, Utensils, UtensilsCrossed, Wifi, Wrench,
} from "lucide-react"
import { cn } from "@/lib/utils"

export const ICONOS_CATEGORIA: Record<string, LucideIcon> = {
  utensils: Utensils, car: Car, home: Home, wifi: Wifi, gamepad: Gamepad2, heart: Heart, shopping: ShoppingBag,
  education: GraduationCap, paw: PawPrint, dumbbell: Dumbbell, plane: Plane, more: MoreHorizontal, tools: Wrench,
  gift: Gift, baby: Baby, mercado: ShoppingCart, salidas: PartyPopper, servicios: Lightbulb, mascota: Dog,
  salud: Pill, tv: Tv, etiqueta: Tag,
}

/** Emojis que se guardaban antes en las categorías del hogar → clave del ícono. */
const DE_EMOJI: Record<string, string> = {
  "🍽️": "utensils", "🍽": "utensils", "🛒": "mercado", "🎉": "salidas", "✈️": "plane", "✈": "plane", "🏠": "home",
  "💡": "servicios", "🚗": "car", "🐶": "mascota", "👶": "baby", "🎁": "gift", "💊": "salud", "📺": "tv",
  "🎮": "gamepad", "🏋️": "dumbbell", "❤️": "heart", "🛍️": "shopping", "📶": "wifi", "🎓": "education", "🐾": "paw",
  "🔧": "tools", "🏷️": "etiqueta",
}

export function claveIcono(icono?: string | null): string {
  if (!icono) return "etiqueta"
  return ICONOS_CATEGORIA[icono] ? icono : DE_EMOJI[icono] ?? "etiqueta"
}

export function IconoCategoria({ icono, className, color }: { icono?: string | null; className?: string; color?: string }) {
  const Icono = ICONOS_CATEGORIA[claveIcono(icono)]
  return <Icono className={cn("h-4 w-4", className)} style={color ? { color } : undefined} aria-hidden />
}

/** Ícono para un gasto según su nombre ("Rappi" → domicilio, "Uber" → taxi...). */
export function iconoDeGasto(nombre: string): LucideIcon {
  const l = nombre.toLowerCase()
  if (l.includes("regalo") || l.includes("detalle")) return Gift
  if (l.includes("parque")) return Car
  if (l.includes("concentrado") || l.includes("veterinari") || l.includes("mascota")) return PawPrint
  if (l.includes("pizza")) return Pizza
  if (l.includes("hamburguesa") || l.includes("comida") || l.includes("almuerzo") || l.includes("desayuno") || l.includes("cena") || l.includes("restaurante") || l.includes("frisby") || l.includes("pollo")) return UtensilsCrossed
  if (l.includes("mercado") || l.includes("éxito") || l.includes("d1") || l.includes("supermercado")) return ShoppingCart
  if (l.includes("café") || l.includes("cafe") || l.includes("starbucks") || l.includes("jugo") || l.includes("gaseosa")) return Coffee
  if (l.includes("rappi") || l.includes("domicilio") || l.includes("uber eats")) return Bike
  if (l.includes("netflix") || l.includes("cine")) return Clapperboard
  if (l.includes("uber") || l.includes("taxi") || l.includes("didi")) return CarTaxiFront
  if (l.includes("cerveza") || l.includes("bar") || l.includes("trago")) return Beer
  if (l.includes("gasolina") || l.includes("tanqueo") || /\bgas\b/.test(l)) return Fuel
  if (l.includes("ropa") || l.includes("zapatos") || l.includes("camisa")) return Shirt
  if (l.includes("gym") || l.includes("gimnasio")) return Dumbbell
  if (l.includes("arriendo")) return Home
  if (l.includes("colonia") || l.includes("perfume") || l.includes("loción")) return Sparkles
  if (l.includes("medic") || l.includes("droguería") || l.includes("drogueria") || l.includes("farmacia")) return Pill
  if (l.includes("internet") || l.includes("claro")) return Wifi
  if (l.includes("energia") || l.includes("energía") || l.includes("epm")) return Lightbulb
  return Banknote
}

/** Emoji que llega como dato (misiones, premios, niveles) → ícono y color. */
const EMOJI_ICONO: Record<string, [LucideIcon, string]> = {
  "🐜": [Bug, "text-amber-700 dark:text-amber-400"], "💳": [CreditCard, "text-indigo-500"], "📊": [BarChart3, "text-sky-500"],
  "💧": [Droplets, "text-sky-500"], "🌳": [TreeDeciduous, "text-emerald-600"], "🚿": [Droplets, "text-sky-500"],
  "🎁": [Gift, "text-rose-500"], "🤝": [Handshake, "text-blue-500"], "🏆": [Trophy, "text-amber-500"],
  "💰": [Wallet, "text-emerald-600"], "🏛️": [Building2, "text-slate-500"], "🏦": [Building2, "text-slate-500"],
  "🧾": [Receipt, "text-orange-500"], "🐷": [PiggyBank, "text-pink-500"], "💌": [Mail, "text-rose-500"],
  "👑": [Crown, "text-amber-500"], "✨": [Sparkles, "text-amber-500"], "⚡": [Zap, "text-yellow-500"],
  "🌱": [Sprout, "text-emerald-500"], "🌿": [Leaf, "text-emerald-500"], "🍃": [Leaf, "text-emerald-500"],
  "🍂": [Leaf, "text-amber-600"], "🍎": [Apple, "text-red-500"], "🌟": [Star, "text-amber-400"], "⭐": [Star, "text-amber-400"],
  "🔥": [Flame, "text-orange-500"], "🎯": [Target, "text-rose-500"], "📅": [Calendar, "text-sky-500"],
  "🗓️": [CalendarDays, "text-sky-500"], "🏷️": [Tag, "text-violet-500"], "❓": [CircleHelp, "text-muted-foreground"],
  "☀️": [Sun, "text-amber-400"], "🌧️": [CloudRain, "text-sky-500"], "☁️": [Cloud, "text-slate-400"],
  "⛈️": [CloudLightning, "text-slate-500"], "🏠": [Home, "text-orange-500"], "🛍️": [ShoppingBag, "text-fuchsia-500"],
  "🛡️": [ShieldCheck, "text-emerald-600"], "✅": [CheckCircle2, "text-emerald-500"], "🎉": [PartyPopper, "text-fuchsia-500"],
  "💡": [Lightbulb, "text-amber-500"], "🚨": [Siren, "text-red-500"], "⚠️": [AlertTriangle, "text-amber-500"],
  "📋": [FileText, "text-amber-600"], "🌐": [Globe, "text-sky-500"], "🪙": [Coins, "text-amber-500"],
  "📈": [LineChart, "text-emerald-500"], "🔍": [Search, "text-sky-500"], "🗑️": [Trash2, "text-red-500"],
  "📄": [FileText, "text-slate-500"], "👪": [Users, "text-amber-500"], "👥": [Users, "text-sky-500"],
  "💞": [Heart, "text-pink-500"], "🕰️": [History, "text-slate-500"], "💸": [Banknote, "text-emerald-600"],
  "🔔": [Bell, "text-amber-500"], "🎨": [Palette, "text-violet-500"], "💵": [Banknote, "text-emerald-600"],
  "🎙️": [Mic, "text-rose-500"], "📷": [Camera, "text-sky-500"], "💬": [MessageCircle, "text-emerald-500"],
  "🔋": [BatteryMedium, "text-emerald-500"], "🚧": [Construction, "text-amber-500"], "📏": [Ruler, "text-sky-500"],
  "🧮": [Calculator, "text-indigo-500"], "🏝️": [Mountain, "text-emerald-600"], "🦋": [Sparkles, "text-violet-500"],
  "👆": [Pointer, "text-sky-500"], "📍": [MapPin, "text-emerald-600"], "🔒": [Lock, "text-amber-600"],
  "😎": [Smile, "text-sky-500"], "💪": [Dumbbell, "text-violet-500"], "🎮": [Gamepad2, "text-sky-500"],
  "💎": [Gem, "text-cyan-500"], "💚": [Heart, "text-emerald-500"],
  "📧": [Mail, "text-sky-500"], "📱": [Smartphone, "text-violet-500"], "💻": [Laptop, "text-slate-500"],
  "🔁": [Forward, "text-emerald-600"],
}

export function IconoEmoji({ e, className, sinColor }: { e?: string | null; className?: string; sinColor?: boolean }) {
  const par = e ? EMOJI_ICONO[e] ?? EMOJI_ICONO[e.replace(/\uFE0F/g, "")] ?? EMOJI_ICONO[e + "\uFE0F"] : undefined
  const [Icono, color] = par ?? [Sparkles, "text-amber-500"]
  return <Icono className={cn("h-4 w-4 shrink-0", !sinColor && color, className)} aria-hidden />
}
