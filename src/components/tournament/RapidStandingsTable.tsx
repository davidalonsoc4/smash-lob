import type { CSSProperties } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import type { RankingRests, RankingRow } from "@/lib/tournamentRanking"
import styles from "./Tournament.module.css"

const signed = (value: number) => value > 0 ? `+${value}` : String(value)

// Everything a phone needs fits without sideways scrolling: the record goes under each name.
export function RapidStandingsTable({ tournamentName, title, subtitle, rows, restsOf, openRound, dynamic, fixed, selfId }: { tournamentName: string; title: string; subtitle: string; rows: RankingRow[]; restsOf: (playerId: string) => RankingRests; openRound?: number; dynamic: boolean; fixed: boolean; selfId?: string }) {
  const { tx, locale } = useI18n()
  const [won, drawn, lost] = tx("V/E/D").split("/")
  const decimal = new Intl.NumberFormat(locale === "eu" ? "eu-ES" : locale === "en" ? "en-GB" : "es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  // A fixed pair always rests together.
  const ranked = rows.map((row) => ({ row, rests: restsOf(row.playerIds[0]) }))
  const showRests = ranked.some(({ rests }) => rests.done || rests.now || rests.pending)
  const restingNow = `${tx("Descansa en la ronda")} ${openRound}`
  const dots = (count: number, kind: string) => Array.from({ length: count }, (_, index) => <span key={`${kind}-${index}`} className={`${styles.restDot} ${kind}`} />)
  return <section className={styles.panel} aria-labelledby="tournament-standings">
    <header className={styles.standingsHeader}><h1 className={styles.standingsTournament}>{tournamentName}</h1><h2 id="tournament-standings" className="type-panel-title font-black">{title}</h2><p className={styles.help}>{subtitle}</p></header>
    <table className={styles.standingsTable}>
      <thead><tr>
        <th className={styles.standingPosition}><span aria-hidden="true">#</span><span className="sr-only">{tx("Pos.")}</span></th>
        <th>{tx(fixed ? "Pareja" : "Jugador")}</th>
        {showRests ? <th className={styles.standingRests}>{tx("Descansos")}</th> : null}
        <th className={styles.standingScore}>{dynamic ? <><span aria-hidden="true">{tx("Rend.")}</span><span className="sr-only">{tx("Rendimiento")}</span></> : tx("% medio")}</th>
      </tr></thead>
      <tbody>{ranked.map(({ row, rests }) => { const total = rests.done + Number(rests.now) + rests.pending, own = Boolean(selfId && row.playerIds.includes(selfId)); return <tr key={row.id} className={[row.position === 1 ? styles.standingLeader : "", own ? styles.standingSelf : ""].filter(Boolean).join(" ") || undefined} aria-current={own || undefined}>
        <td className={styles.standingPosition}>{row.position}</td>
        <td>
          {row.names.map((name, index) => <span key={index} className={styles.standingName}>{name}</span>)}
          <span className={styles.standingRecord}>{row.wins}{won} {row.draws}{drawn} {row.losses}{lost} · {row.pointsFor}-{row.pointsAgainst} · {signed(row.pointsFor - row.pointsAgainst)}</span>
        </td>
        {showRests ? <td className={styles.standingRests}><span role="img" className={styles.restDots} style={{ "--dots": total > 5 ? Math.ceil(total / 2) : total } as CSSProperties} aria-label={[`${tx("Descansos cumplidos")}: ${rests.done}`, rests.now ? restingNow : "", `${tx("Descansos pendientes")}: ${rests.pending}`].filter(Boolean).join(" · ")}>{dots(rests.done, styles.restDone)}{dots(Number(rests.now), styles.restNow)}{dots(rests.pending, styles.restPending)}</span></td> : null}
        <td className={styles.standingScore}>{decimal.format(row.score)}</td>
      </tr> })}</tbody>
    </table>
    {showRests ? <ul className={styles.standingsLegend}>
      <li><span aria-hidden="true" className={`${styles.restDot} ${styles.restDone}`} />{tx("Ya descansado")}</li>
      {openRound ? <li><span aria-hidden="true" className={`${styles.restDot} ${styles.restNow}`} />{restingNow}</li> : null}
      <li><span aria-hidden="true" className={`${styles.restDot} ${styles.restPending}`} />{tx("Pendiente")}</li>
    </ul> : null}
  </section>
}
