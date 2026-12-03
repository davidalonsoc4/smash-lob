import { useState } from "react"
import { FeedbackToast } from "@/components/ui/FeedbackToast"
import { DialogCloseButton, FloatingDialog } from "@/components/ui/FloatingDialog"
import { useI18n } from "@/i18n/I18nProvider"
import type { RapidRoundFollowUp } from "@/lib/rapidRoundFollowUp"
import { parseTournamentPoints } from "@/lib/tournamentResult"
import { scoreFieldProps } from "./TournamentMatchResult"
import styles from "./Tournament.module.css"

type DialogMatch = { id: string; courtName: string; court: number; teamA: readonly string[]; teamB: readonly string[]; scoreA: number | null; scoreB: number | null }
type Score = [string, string]
const text = (value: number | null) => value === null ? "" : String(value)

export function RoundResultsDialog({ tournamentId, followUp, matches, onClose, onChanged, onDone }: { tournamentId: string; followUp: RapidRoundFollowUp; matches: DialogMatch[]; onClose: () => void; onChanged: () => void; onDone: (mode: RapidRoundFollowUp["mode"]) => void }) {
  const { tx } = useI18n()
  const { round, mode } = followUp
  const [typed, setTyped] = useState<Record<string, Score>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  // Untouched matches follow the latest saved result, even if another device recorded it.
  const scoreOf = (match: DialogMatch): Score => typed[match.id] ?? [text(match.scoreA), text(match.scoreB)]
  const base = `/api/tournaments/${encodeURIComponent(tournamentId)}`
  const title = `${tx("Ronda")} ${round} ${tx("terminada")}`
  const action = mode === "generate" ? `${tx("Guardar y generar ronda")} ${round + 1}` : mode === "finish" ? tx("Guardar y finalizar torneo") : tx("Guardar resultados")
  async function submit() {
    const changes: Array<{ id: string; scoreA: number; scoreB: number }> = []
    for (const match of matches) {
      const [a, b] = scoreOf(match)
      if (mode === "save" && !a.trim() && !b.trim()) continue
      const score = a.trim() && b.trim() ? parseTournamentPoints(Number(a), Number(b)) : null
      if (!score) { setError(tx(mode === "save" ? "Completa los dos números de cada partido que anotes. La suma debe ser mayor que cero." : "Anota el resultado de todos los partidos. La suma debe ser mayor que cero.")); return }
      if (score.a !== match.scoreA || score.b !== match.scoreB) changes.push({ id: match.id, scoreA: score.a, scoreB: score.b })
    }
    setBusy(true); setError("")
    try {
      for (const { id, ...score } of changes) {
        const response = await fetch(`${base}/matches/${encodeURIComponent(id)}/result`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(score) })
        if (!response.ok) { setError(tx("No se ha podido guardar el resultado.")); onChanged(); return }
      }
      if (mode !== "save") {
        const response = await fetch(`${base}/${mode === "generate" ? "next-round" : "finish"}`, { method: "POST" })
        if (!response.ok) { setError(tx(mode === "generate" ? "Los resultados se han guardado, pero no se ha podido generar la ronda. Vuelve a intentarlo." : "Los resultados se han guardado, pero no se ha podido finalizar. Vuelve a intentarlo.")); onChanged(); return }
      }
      onDone(mode)
    } catch { setError(tx("No se ha podido completar la acción. Comprueba tu conexión e inténtalo de nuevo.")); onChanged() }
    finally { setBusy(false) }
  }
  return <FloatingDialog open onClose={onClose} title={title} busy={busy}>
    <form className={`${styles.theme} ${styles.resultsDialog}`} data-round-results={round} data-score-scope onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <div className="flex items-center justify-between gap-2"><h2>{title}</h2><DialogCloseButton onClick={onClose} disabled={busy} /></div>
      <p className={styles.help}>{tx(mode === "generate" ? "Anota los resultados para generar la siguiente ronda. Después ya no podrás corregirlos." : mode === "finish" ? "Anota los resultados para cerrar el torneo. Después ya no podrás corregirlos." : "Anota los resultados de la ronda.")}</p>
      {matches.map((match) => {
        const score = scoreOf(match), pairs = [match.teamA, match.teamB]
        const typedScore = score[0].trim() && score[1].trim() ? parseTournamentPoints(Number(score[0]), Number(score[1])) : null
        const winner = !typedScore || typedScore.a === typedScore.b ? -1 : typedScore.a > typedScore.b ? 0 : 1
        return <div key={match.id} role="group" aria-labelledby={`results-court-${match.id}`} className={styles.resultsMatch}>
          <div className={styles.resultsHeading}><span id={`results-court-${match.id}`}>{tx("Pista")} {match.court}</span><span aria-hidden="true">{tx("Puntos")}</span></div>
          {pairs.map((names, side) => <label key={side} className={styles.resultsTeam}>
            <span className={styles.resultsNames}>{names.map((name, index) => <span key={index}>{name}</span>)}</span>
            <span className={styles.resultsTrophy}>{winner === side ? <svg role="img" aria-label={tx("Pareja ganadora")} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3h8v6a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 13v5m-4 3h8m-7-3h6v3H9z" /></svg> : null}</span>
            <input aria-label={`${tx("Puntos de")} ${names.join(" / ")}`} {...scoreFieldProps((value) => { setTyped((current) => { const next: Score = [...(current[match.id] ?? score)]; next[side] = value; return { ...current, [match.id]: next } }); setError("") })} disabled={busy} value={score[side]} />
          </label>)}
        </div>
      })}
      <FeedbackToast when={error} message={error ?? ""} />
      <button type="submit" data-score-submit className={`${styles.primary} w-full`} disabled={busy}>{busy ? tx("Guardando…") : action}</button>
      <button type="button" className={`${styles.secondary} w-full`} disabled={busy} onClick={onClose}>{tx("Ahora no")}</button>
    </form>
  </FloatingDialog>
}
