import { CalendarEventButton } from "@/components/calendar/CalendarEventButton"
import { DialogOptionIcon } from "@/components/ui/FloatingDialog"
import type { PreseasonOpening } from "@/lib/preseasonSecrets"
import { useI18n } from "@/i18n/I18nProvider"
export function PreseasonOpeningCalendarButton({ leagueName, seasonName, opening }: { leagueName: string; seasonName: string; opening: PreseasonOpening }) {
  const { tx } = useI18n()
  const label = tx("Añadir Jornada 1 al calendario")
  return <CalendarEventButton label={label} className="preseason-secrets-calendar flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-black" event={{ title: tx("Jornada 1") + " · " + leagueName, description: leagueName + " - " + seasonName + "\n" + tx("Jornada 1") + "\n" + tx("Los emparejamientos estarán disponibles cuando comience la temporada."), start: opening.startsAt, end: opening.endsAt, location: opening.calendarLocation }}><DialogOptionIcon kind="calendar" />{label}</CalendarEventButton>
}
