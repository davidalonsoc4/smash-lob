import { translateLeagueText } from "@/i18n/leagueText"
import { readRapidLive, toggleRapidSound } from "./rapidLiveSession"
import { playRapidAudio, type RapidSpeech } from "./rapidTournamentAudio"

/** A fixed announcement in every language the alerts can speak. */
export function rapidSpeech(source: string): RapidSpeech {
  return Object.fromEntries((["es", "en", "eu"] as const).map((lang) => [lang, translateLeagueText(lang, source)]))
}

/** The followed tournament's alerts switch: turning them on says so out loud. */
export async function switchRapidAlerts(locale: string) {
  const ok = await toggleRapidSound()
  const { tournament, settings } = readRapidLive()
  if (ok && tournament) playRapidAudio(tournament.id, rapidSpeech("Avisos sonoros activados"), locale, false, settings)
}
