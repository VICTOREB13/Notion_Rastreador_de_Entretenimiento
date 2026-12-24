import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { JetBrains_Mono } from "next/font/google";
import { QueryProvider } from "@/providers/QueryProvider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import "./globals.css";

const allo = localFont({
  src: "./fonts/AlloVariableFriendly.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-allo",
  preload: true,
  adjustFontFallback: "Arial",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://victorengineer.dev"
  ),
  title: "Victor Engineer | Rastreador de Entretenimiento",
  description:
    "Biblioteca personal de videojuegos y películas con reseñas, métricas de juego y resúmenes contextuales con IA.",
  icons: {
    icon: [{ url: "/brand/ve-isotipo-red.svg", type: "image/svg+xml" }],
    apple: [{ url: "/brand/ve-isotipo-red.svg", type: "image/svg+xml" }],
    shortcut: "/brand/ve-isotipo-red.svg",
  },
  openGraph: {
    title: "Victor Engineer | Rastreador de Entretenimiento",
    description:
      "Biblioteca personal de videojuegos y películas con reseñas, métricas de juego y resúmenes contextuales con IA.",
    siteName: "Victor Engineer Entertainment",
    locale: "es_ES",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Victor Engineer | Rastreador de Entretenimiento",
    description:
      "Biblioteca personal de videojuegos y películas con reseñas, métricas de juego y resúmenes contextuales con IA.",
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const themeInitScript = `(()=>{try{var k="ve-theme-preference",p=localStorage.getItem(k)||"system",d=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches),r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("light",!d);r.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content",p==="system"?"light dark":(d?"dark":"light"));}catch(e){}})();`;

  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${allo.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="bg-zinc-50 dark:bg-[#09090B] font-sans text-zinc-900 dark:text-zinc-100 antialiased selection:bg-rose-500/20 selection:text-rose-600 dark:selection:text-rose-300 min-h-screen">
        <ThemeProvider defaultTheme="system">
          <QueryProvider>{children}</QueryProvider>
          <ScrollToTop />
        </ThemeProvider>
      </body>
    </html>
  );
}
