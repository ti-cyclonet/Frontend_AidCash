import type { Metadata, Viewport } from 'next'
import './globals.css'
import { AppProvider } from '@/lib/app-context'
import { AuthProvider } from '@/lib/auth-context'
import { PlanProvider } from '@/lib/plan-context'
import { SocketProvider } from '@/lib/socket-context'
import { AuthGuard } from '@/components/auth-guard'
import { Toaster } from '@/components/ui/toaster'
import { FinanceDataProvider } from '@/hooks/use-finance-data'
import { NativoInit } from '@/components/providers/NativoInit'
import { TecladoInit } from '@/components/navigation/TecladoInit';

export const metadata: Metadata = {
  title: 'Kiri Finance',
  description: 'Gestiona tus finanzas personales. Tu jardín financiero crece con tus buenos hábitos.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Kiri Finance',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/icons/favicon-32x32.png',
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#2D6A4F',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased">
        <AuthProvider>
          <AppProvider>
            <PlanProvider>
              <SocketProvider>
                <FinanceDataProvider>
                  <AuthGuard>
                    {children}
                  </AuthGuard>
                </FinanceDataProvider>
                <Toaster />
                <NativoInit />
                <TecladoInit />
              </SocketProvider>
            </PlanProvider>
          </AppProvider>
        </AuthProvider>
        {/* Saludo de Navidad de CycloNet (1 dic a 6 ene; se apaga solo) */}
        <script src="/navidad/saludo-navidad.js" defer />
      </body>
    </html>
  )
}
