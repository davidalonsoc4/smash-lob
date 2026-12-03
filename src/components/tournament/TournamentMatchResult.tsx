import { useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { parseTournamentPoints } from "@/lib/tournamentResult"
import styles from "./Tournament.module.css"
import { FeedbackToast } from "@/components/ui/FeedbackToast"

export type TournamentMatchPreview = { id: string; court: number; teamA: readonly string[]; teamB: readonly string[]; scoreA: number | null; scoreB: number | null }
const scoreLabel = (a: number | null,b: number | null) => a === null || b === null ? "—" : `${a}–${b}`

function focusNextScore(field: HTMLInputElement) {
  const stops = Array.from(field.closest("[data-score-scope]")?.querySelectorAll<HTMLElement>("[data-score-field], [data-score-submit]") ?? [])
  stops[stops.indexOf(field) + 1]?.focus()
}
// Typing a two-figure score, or pressing Enter, jumps to the next one so a round needs no extra taps.
export function scoreFieldProps(change: (value: string) => void) {
  return {
    "data-score-field": true, type: "number", min: "0", max: "2147483647", step: "1", inputMode: "numeric" as const, enterKeyHint: "next" as const,
    className: `${styles.field} ${styles.scoreField}`,
    onFocus: (event: FocusEvent<HTMLInputElement>) => event.target.select(),
    onChange: (event: ChangeEvent<HTMLInputElement>) => { const { value } = event.target; change(value); if (value.length === 2 && (event.nativeEvent as InputEvent).inputType?.startsWith("insert")) focusNextScore(event.target) },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") { event.preventDefault(); focusNextScore(event.currentTarget) } },
  }
}

export function TournamentMatchResult({ tournamentId, match, status, onSaved, canManage, title, onSaveResult }: { tournamentId: string; match: TournamentMatchPreview; status: "draft" | "in_progress" | "finished"; onSaved: () => void; canManage: boolean; title?: string; onSaveResult?: (scoreA: number, scoreB: number) => Promise<string | null> }) {
  const { tx } = useI18n()
  const [scoreA, setScoreA] = useState(match.scoreA === null ? "" : String(match.scoreA))
  const [scoreB, setScoreB] = useState(match.scoreB === null ? "" : String(match.scoreB))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [editing, setEditing] = useState(false)
  const canEdit = canManage && status === "in_progress"
  async function save() {
    const a = Number(scoreA), b = Number(scoreB)
    if (!scoreA.trim() || !scoreB.trim() || !parseTournamentPoints(a,b)) { setError(tx("Introduce dos números enteros no negativos y una suma mayor que cero.")); return }
    setBusy(true); setError("")
    try {
      if (onSaveResult) {
        const message = await onSaveResult(a,b)
        if (message) { setError(message); return }
      } else {
        const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/matches/${encodeURIComponent(match.id)}/result`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scoreA: a, scoreB: b }) })
        if (!response.ok) { setError(tx("No se ha podido guardar el resultado.")); return }
      }
      setEditing(false)
      onSaved()
    } catch { setError(tx("No se ha podido guardar el resultado.")) }
    finally { setBusy(false) }
  }
  return <article className={styles.match} data-tournament-match={match.id} aria-label={`${title ?? `${tx("Pista")} ${match.court}`}: ${match.teamA.join(" / ")} ${tx("contra")} ${match.teamB.join(" / ")}`}>
    <div className={styles.matchHeader}><p className={`${styles.courtBadge} type-caption font-black`}>{title ?? `${tx("Pista")} ${match.court}`}</p>{match.scoreA !== null && match.scoreB !== null ? <p className={styles.score}>{scoreLabel(match.scoreA, match.scoreB)}</p> : <span className={styles.chip}>{tx("Pendiente")}</span>}</div>
    <div className={styles.teams}>
      <div className={styles.team}>{match.teamA.map((name, index) => <p key={index} className={`${styles.playerName} type-player-name`}>{name}</p>)}</div>
      <span className={styles.versus} aria-label={tx("contra")}>vs</span>
      <div className={styles.team}>{match.teamB.map((name, index) => <p key={index} className={`${styles.playerName} type-player-name`}>{name}</p>)}</div>
    </div>
    {canEdit ? <div className={styles.resultEditor}>{editing ? <div data-score-scope><div className="grid grid-cols-[minmax(0,1fr)_1.2rem_minmax(0,1fr)] items-center gap-1"><label className="sr-only" htmlFor={`score-a-${match.id}`}>{tx("Puntos de")} {match.teamA.join(" / ")}</label><input id={`score-a-${match.id}`} {...scoreFieldProps(setScoreA)} value={scoreA} /><span className="text-center font-black">–</span><label className="sr-only" htmlFor={`score-b-${match.id}`}>{tx("Puntos de")} {match.teamB.join(" / ")}</label><input id={`score-b-${match.id}`} {...scoreFieldProps(setScoreB)} value={scoreB} /></div><div className="mt-2 flex gap-2"><button type="button" className={`${styles.secondary} flex-1`} onClick={() => setEditing(false)} disabled={busy}>{tx("Cancelar")}</button><button type="button" data-score-submit className={`${styles.primary} flex-1`} onClick={() => void save()} disabled={busy}>{busy ? tx("Guardando…") : tx("Guardar resultado")}</button></div><FeedbackToast when={error} message={error ?? ""} /></div> : <button type="button" className={`${styles.secondary} w-full`} aria-expanded={false} onClick={() => { setScoreA(match.scoreA === null ? "" : String(match.scoreA)); setScoreB(match.scoreB === null ? "" : String(match.scoreB)); setEditing(true) }}>{tx(match.scoreA === null ? "Registrar resultado" : "Corregir resultado")}</button>}</div> : null}
  </article>
}
