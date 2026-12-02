"use client"

import { useCallback } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"

// Copies a @username to the clipboard and says so.
export function useCopyHandle() {
  const { tx } = useI18n()
  return useCallback(async (handle: string) => {
    try {
      await navigator.clipboard.writeText(`@${handle}`)
      showActionFeedback({ message: tx("@usuario copiado"), tone: "success" })
    } catch {
      showActionFeedback({ message: tx("No se ha podido copiar el @usuario."), tone: "error" })
    }
  }, [tx])
}
