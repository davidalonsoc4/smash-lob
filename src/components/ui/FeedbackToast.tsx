"use client"

import { useEffect } from "react"
import { showActionFeedback } from "@/lib/actionFeedback"

/**
 * Drops the inline error/confirmation line a panel used to print (which made the panel grow) and shows the
 * translucent floating notice instead. Put it where the old line was: it renders nothing and fires when `when`
 * turns on (or the message changes while it stays on).
 */
export function FeedbackToast({ when, message, tone = "error" }: { when: unknown; message: string; tone?: "success" | "error" | "info" }) {
  const active = Boolean(when)
  useEffect(() => {
    if (active && message) showActionFeedback({ message, tone })
  }, [active, message, tone])
  return null
}
