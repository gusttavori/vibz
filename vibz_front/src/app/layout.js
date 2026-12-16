import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./Auth.css";

import { GoogleOAuthProvider } from "@react-oauth/google";

import InstallPrompt from "@/components/InstallPrompt";
import PWACleaner from "@/components/PWACleaner";
import VLibrasWidget from "@/components/VLibrasWidget";
import CookieConsent from "@/components/CookieConsent";
import AnalyticsConsent from "@/components/AnalyticsConsent";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

// METADADOS OTIMIZADOS PARA SEO E COMPARTILHAMENTO
export const metadata = {
  title: {
    template: "%s | Vibz",
    default: "Vibz | Ingressos e Eventos em Vitória da Conquista",
  },

  description:
    "Descubra a melhor agenda cultural, festas e shows. Compre seus ingressos online com segurança, agilidade e sem filas na plataforma Vibz.",

  keywords: [
    "eventos em Vitória da Conquista",
    "comprar ingressos online",
    "festas",
    "shows",
    "agenda cultural",
    "Vibz",
    "ingressos digitais",
    "bilheteria online",
  ],

  manifest: "/manifest.json",

  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Vibz",
  },

  icons: {
    apple: "/icons/icon-192x192.png",
  },

  openGraph: {
    title: "Vibz | Ingressos e Eventos",
    description:
      "Sua conexão com as melhores experiências, festas e shows da cidade. Garanta seu ingresso online agora.",
    url: "https://vibzeventos.com.br",
    siteName: "Vibz",
    images: [
      {
        url: "/img/vibe_site.png",
        width: 1200,
        height: 630,
        alt: "Vibz - Plataforma de Eventos",
      },
    ],
    locale: "pt_BR",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "Vibz | Ingressos e Eventos",
    description:
      "A melhor agenda cultural na palma da sua mão. Compre seus ingressos com segurança.",
    images: ["/img/vibe_site.png"],
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport = {
  colorScheme: "light",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#ffffff" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={plusJakarta.variable}>
      <body className={plusJakarta.className}>
        <PWACleaner />

        <GoogleOAuthProvider
          clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""}
        >
          {children}

          <InstallPrompt />
        </GoogleOAuthProvider>

        {/* Consentimento e preferências de cookies */}
        <CookieConsent />

        {/* Google Analytics somente após consentimento */}
        <AnalyticsConsent />

        {/* Avatar 3D de acessibilidade em Libras */}
        <VLibrasWidget />
      </body>
    </html>
  );
}