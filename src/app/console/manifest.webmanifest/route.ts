export const dynamic = "force-dynamic"

/** The console installs as its own app: from admin.* it lives at the root, elsewhere under /console. PRE has its own icon and name. */
export function GET(request: Request) {
  const host = (request.headers.get("host") ?? "").toLowerCase()
  const base = host.startsWith("admin.") ? "/" : "/console"
  const pre = host.startsWith("admin.pre.") || host.startsWith("pre.")
  const tag = pre ? "admin-pre" : "admin"
  return Response.json({
    id: pre ? `${base}?env=pre` : base,
    name: pre ? "Smash & Lob Admin PRE" : "Smash & Lob Admin",
    short_name: pre ? "S&L Admin PRE" : "S&L Admin",
    description: "Panel de administración de Smash & Lob.",
    start_url: base,
    scope: base,
    display: "standalone",
    theme_color: "#0a0a0a",
    background_color: "#0a0a0a",
    icons: [
      { src: `/icon-${tag}-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/icon-${tag}-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/icon-maskable-${tag}-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } })
}
