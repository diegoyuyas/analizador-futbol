import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

export const metadata = {
  title: "Analizador de Fútbol",
  description: "Analiza partidos con los últimos 10 encuentros de cada equipo.",
  manifest: "/manifest.webmanifest",
  applicationName: "Analizador de Fútbol",
  appleWebApp: { capable: true, title: "Analizar", statusBarStyle: "black-translucent" },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e2621",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
