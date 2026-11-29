import type { Metadata } from "next"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"
import { isAvatarLabRequestContext } from "@/lib/serverAvatarLabAccess"

export const metadata: Metadata = {
  title: "Prueba en segundo plano",
  robots: { index: false, follow: false },
}

// The same PRE and local gate as the avatar laboratory.
export default async function TimerLabLayout({ children }: { children: ReactNode }) {
  if (!(await isAvatarLabRequestContext())) notFound()
  return children
}
