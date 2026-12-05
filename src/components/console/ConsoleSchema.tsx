import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react"
import { DetailPane, Status, buttonClass, inputClass, useConsoleData } from "@/components/console/ConsolePanels"

// No "use client" here: imported only by ConsoleApp, which is the client boundary.

type SchemaTable = { name: string; description: string; columns: Array<{ name: string; type: string; references: string | null }> }
type Body = { x: number; y: number; vx: number; vy: number; fixed: boolean }

const NODE_W = 172
const NODE_H = 50

export function SchemaPanel() {
  const { data, error, loading } = useConsoleData<{ tables: SchemaTable[] }>("section=schema")
  const [filter, setFilter] = useState("")
  const [selected, setSelected] = useState<string | null>(null)
  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>({})
  const [view, setView] = useState({ x: 0, y: 0, k: 0.8 })
  const bodies = useRef(new Map<string, Body>())
  const heat = useRef(1)
  const frameId = useRef(0)
  const wrapper = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; mx: number; my: number } | null>(null)
  const drag = useRef<{ kind: "node"; name: string; moved: boolean } | { kind: "pan"; sx: number; sy: number; vx: number; vy: number } | null>(null)

  const tables = useMemo(() => data?.tables ?? [], [data])
  const term = filter.trim().toLowerCase()

  // Tables matching the filter plus the ones they connect to, so the relations stay readable.
  const { visible, edges } = useMemo(() => {
    const allEdges = new Map<string, { from: string; to: string; label: string }>()
    for (const table of tables) for (const column of table.columns) {
      const target = column.references?.split(".")[0]
      if (!target || target === table.name) continue
      const key = `${table.name}>${target}`
      const existing = allEdges.get(key)
      if (existing) existing.label = `${existing.label}, ${column.name}`
      else allEdges.set(key, { from: table.name, to: target, label: column.name })
    }
    const matching = new Set(tables.filter((t) => !term || t.name.includes(term) || t.description.toLowerCase().includes(term)).map((t) => t.name))
    const shown = new Set(matching)
    if (term) for (const { from, to } of allEdges.values()) { if (matching.has(from)) shown.add(to); if (matching.has(to)) shown.add(from) }
    const knownTables = new Set(tables.map((t) => t.name))
    return { visible: tables.filter((t) => shown.has(t.name)), edges: [...allEdges.values()].filter((edge) => shown.has(edge.from) && shown.has(edge.to) && knownTables.has(edge.from) && knownTables.has(edge.to)) }
  }, [tables, term])

  const reheat = useCallback(() => { heat.current = 1 }, [])
  const publish = useCallback(() => {
    const next: Record<string, { x: number; y: number }> = {}
    for (const [name, body] of bodies.current) next[name] = { x: body.x, y: body.y }
    setPos(next)
  }, [])

  // Give every new table a starting place on a circle; existing ones keep theirs.
  useEffect(() => {
    visible.forEach((table, index) => {
      if (bodies.current.has(table.name)) return
      const angle = (index / Math.max(visible.length, 1)) * Math.PI * 2
      bodies.current.set(table.name, { x: Math.cos(angle) * 420, y: Math.sin(angle) * 320, vx: 0, vy: 0, fixed: false })
    })
    heat.current = 1
  }, [visible])

  // Spider-web layout: tables repel each other, relations pull them together.
  useEffect(() => {
    const step = () => {
      if (heat.current > 0.015) {
        const names = visible.map((t) => t.name)
        const list = names.map((name) => bodies.current.get(name)).filter((b): b is Body => Boolean(b))
        for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
          const a = list[i], b = list[j]
          let dx = a.x - b.x, dy = a.y - b.y
          let d2 = dx * dx + dy * dy
          if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1 }
          const force = 38000 / d2
          const d = Math.sqrt(d2)
          a.vx += (dx / d) * force; a.vy += (dy / d) * force
          b.vx -= (dx / d) * force; b.vy -= (dy / d) * force
        }
        for (const { from, to } of edges) {
          const a = bodies.current.get(from), b = bodies.current.get(to)
          if (!a || !b) continue
          const dx = b.x - a.x, dy = b.y - a.y
          const d = Math.sqrt(dx * dx + dy * dy) || 1
          const pull = (d - 210) * 0.012
          a.vx += (dx / d) * pull; a.vy += (dy / d) * pull
          b.vx -= (dx / d) * pull; b.vy -= (dy / d) * pull
        }
        for (const body of list) {
          body.vx -= body.x * 0.0022; body.vy -= body.y * 0.0022
          if (!body.fixed) { body.x += body.vx * heat.current; body.y += body.vy * heat.current }
          body.vx *= 0.82; body.vy *= 0.82
        }
        heat.current *= 0.992
        publish()
      }
      frameId.current = requestAnimationFrame(step)
    }
    frameId.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId.current)
  }, [visible, edges, publish])

  // Centre the view once the canvas has a size.
  useEffect(() => {
    const box = wrapper.current?.getBoundingClientRect()
    if (box) setView({ x: box.width / 2, y: box.height / 2, k: 0.7 })
  }, [tables.length])

  const toWorld = (event: { clientX: number; clientY: number }) => {
    const box = wrapper.current?.getBoundingClientRect()
    return { x: (event.clientX - (box?.left ?? 0) - view.x) / view.k, y: (event.clientY - (box?.top ?? 0) - view.y) / view.k }
  }

  const onNodeDown = (event: ReactPointerEvent, name: string) => {
    event.stopPropagation()
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    wrapper.current?.setPointerCapture(event.pointerId)
    const body = bodies.current.get(name)
    if (body) body.fixed = true
    drag.current = { kind: "node", name, moved: false }
  }
  const onBackgroundDown = (event: ReactPointerEvent) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    wrapper.current?.setPointerCapture(event.pointerId)
    drag.current = { kind: "pan", sx: event.clientX, sy: event.clientY, vx: view.x, vy: view.y }
  }
  const onMove = (event: ReactPointerEvent) => {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    // Two fingers: pinch to zoom around their midpoint and drag the canvas with them.
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      const last = pinch.current
      pinch.current = { dist, mx, my }
      const box = wrapper.current?.getBoundingClientRect()
      if (last && box) {
        setView((v) => {
          const k = Math.min(2.5, Math.max(0.2, v.k * (dist / last.dist)))
          const px = mx - box.left, py = my - box.top
          return { k, x: px - ((last.mx - box.left - v.x) / v.k) * k, y: py - ((last.my - box.top - v.y) / v.k) * k }
        })
      }
      return
    }
    const current = drag.current
    if (!current) return
    if (current.kind === "pan") { setView((v) => ({ ...v, x: current.vx + event.clientX - current.sx, y: current.vy + event.clientY - current.sy })); return }
    const body = bodies.current.get(current.name)
    if (!body) return
    const point = toWorld(event)
    body.x = point.x; body.y = point.y; body.vx = 0; body.vy = 0
    current.moved = true
    reheat(); publish()
  }
  const onUp = (event: ReactPointerEvent) => {
    pointers.current.delete(event.pointerId)
    pinch.current = null
    const current = drag.current
    if (current?.kind === "node") {
      const body = bodies.current.get(current.name)
      if (body) body.fixed = false
      if (!current.moved) setSelected((value) => (value === current.name ? null : current.name))
    }
    drag.current = null
  }
  const onWheel = (event: ReactWheelEvent) => {
    const box = wrapper.current?.getBoundingClientRect()
    if (!box) return
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1
    setView((v) => {
      const k = Math.min(2.5, Math.max(0.2, v.k * factor))
      const px = event.clientX - box.left, py = event.clientY - box.top
      return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k }
    })
  }

  const focus = selected ? new Set([selected, ...edges.flatMap(({ from, to }) => (from === selected ? [to] : to === selected ? [from] : []))]) : null
  const detail = tables.find((t) => t.name === selected) ?? null
  const referencedBy = detail ? tables.filter((t) => t.columns.some((c) => c.references?.startsWith(`${detail.name}.`))).map((t) => t.name) : []

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputClass} max-w-xs`} placeholder="Filtrar tablas" value={filter} onChange={(event) => setFilter(event.target.value)} />
        <button className={buttonClass} onClick={() => { for (const body of bodies.current.values()) { body.vx = 0; body.vy = 0 } reheat() }}>Recolocar</button>
        <button className={buttonClass} onClick={() => setView((v) => ({ ...v, k: Math.min(2.5, v.k * 1.2) }))}>＋</button>
        <button className={buttonClass} onClick={() => setView((v) => ({ ...v, k: Math.max(0.2, v.k / 1.2) }))}>－</button>
        <span className="text-xs text-neutral-500">{visible.length} tablas · arrastra el fondo para mover, la rueda para acercar, una caja para recolocarla, púlsala para ver el detalle</span>
      </div>
      <Status loading={loading} error={error} />
      <div className={`grid min-h-0 flex-1 gap-3 ${detail ? "lg:grid-cols-[minmax(0,1fr)_340px]" : "grid-cols-1"}`}>
        <div ref={wrapper} onPointerDown={onBackgroundDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} className="relative min-h-[320px] cursor-grab touch-none overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950 active:cursor-grabbing">
          <svg className="h-full w-full select-none">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              <defs>
                <marker id="schema-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#a3a3a3" /></marker>
                <marker id="schema-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#D7A544" /></marker>
              </defs>
              {edges.map(({ from, to, label }) => {
                const a = pos[from], b = pos[to]
                if (!a || !b) return null
                const hot = selected !== null && (from === selected || to === selected)
                // The arrow stops at the border of the target box instead of its centre.
                const dx = b.x - a.x, dy = b.y - a.y
                const scale = Math.min((NODE_W / 2) / (Math.abs(dx) || 1), (NODE_H / 2) / (Math.abs(dy) || 1))
                const ex = b.x - dx * scale, ey = b.y - dy * scale
                const sx = a.x + dx * scale, sy = a.y + dy * scale
                return (
                  <g key={`${from}>${to}`} opacity={focus && !hot ? 0.12 : 1}>
                    <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={hot ? "#D7A544" : "#737373"} strokeWidth={hot ? 2.4 : 1.3} markerEnd={hot ? "url(#schema-arrow-hot)" : "url(#schema-arrow)"} />
                    {hot || !focus ? <text x={(sx + ex) / 2} y={(sy + ey) / 2 - 4} fontSize={9.5} textAnchor="middle" fill={hot ? "#D7A544" : "#737373"}>{label.length > 28 ? `${label.slice(0, 27)}…` : label}</text> : null}
                  </g>
                )
              })}
              {visible.map((table) => {
                const body = pos[table.name]
                if (!body) return null
                const dim = focus && !focus.has(table.name)
                const isSelected = selected === table.name
                return (
                  <g key={table.name} transform={`translate(${body.x - NODE_W / 2} ${body.y - NODE_H / 2})`} opacity={dim ? 0.2 : 1} onPointerDown={(event) => onNodeDown(event, table.name)} className="cursor-pointer">
                    <rect width={NODE_W} height={NODE_H} rx={9} fill="#171717" stroke={isSelected ? "#D7A544" : "#525252"} strokeWidth={isSelected ? 2.5 : 1.2} />
                    <text x={10} y={20} fontSize={13} fontWeight={800} fill="#f5f5f5">{table.name.length > 24 ? `${table.name.slice(0, 23)}…` : table.name}</text>
                    <text x={10} y={37} fontSize={10.5} fill="#a3a3a3">{table.description.length > 30 ? `${table.description.slice(0, 29)}…` : table.description}</text>
                  </g>
                )
              })}
            </g>
          </svg>
        </div>
        {detail ? (
          <DetailPane onClose={() => setSelected(null)}>
            <div className="space-y-3">
              <div><h3 className="text-lg font-black">{detail.name}</h3><p className="text-sm text-neutral-400">{detail.description || "Sin descripción"}</p></div>
              <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Columnas ({detail.columns.length})</p>
                <ul className="space-y-0.5 text-xs">{detail.columns.map((column) => <li key={column.name} className="flex justify-between gap-2"><span className={column.references ? "font-bold text-amber-300" : "text-neutral-200"}>{column.name}{column.references ? ` → ${column.references}` : ""}</span><span className="text-neutral-600">{column.type}</span></li>)}</ul></div>
              <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Referenciada por</p>
                <div className="flex flex-wrap gap-1">{referencedBy.length ? referencedBy.map((name) => <button key={name} className={buttonClass} onClick={() => setSelected(name)}>{name}</button>) : <span className="text-xs text-neutral-500">Ninguna</span>}</div></div>
            </div>
          </DetailPane>
        ) : null}
      </div>
    </div>
  )
}
