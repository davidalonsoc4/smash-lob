import type { Metadata, Viewport } from "next"
import { headers } from "next/headers"

export const viewport: Viewport = { themeColor: "#0a0a0a" }

/** The console has its own icons, different for PRE and PROD, chosen by the host it is opened from. */
export async function generateMetadata(): Promise<Metadata> {
  const host = ((await headers()).get("host") ?? "").toLowerCase()
  const pre = host.startsWith("admin.pre.") || host.startsWith("pre.")
  const tag = pre ? "admin-pre" : "admin"
  return {
    title: pre ? "Smash & Lob Admin PRE" : "Smash & Lob Admin",
    manifest: "/console/manifest.webmanifest",
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: pre ? "S&L Admin PRE" : "S&L Admin" },
    icons: {
      icon: [{ url: `/favicon-${tag}-32x32.png`, sizes: "32x32", type: "image/png" }, { url: `/icon-${tag}-192.png`, sizes: "192x192", type: "image/png" }],
      apple: [{ url: `/apple-touch-icon-${tag}.png`, sizes: "180x180", type: "image/png" }],
    },
  }
}

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return children
}
