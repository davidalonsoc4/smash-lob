"use client"

import { useEffect, useState, type ReactNode } from "react"
import { signIn, signOut, useSession } from "next-auth/react"
import {
  ChatsPanel, LeaguesPanel, MatchesPanel, Pill, ResultsPanel, Status, UsersPanel, buttonClass, card, useConsoleData,
} from "@/components/console/ConsolePanels"
import { SchemaPanel } from "@/components/console/ConsoleSchema"

type Overview = {
  tables: Record<string, number | null>
  newUsers: { week: number; month: number }
  roles: Record<string, number>
  recentUsers: Array<{ id: string; email: string; display_name: string | null; created_at: string }>
  audit: Array<{ id: string; actor_email: string; target_email: string | null; action: string; created_at: string }>
}

type SystemInfo = {
  version: string
  vercel: { configured: boolean; deployments?: Array<{ id: string; url: string; state: string; target: string | null; created: number; message: string; branch: string }> | null }
  github: { configured: boolean; repo?: string; staging?: Array<{ sha: string; message: string; date: string }> | null; main?: Array<{ sha: string; message: string; date: string }> | null }
}

const TABLE_LABELS: Record<string, string> = {
  app_users: "Usuarios", leagues: "Ligas", seasons: "Temporadas", matches: "Partidos de liga", league_memberships: "Membresías", league_spectators: "Espectadores",
  personal_matches: "Amistosos", league_season_chat_messages: "Mensajes de liga", match_chat_messages: "Mensajes de jornada", personal_match_chat_messages: "Mensajes de amistosos",
  push_subscriptions: "Suscripciones push", friendships: "Amistades", application_admin_audit_log: "Registro de auditoría",
}

const date = (value: string | number) => new Date(value).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "warn" }) {
  return <div className={card}><p className="text-xs font-bold text-neutral-400">{label}</p><p className={`text-2xl font-black ${tone === "warn" ? "text-amber-300" : ""}`}>{value ?? "—"}</p></div>
}

function OverviewPanel() {
  const { data, error, loading } = useConsoleData<Overview>("section=overview")
  if (!data) return <Status loading={loading} error={error} />
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Usuarios" value={data.tables.app_users} />
        <Stat label="Altas 7 días" value={data.newUsers.week} />
        <Stat label="Altas 30 días" value={data.newUsers.month} />
        <Stat label="Suspendidos" value={data.roles.suspended} tone={data.roles.suspended ? "warn" : undefined} />
        <Stat label="Superusuarios" value={data.roles.superusers} />
        <Stat label="Admins de la app" value={data.roles.appAdmins} />
        <Stat label="Creadores completos" value={data.roles.creators} />
        <Stat label="Creadores Ligeros" value={data.roles.lightCreators} />
      </div>
      <div>
        <p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">Volumen de datos (filas por tabla)</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Object.entries(data.tables).map(([table, total]) => <Stat key={table} label={TABLE_LABELS[table] ?? table} value={total?.toLocaleString("es-ES") ?? "n/d"} />)}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">Últimas altas</p>
          {data.recentUsers.map((user) => <p key={user.id} className="truncate py-1 text-sm">{user.display_name ?? user.email} <span className="text-xs text-neutral-500">{user.email} · {date(user.created_at)}</span></p>)}
        </div>
        <div className={card}>
          <p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">Últimas acciones de administración</p>
          {data.audit.length === 0 ? <p className="text-sm text-neutral-500">Sin acciones.</p> : null}
          {data.audit.map((item) => <p key={item.id} className="truncate py-1 text-sm"><b>{item.action}</b> <span className="text-xs text-neutral-500">{item.actor_email}{item.target_email ? ` → ${item.target_email}` : ""} · {date(item.created_at)}</span></p>)}
        </div>
      </div>
    </div>
  )
}

function NotConfigured({ what, env }: { what: string; env: string }) {
  return <p className="text-sm text-neutral-400">{what} no está conectado. Añade en Vercel la variable <code className="rounded bg-neutral-800 px-1">{env}</code> (solo lectura) para verlo aquí.</p>
}

function SystemPanel() {
  const { data, error, loading } = useConsoleData<SystemInfo>("section=system")
  if (!data) return <Status loading={loading} error={error} />
  const commits = (title: string, list: Array<{ sha: string; message: string; date: string }> | null | undefined) => (
    <div className={card}><p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">{title}</p>{list ? list.map((c) => <p key={c.sha} className="truncate py-0.5 text-sm"><code className="text-neutral-500">{c.sha}</code> {c.message} <span className="text-xs text-neutral-500">{date(c.date)}</span></p>) : <p className="text-sm text-red-400">No se pudo leer.</p>}</div>
  )
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-400">Versión desplegada en este entorno: <b className="text-neutral-100">{data.version}</b></p>
      <div className={card}>
        <p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">Despliegues en Vercel</p>
        {!data.vercel.configured ? <NotConfigured what="Vercel" env="CONSOLE_VERCEL_TOKEN + CONSOLE_VERCEL_PROJECT_ID" /> : data.vercel.deployments ? data.vercel.deployments.map((d) => (
          <p key={d.id} className="flex flex-wrap items-center gap-2 py-1 text-sm"><Pill tone={d.state === "READY" ? "good" : d.state === "ERROR" ? "bad" : "warn"}>{d.state}</Pill><Pill>{d.target ?? "preview"}</Pill><span className="truncate">{d.message || d.url}</span><span className="text-xs text-neutral-500">{d.branch} · {date(d.created)}</span></p>
        )) : <p className="text-sm text-red-400">No se pudo leer Vercel.</p>}
      </div>
      {data.github.configured ? <div className="grid gap-4 lg:grid-cols-2">{commits("GitHub · staging (PRE)", data.github.staging)}{commits("GitHub · main (PROD)", data.github.main)}</div> : <div className={card}><NotConfigured what="GitHub" env="CONSOLE_GITHUB_TOKEN" /></div>}
    </div>
  )
}

const SECTIONS = [
  ["overview", "Resumen", "▦"], ["users", "Usuarios", "☺"], ["leagues", "Ligas", "☰"], ["chats", "Chats", "✉"], ["matches", "Partidos", "▤"], ["results", "Resultados", "◎"], ["schema", "BD", "⌬"], ["system", "Sistema", "⚙"],
] as const
type SectionId = (typeof SECTIONS)[number][0]

function Screen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center bg-neutral-950 p-6 text-neutral-100"><div className="w-full max-w-sm space-y-4 text-center">{children}</div></div>
}

/** The root layout puts the app's own icons in the page; the console replaces them so the tab and the installed app show the admin ones. */
function useConsoleIcons() {
  useEffect(() => {
    const host = window.location.hostname
    const tag = host.startsWith("admin.pre.") || host.startsWith("pre.") ? "admin-pre" : "admin"
    document.head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="shortcut icon"]').forEach((node) => node.remove())
    const add = (rel: string, href: string, sizes?: string) => {
      const link = document.createElement("link")
      link.rel = rel; link.href = href; link.type = "image/png"
      if (sizes) link.setAttribute("sizes", sizes)
      document.head.appendChild(link)
    }
    add("icon", `/favicon-${tag}-16x16.png`, "16x16")
    add("icon", `/favicon-${tag}-32x32.png`, "32x32")
    add("icon", `/icon-${tag}-192.png`, "192x192")
    add("apple-touch-icon", `/apple-touch-icon-${tag}.png`, "180x180")
  }, [])
}

export function ConsoleApp() {
  useConsoleIcons()
  const { status, data: session } = useSession()
  const [section, setSection] = useState<SectionId>("overview")
  const [matchFilter, setMatchFilter] = useState<{ kind: "league" | "friendly"; status: string; key: number }>({ kind: "league", status: "all", key: 0 })
  const me = useConsoleData<{ email: string }>(status === "authenticated" ? "section=me" : null)

  if (status === "loading") return <Screen><p className="text-sm text-neutral-400">Cargando…</p></Screen>
  if (status !== "authenticated") {
    return (
      <Screen>
        <h1 className="text-2xl font-black">Smash &amp; Lob Admin</h1>
        <p className="text-sm text-neutral-400">Acceso solo para administradores.</p>
        <button className="flex w-full items-center justify-center rounded-xl bg-white px-4 py-3 text-center text-sm font-black text-neutral-950" onClick={() => void signIn("google", { callbackUrl: window.location.href })}>Entrar con Google</button>
      </Screen>
    )
  }
  if (me.loading) return <Screen><p className="text-sm text-neutral-400">Comprobando acceso…</p></Screen>
  if (me.error || !me.data) {
    return (
      <Screen>
        <h1 className="text-2xl font-black">Acceso denegado</h1>
        <p className="text-sm text-neutral-400">{session?.user?.email} no es una cuenta de administración.</p>
        <button className="flex w-full items-center justify-center rounded-xl border border-neutral-700 px-4 py-3 text-center text-sm font-black" onClick={() => void signOut({ callbackUrl: window.location.href })}>Entrar con otra cuenta</button>
      </Screen>
    )
  }

  const title = SECTIONS.find(([id]) => id === section)?.[1]
  return (
    <div className="console-root flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-100 md:flex-row">
      <style>{".console-root *{scrollbar-width:none}.console-root *::-webkit-scrollbar{display:none}.console-slide{animation:console-slide .22s ease-out}@keyframes console-slide{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}"}</style>
      <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-neutral-800 p-4 md:flex">
        <h1 className="mb-6 text-lg font-black">Smash &amp; Lob<br /><span className="text-neutral-500">Admin</span></h1>
        <nav className="flex-1 space-y-1">{SECTIONS.map(([id, label, icon]) => <button key={id} onClick={() => setSection(id)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-bold ${section === id ? "bg-neutral-100 text-neutral-950" : "text-neutral-300 hover:bg-neutral-900"}`}><span aria-hidden>{icon}</span>{label}</button>)}</nav>
        <p className="truncate text-xs text-neutral-500">{me.data.email}</p>
        <button className={`${buttonClass} mt-2`} onClick={() => void signOut({ callbackUrl: window.location.href })}>Salir</button>
      </aside>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden p-4 md:p-6">
        <header className="mb-4 flex shrink-0 items-center justify-between"><h2 className="text-2xl font-black">{title}</h2><button className={`${buttonClass} md:hidden`} onClick={() => void signOut({ callbackUrl: window.location.href })}>Salir</button></header>
        <div className="min-h-0 flex-1 overflow-y-auto">
        {section === "overview" ? <OverviewPanel /> : null}
        {section === "users" ? <UsersPanel /> : null}
        {section === "leagues" ? <LeaguesPanel /> : null}
        {section === "chats" ? <ChatsPanel /> : null}
        {section === "schema" ? <SchemaPanel /> : null}
        {section === "matches" ? <MatchesPanel key={matchFilter.key} initialKind={matchFilter.kind} initialStatus={matchFilter.status} /> : null}
        {section === "results" ? <ResultsPanel onOpenMatches={(kind, status) => { setMatchFilter((current) => ({ kind, status, key: current.key + 1 })); setSection("matches") }} /> : null}
        {section === "system" ? <SystemPanel /> : null}
        </div>
      </main>
      <nav className="flex shrink-0 overflow-x-auto border-t border-neutral-800 bg-neutral-950/95 pb-[env(safe-area-inset-bottom)] md:hidden">
        {SECTIONS.map(([id, label, icon]) => <button key={id} onClick={() => setSection(id)} className={`flex min-w-[64px] flex-1 flex-col items-center gap-0.5 px-2 py-2 type-caption font-bold ${section === id ? "text-white" : "text-neutral-500"}`}><span className="text-lg" aria-hidden>{icon}</span>{label}</button>)}
      </nav>
    </div>
  )
}
