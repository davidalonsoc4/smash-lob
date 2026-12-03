"use client"

/**
 * The one big button under the scoreboard of a match (league and friendly): "Registrar resultado" or, when the other
 * team's result waits for you, "Confirmar resultado". It opens a bottom sheet; nothing is validated by date here.
 */
export function MatchResultButton({ label, onClick, tour }: { label: string; onClick: () => void; tour?: string }) {
  return (
    <button
      type="button"
      data-tour={tour}
      data-result-button
      onClick={onClick}
      className="app-action-button flex min-h-12 w-full items-center justify-center rounded-2xl px-4 text-center text-base font-black shadow-sm transition active:scale-[0.99]"
      style={{ background: "var(--app-accent, #b8860b)", color: "var(--competition-accent-contrast, #fff)", borderColor: "transparent" }}
    >
      {label}
    </button>
  )
}
