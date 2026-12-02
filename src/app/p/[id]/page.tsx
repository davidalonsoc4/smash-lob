import { notFound, redirect } from "next/navigation"
import { decodeProfileShortId } from "@/lib/profileShortLink"

// Short link of a profile (the one in the share QR). It only forwards to the profile screen, which applies the privacy rules.
export default async function ShortProfileLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const userId = decodeProfileShortId(id)
  if (!userId) notFound()
  redirect(`/personal-matches/player/${userId}`)
}
