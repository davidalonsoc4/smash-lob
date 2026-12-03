import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { FeedbackToast } from "@/components/ui/FeedbackToast"
import { useI18n } from "@/i18n/I18nProvider"
import { useRapidLive } from "@/hooks/useRapidLive"
import { readRapidLive } from "@/lib/rapidLiveSession"
import { canFloatRapidWindow, canShowRapidFullscreen, openRapidFullscreen, openRapidWindow, prepareRapidFloating } from "@/lib/rapidFloatingVideo"
import { getRapidLiveState } from "@/lib/rapidTournamentTiming"
import { formatRemaining, getTournamentPhaseLabel } from "@/lib/rapidPhaseText"
import styles from "./Tournament.module.css"

const never = () => () => {}
const no = () => false

/** Takes the followed tournament's clock out of the page: floating, or filling the screen. */
export function RapidFloatButtons({ startedAt }: { startedAt: string }) {
  const { tx } = useI18n()
  const following = useRapidLive().tournament?.startedAt === startedAt
  const floats = useSyncExternalStore(never, canFloatRapidWindow, no)
  const fills = useSyncExternalStore(never, canShowRapidFullscreen, no)
  const [failed, setFailed] = useState(false)
  // Reads the store each time, so it keeps counting after this screen is left.
  const frame = useCallback(() => {
    const tournament = readRapidLive().tournament
    if (!tournament) return null
    const phase = getRapidLiveState(tournament.startedAt, Date.now() + tournament.clockOffset, tournament.config, tournament.releases)
    return phase ? { label: getTournamentPhaseLabel(phase, tx), time: formatRemaining(phase.remaining) } : null
  }, [tx])
  const ready = following && (floats || fills)
  useEffect(() => { if (ready) prepareRapidFloating(frame) }, [ready, frame])
  if (!ready) return null
  const open = (action: () => Promise<boolean>) => { setFailed(false); void action().then((ok) => setFailed(!ok)) }
  return <div className="mt-3 space-y-2">
    <div className="flex flex-wrap justify-center gap-2">
      {floats ? <button type="button" className={styles.secondary} onClick={() => open(openRapidWindow)}>{tx("Ventana flotante")}</button> : null}
      {fills ? <button type="button" className={styles.secondary} onClick={() => open(openRapidFullscreen)}>{tx("Pantalla completa")}</button> : null}
    </div>
    {fills && floats ? <p className={styles.help}>{tx("Si vas al inicio del móvil desde pantalla completa, el reloj se queda flotando.")}</p> : null}
    <FeedbackToast when={failed} message={tx("No se ha podido abrir. Vuelve a pulsarlo.")} />
  </div>
}
