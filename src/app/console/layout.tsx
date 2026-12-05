import type { Metadata, Viewport } from "next"

export const metadata: Metadata = {
  title: "Smash & Lob Admin",
  manifest: "/console/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "S&L Admin" },
}

export const viewport: Viewport = { themeColor: "#0a0a0a" }

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return children
}
