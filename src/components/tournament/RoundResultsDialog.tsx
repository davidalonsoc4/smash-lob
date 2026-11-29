import { useState } from "react"
import { DialogCloseButton, FloatingDialog } from "@/components/ui/FloatingDialog"
import { useI18n } from "@/i18n/I18nProvider"
import type { RapidRoundFollowUp } from "@/lib/rapidRoundFollowUp"
import { parseTournamentPoints } from "@/lib/tournamentResult"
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
    <form className={`${styles.theme} ${styles.resultsDialog}`} data-round-results={round} onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <div className="flex items-center justify-between gap-2"><h2>{title}</h2><DialogCloseButton onClick={onClose} disabled={busy} /></div>
      <p className={styles.help}>{tx(mode === "generate" ? "Anota los resultados para generar la siguiente ronda. Después ya no podrás corregirlos." : mode === "finish" ? "Anota los resultados para cerrar el torneo. Después ya no podrás corregirlos." : "Anota los resultados de la ronda.")}</p>
      {matches.map((match) => {
        const score = scoreOf(match), teams = [match.teamA.join(" / "), match.teamB.join(" / ")]
        return <fieldset key={match.id} className={styles.resultsMatch}>
          <legend className="type-caption font-black">{tx("Pista")} {match.court}</legend>
          {teams.map((team, side) => <label key={side} className={styles.resultsTeam}><span>{team}</span><input aria-label={`${tx("Puntos de")} ${team}`} className={`${styles.field} text-center text-xl font-black tabular-nums`} type="number" min="0" max="2147483647" step="1" inputMode="numeric" disabled={busy} value={score[side]} onChange={(event) => { const next: Score = [score[0], score[1]]; next[side] = event.target.value; setTyped((current) => ({ ...current, [match.id]: next })); setError("") }} /></label>)}
        </fieldset>
      })}
      {error ? <p role="alert" className="text-sm font-semibold text-red-700">{error}</p> : null}
      <button type="submit" className={`${styles.primary} w-full`} disabled={busy}>{busy ? tx("Guardando…") : action}</button>
      <button type="button" className={`${styles.secondary} w-full`} disabled={busy} onClick={onClose}>{tx("Ahora no")}</button>
    </form>
  </FloatingDialog>
}
