"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"
import { tr } from "@/lib/i18n"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

/**
 * En el celular todos los diálogos (formularios, confirmaciones, dictado…)
 * son una hoja que sube desde abajo con rebote, con su agarradera: se puede
 * arrastrar hacia abajo para cerrarla. El contenido entra escalonado
 * (clase kiri-hoja en globals.css) y sube encima del teclado (TecladoInit). En pantallas grandes sigue centrado.
 */
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    /** Clases del fondo oscuro: p. ej. subirle el z-index cuando el diálogo se abre encima de otra capa propia */
    overlayClassName?: string
  }
>(({ className, overlayClassName, children, style, ...props }, ref) => {
  const cerrarRef = React.useRef<HTMLButtonElement>(null)
  const inicio = React.useRef<number | null>(null)
  const [arrastre, setArrastre] = React.useState(0)
  const soltar = () => {
    if (inicio.current == null) return
    inicio.current = null
    // Al cerrar se queda donde la soltó (si vuelve a 0 salta arriba antes de irse)
    if (arrastre > 90) { cerrarRef.current?.click(); setTimeout(() => setArrastre(0), 400); return }
    setArrastre(0)
  }
  return (
    <DialogPortal>
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Content
        ref={ref}
        aria-describedby={undefined}
        data-arrastrando={arrastre ? "" : undefined}
        style={arrastre ? { ...style, ["--arrastre" as string]: `${arrastre}px` } : style}
        className={cn(
          // grid-cols-[minmax(0,1fr)] + [&>*]:min-w-0: sin esto un hijo ancho (ej.
          // las opciones del Simulador) estiraba la columna del grid y el modal
          // se salía de la pantalla del celular
          "kiri-hoja outline-none fixed left-[50%] top-[50%] z-50 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 w-[calc(100%-2rem)] max-w-[388px] lg:max-w-lg max-h-[85vh] overflow-y-auto overscroll-contain translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-5 lg:p-7 shadow-2xl duration-200 rounded-3xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]",
          // Celular: hoja desde abajo
          "max-sm:left-0 max-sm:right-0 max-sm:top-auto max-sm:bottom-[var(--teclado,0px)] max-sm:transition-[bottom] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:border-x-0 max-sm:border-b-0 max-sm:max-h-[min(92dvh,calc(var(--alto-visible,100dvh)-0.75rem))] max-sm:pt-7 max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]",
          className
        )}
        {...props}
      >
        {/* Agarradera: arrastrar hacia abajo cierra la hoja */}
        <div aria-hidden
          className="kiri-agarradera absolute inset-x-0 top-0 z-20 flex h-7 touch-none cursor-grab items-start justify-center pt-2.5 sm:hidden"
          onPointerDown={e => { inicio.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId) }}
          onPointerMove={e => { if (inicio.current != null) setArrastre(Math.max(0, e.clientY - inicio.current)) }}
          onPointerUp={soltar}
          onPointerCancel={soltar}>
          <span className="h-1.5 w-11 rounded-full bg-muted-foreground/25" />
        </div>
        {children}
        <DialogPrimitive.Close ref={cerrarRef} aria-label={tr("Cerrar")} className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-muted/60 text-muted-foreground transition-all hover:bg-muted hover:text-foreground active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none max-sm:top-5">
          <X className="h-4 w-4" />
          <span className="sr-only">{tr("Cerrar")}</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      // En el celular el botón de guardar queda siempre a la vista al bajar por el formulario
      "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-0 sm:space-x-2 max-sm:sticky max-sm:-bottom-[calc(1.25rem+env(safe-area-inset-bottom))] max-sm:-mb-[calc(1.25rem+env(safe-area-inset-bottom))] max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-sm:z-10 max-sm:bg-background max-sm:pt-3 max-sm:shadow-[0_-14px_14px_-6px_hsl(var(--background))]",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-extrabold leading-tight tracking-tight pr-8",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
