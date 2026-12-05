export const dynamic = "force-dynamic"

/** The console installs as its own app: from admin.* it lives at the root, elsewhere under /console. */
export function GET(request: Request) {
  const onAdminHost = (request.headers.get("host") ?? "").toLowerCase().startsWith("admin.")
  const base = onAdminHost ? "/" : "/console"
  return Response.json({
    id: base,
    name: "Smash & Lob Admin",
    short_name: "S&L Admin",
    description: "Panel de administración de Smash & Lob.",
    start_url: base,
    scope: base,
    display: "standalone",
    theme_color: "#0a0a0a",
    background_color: "#0a0a0a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } })
}
