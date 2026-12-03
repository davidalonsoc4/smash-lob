"use client"

import { useEffect, useRef, useState } from "react"
import { GeneratedImagePreviewModal } from "@/components/images/GeneratedImagePreviewModal"
import { createOrGetSpectatorInvite } from "@/lib/spectatorInvites"
import { useI18n } from "@/i18n/I18nProvider"
import { DEFAULT_SPECTATOR_INVITE_APPEARANCE } from "@/lib/spectatorTheme"
import { getPublicAppBaseUrl, getPublicInviteUrl } from "@/lib/inviteUrls"
import { createOrGetPersonalMatchShareLink } from "@/lib/personalMatchShare"
import { showActionFeedback } from "@/lib/actionFeedback"
import { encodeProfileShortId } from "@/lib/profileShortLink"

type FloatingSpectatorShareButtonProps = {
  leagueId: string
  leagueName: string
  canShareLeague?: boolean
  onGeneratePlayerInvite?: () => Promise<string | null>
  tournamentId?: string
  tournamentName?: string
  /** Friendly match currently open: enables the read-only "Compartir partido" link. */
  personalMatchId?: string
  /** Global profile of another person currently open: enables "Compartir perfil" (link, QR and @username). */
  profile?: { userId: string; handle: string | null; displayName: string }
  inline?: boolean
}

type ShareType = "spectator" | "player" | "app" | "match" | "profile"

const QR_CELL_SIZE = 12
const QR_QUIET_ZONE = QR_CELL_SIZE * 4
const QR_BRAND_COLOR = "#171719"
const QR_ROUNDED_MODULE_INSET = 1.25
const QR_ROUNDED_MODULE_RADIUS = 2.5

type QrMatrix = {
  getModuleCount: () => number
  isDark: (row: number, column: number) => boolean
}

async function loadBrandMarkDataUrl() {
  try {
    const response = await fetch(new URL("/icon-192.png", window.location.origin), { cache: "force-cache" })
    if (!response.ok) return null

    const blob = await response.blob()
    const reader = new FileReader()
    return await new Promise<string | null>((resolve) => {
      reader.onerror = () => resolve(null)
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function isAlignmentPatternAt(qrCode: QrMatrix, centerRow: number, centerColumn: number) {
  for (let rowOffset = -2; rowOffset <= 2; rowOffset += 1) {
    for (let columnOffset = -2; columnOffset <= 2; columnOffset += 1) {
      const isDarkModule = Math.abs(rowOffset) === 2 || Math.abs(columnOffset) === 2 || (rowOffset === 0 && columnOffset === 0)
      if (qrCode.isDark(centerRow + rowOffset, centerColumn + columnOffset) !== isDarkModule) return false
    }
  }

  return true
}

function findAlignmentPatterns(qrCode: QrMatrix) {
  const moduleCount = qrCode.getModuleCount()
  const cells = new Set<string>()
  const centers: Array<{ row: number; column: number }> = []

  for (let row = 8; row < moduleCount - 8; row += 1) {
    for (let column = 8; column < moduleCount - 8; column += 1) {
      if (!isAlignmentPatternAt(qrCode, row, column)) continue
      centers.push({ row, column })
      for (let rowOffset = -2; rowOffset <= 2; rowOffset += 1) {
        for (let columnOffset = -2; columnOffset <= 2; columnOffset += 1) {
          cells.add(`${row + rowOffset},${column + columnOffset}`)
        }
      }
    }
  }

  return { cells, centers }
}

function isQrFunctionModule(row: number, column: number, moduleCount: number, version: number, alignmentCells: Set<string>) {
  const inFinderAndFormatArea = (row < 9 && column < 9)
    || (row < 9 && column >= moduleCount - 8)
    || (row >= moduleCount - 8 && column < 9)
  const inVersionInfoArea = version >= 7 && (
    (row < 6 && column >= moduleCount - 11 && column < moduleCount - 8)
    || (row >= moduleCount - 11 && row < moduleCount - 8 && column < 6)
  )

  return inFinderAndFormatArea
    || inVersionInfoArea
    || row === 6
    || column === 6
    || alignmentCells.has(`${row},${column}`)
}

function createDesignedQrSvg(qrCode: QrMatrix, logoDataUrl: string | null) {
  const moduleCount = qrCode.getModuleCount()
  const version = (moduleCount - 17) / 4
  const svgSize = moduleCount * QR_CELL_SIZE + QR_QUIET_ZONE * 2
  const alignmentPatterns = findAlignmentPatterns(qrCode)
  const squareModules: string[] = []
  const roundedModules: string[] = []

  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (!qrCode.isDark(row, column)) continue

      const x = QR_QUIET_ZONE + column * QR_CELL_SIZE
      const y = QR_QUIET_ZONE + row * QR_CELL_SIZE
      if (isQrFunctionModule(row, column, moduleCount, version, alignmentPatterns.cells)) {
        squareModules.push(`M${x},${y}l${QR_CELL_SIZE},0 0,${QR_CELL_SIZE} -${QR_CELL_SIZE},0 0,-${QR_CELL_SIZE}z `)
      } else {
        const moduleSize = QR_CELL_SIZE - QR_ROUNDED_MODULE_INSET * 2
        roundedModules.push(`<rect x="${x + QR_ROUNDED_MODULE_INSET}" y="${y + QR_ROUNDED_MODULE_INSET}" width="${moduleSize}" height="${moduleSize}" rx="${QR_ROUNDED_MODULE_RADIUS}"/>`)
      }
    }
  }

  const qrMark = `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${svgSize}px" height="${svgSize}px" viewBox="0 0 ${svgSize} ${svgSize}" preserveAspectRatio="xMidYMid meet"><rect width="100%" height="100%" fill="#fff"/><path d="${squareModules.join("")}" fill="${QR_BRAND_COLOR}"/><g fill="${QR_BRAND_COLOR}">${roundedModules.join("")}</g>`
  const qrCenter = (moduleCount - 1) / 2
  const logoCoversAlignmentPattern = alignmentPatterns.centers.some(({ row, column }) => (
    Math.abs(row - qrCenter) <= 6 && Math.abs(column - qrCenter) <= 6
  ))
  if (!logoDataUrl || logoCoversAlignmentPattern) return `${qrMark}</svg>`

  const badgeSize = QR_CELL_SIZE * 8
  const logoSize = QR_CELL_SIZE * 6
  const badgePosition = (svgSize - badgeSize) / 2
  const logoPosition = (svgSize - logoSize) / 2
  const brandMark = `<g aria-label="Smash &amp; Lob"><rect x="${badgePosition}" y="${badgePosition}" width="${badgeSize}" height="${badgeSize}" rx="16" fill="#fff" stroke="#e5e5e5" stroke-width="2"/><image href="${logoDataUrl}" x="${logoPosition}" y="${logoPosition}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/></g>`

  return `${qrMark}${brandMark}</svg>`
}

async function renderQrPng(svg: string): Promise<Blob | null> {
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))

  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error("qr_image_load_failed"))
      image.src = svgUrl
    })
    const size = 1024
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext("2d")
    if (!context) return null
    context.fillStyle = "#fff"
    context.fillRect(0, 0, size, size)
    context.drawImage(image, 0, 0, size, size)
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function ShareIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[15px] w-[15px]"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.59 13.51 15.42 17.49" />
      <path d="M15.41 6.51 8.59 10.49" />
    </svg>
  )
}

export function FloatingSpectatorShareButton(props: FloatingSpectatorShareButtonProps) {
  return <FloatingSpectatorShareButtonForLeague key={`${props.leagueId}:${props.personalMatchId ?? ""}:${props.profile?.userId ?? ""}`} {...props} />
}

function FloatingSpectatorShareButtonForLeague({
  leagueId,
  leagueName,
  canShareLeague = true,
  onGeneratePlayerInvite,
  tournamentId,
  tournamentName,
  personalMatchId,
  profile,
  inline = false,
}: FloatingSpectatorShareButtonProps) {
  const { tx } = useI18n()
  const qrRequestIdRef = useRef(0)
  const [isOpen, setIsOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [qrSvg, setQrSvg] = useState<string | null>(null)
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [shareType, setShareType] = useState<ShareType | "">("")
  const [matchTitle, setMatchTitle] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const copiedTimerRef = useRef<number | null>(null)
  const urls = useRef<Partial<Record<ShareType, string>>>({})
  const isTournament = Boolean(tournamentId)
  const entityName = isTournament ? (tournamentName ?? leagueName) : leagueName
  const heading = shareType === "profile" ? "Perfil de jugador" : shareType === "match" ? "Sigue este partido" : shareType === "spectator" ? (isTournament ? "Seguir este torneo" : "Sigue nuestra liga") : shareType === "player" ? (isTournament ? "Participar en este torneo" : "Únete a nuestra liga") : "Descubre Smash & Lob"
  const description = shareType === "profile" ? "Escanea el QR para abrir este perfil en Smash & Lob." : shareType === "match" ? "Escanea el QR para ver este partido: resultado, jugadores, fecha y lugar." : shareType === "spectator" ? (isTournament ? "Disponible próximamente para seguir este torneo." : "Escanea el QR para seguir los partidos y la clasificación de esta liga.") : shareType === "player" ? (isTournament ? "Escanea el QR, entra con tu cuenta y elige tu perfil de jugador." : "Escanea el QR y entra con tu cuenta para unirte a esta liga como jugador.") : "Escanea el QR para descubrir Smash & Lob y crear tu cuenta."
  const options = ([
    { type: "profile", label: tx("Compartir perfil"), description: tx("Enlace y QR de este perfil, con su @usuario. Quien lo abra entra con su cuenta y ve lo que la privacidad permita."), available: Boolean(profile), disabled: false },
    { type: "match", label: tx("Compartir partido"), description: tx("Cualquiera con el enlace puede ver resultado, jugadores, fecha y lugar. No puede editar nada."), available: Boolean(personalMatchId), disabled: false },
    { type: "spectator", label: tx(isTournament ? "Invitar a seguir el torneo" : "Invitar a seguir la liga"), description: tx(isTournament ? "Disponible próximamente." : "Cualquiera con el enlace puede seguir los partidos y la clasificación. No puede editar nada."), available: canShareLeague, disabled: isTournament },
    { type: "player", label: tx(isTournament ? "Invitar a jugar en el torneo" : "Invitar a jugar en la liga"), description: tx(isTournament ? "Quien lo abra entra con su cuenta y elige su perfil de jugador." : "Quien lo abra entra con su cuenta y se une a la liga como jugador."), available: canShareLeague && Boolean(onGeneratePlayerInvite), disabled: false },
    { type: "app", label: tx("Compartir Smash & Lob"), description: tx("Quien lo abra puede conocer la app y crear su cuenta."), available: true, disabled: false },
  ] as const).filter(option => option.available || (isTournament && option.type === "spectator"))

  useEffect(() => () => {
    qrRequestIdRef.current += 1
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current)
  }, [])

  async function selectShareType(type: ShareType | "") {
    const requestId = ++qrRequestIdRef.current
    setShareType(type)
    setQrSvg(null)
    setInviteUrl(null)
    setIsGenerating(false)
    setError(false)
    if (!type || (type === "match" ? !personalMatchId : type === "profile" ? !profile : type !== "app" && !canShareLeague) || (type === "player" && !onGeneratePlayerInvite)) return
    setIsGenerating(true)

    try {
      let url = urls.current[type]
      if (!url) {
        if (type === "app") url = getPublicAppBaseUrl()
        else if (type === "profile") {
          const shortId = encodeProfileShortId(profile!.userId)
          if (!shortId) throw new Error("profile_link_failed")
          url = new URL(`/p/${shortId}`, getPublicAppBaseUrl()).toString()
        }
        else if (type === "match") {
          const link = await createOrGetPersonalMatchShareLink(personalMatchId!)
          url = link.url
          if (qrRequestIdRef.current === requestId) setMatchTitle(link.title ?? null)
        }
        else if (type === "spectator") url = (await createOrGetSpectatorInvite(leagueId, DEFAULT_SPECTATOR_INVITE_APPEARANCE)).url
        else {
          const code = await onGeneratePlayerInvite!()
          if (!code) throw new Error("invite_failed")
          url = code.startsWith("http") ? code : getPublicInviteUrl(code)
        }
        urls.current[type] = url
      }
      if (qrRequestIdRef.current !== requestId) return
      const { default: createQrCode } = await import("qrcode-generator")
      const qrCode = createQrCode(0, "H")
      qrCode.addData(url, "Byte")
      qrCode.make()
      const logoDataUrl = await loadBrandMarkDataUrl()
      if (qrRequestIdRef.current !== requestId) return
      setQrSvg(createDesignedQrSvg(qrCode, logoDataUrl))
      setInviteUrl(url)
    } catch {
      if (qrRequestIdRef.current === requestId) setError(true)
    } finally {
      if (qrRequestIdRef.current === requestId) setIsGenerating(false)
    }
  }

  async function downloadQr() {
    if (!qrSvg) return

    // PNG opens and shares everywhere on a phone; SVG stays as the fallback if the canvas fails.
    const png = await renderQrPng(qrSvg)
    const blobUrl = URL.createObjectURL(png ?? new Blob([qrSvg], { type: "image/svg+xml;charset=utf-8" }))
    const link = document.createElement("a")
    const leagueSlug = leagueName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    link.href = blobUrl
    link.download = `smash-lob-${shareType === "app" ? "app" : shareType === "match" ? "partido" : shareType === "profile" ? "perfil" : leagueSlug || "liga"}-qr-${shareType}.${png ? "png" : "svg"}`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000)
  }

  async function copyInviteLink() {
    if (!inviteUrl) return

    try {
      await navigator.clipboard.writeText(inviteUrl)
      showActionFeedback({ message: tx("Enlace copiado"), tone: "success" })
      setCopied(true)
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2_500)
    } catch {
      showActionFeedback({ message: tx("No se ha podido compartir el enlace."), tone: "error" })
    }
  }

  async function copyProfileHandle() {
    if (!profile?.handle) return
    try {
      await navigator.clipboard.writeText(`@${profile.handle}`)
      showActionFeedback({ message: tx("@usuario copiado"), tone: "success" })
    } catch {
      showActionFeedback({ message: tx("No se ha podido copiar el @usuario."), tone: "error" })
    }
  }

  async function shareInvite() {
    if (!inviteUrl) return

    if (navigator.share) {
      try {
        await navigator.share({
          title: tx(shareType === "app" ? "Compartir Smash & Lob" : heading),
          text: tx(description),
          url: inviteUrl,
        })
        showActionFeedback({ message: tx("Enlace compartido"), tone: "success" })
        return
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return
      }
    }

    try {
      await navigator.clipboard.writeText(inviteUrl)
      showActionFeedback({ message: tx("Enlace copiado"), tone: "success" })
    } catch {
      showActionFeedback({ message: tx("No se ha podido compartir el enlace."), tone: "error" })
    }
  }

  return (
    <div className="relative z-50 shrink-0">
      <button
        type="button"
        data-tour="floating-share-spectators"
        onClick={() => { setIsOpen(true); if (options.length === 1) void selectShareType(options[0].type) }}
        disabled={isGenerating}
        aria-label={tx("Compartir invitación")}
        title={tx("Compartir invitación")}
        aria-busy={isGenerating}
        className={`${inline ? "inline-flex min-h-10 w-full rounded-xl px-3 text-sm font-black" : "app-floating-control h-[34px] w-[34px] rounded-full"} flex items-center justify-center gap-2 border border-neutral-200 bg-white/90 text-neutral-600 shadow-sm backdrop-blur transition active:scale-[0.96] active:bg-neutral-100 disabled:cursor-wait disabled:opacity-60`}
      >
        <ShareIcon />
        {inline ? tx("Compartir invitación") : null}
      </button>

      <GeneratedImagePreviewModal
        open={isOpen}
        title={shareType === "profile" && profile ? profile.displayName : shareType === "app" || (!canShareLeague && shareType !== "match") ? "Smash & Lob" : shareType === "match" ? (matchTitle ?? tx("Partido amistoso")) : entityName}
        description={shareType ? tx(description) : tx("Elige qué quieres compartir.")}
        qrHeading={shareType ? tx(heading) : tx("Compartir")}
        qrCaption={tx(shareType === "app" ? "Escanea para abrir Smash & Lob" : shareType === "match" ? "Escanea para abrir el partido" : shareType === "profile" ? "Escanea para abrir el perfil" : isTournament ? "Escanea para abrir el torneo" : "Escanea para abrir la liga")}
        showActions={Boolean(shareType)}
        beforePreview={!shareType ? <div className="space-y-3" role="group" aria-label={tx("Qué quieres compartir")}>
          {options.map((option) => (
            <button key={option.type} type="button" aria-label={option.label} aria-describedby={`share-${option.type}-description`} disabled={option.disabled} onClick={() => void selectShareType(option.type)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-3 text-left text-sm text-neutral-950 transition active:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50">
              <span><span className="block font-black">{option.label}</span><span id={`share-${option.type}-description`} className="mt-1 block text-xs leading-5 text-neutral-500">{option.description}</span></span><span aria-hidden="true">›</span>
            </button>
          ))}
        </div> : shareType === "profile" && profile?.handle ? <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2" data-share-handle><span className="min-w-0 truncate text-sm font-black text-neutral-950">@{profile.handle}</span><button type="button" onClick={() => void copyProfileHandle()} aria-label={tx("Copiar @usuario")} title={tx("Copiar @usuario")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-center text-neutral-900 transition active:scale-95"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg></button></div> : shareType === "player" ? <p className="mb-3 text-xs text-neutral-500">{tx("Se renueva el enlace de jugadores; las invitaciones anteriores dejan de ser válidas.")}</p> : null}
        previewUrl={qrSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}` : null}
        loading={isGenerating}
        error={error}
        errorMessage={tx("No se ha podido generar el código QR.")}
        previewAlt={`${tx(heading)} · ${shareType === "profile" && profile ? profile.displayName : shareType === "app" ? "Smash & Lob" : shareType === "match" ? tx("Partido amistoso") : entityName}`}
        variant="spectator-qr"
        portalToBody
        busyAction={null}
        onClose={() => {
          setIsOpen(false)
          qrRequestIdRef.current += 1
          setShareType("")
          setQrSvg(null)
          setInviteUrl(null)
          setError(false)
          setIsGenerating(false)
        }}
        copied={copied}
        onDownload={downloadQr}
        onShare={shareInvite}
        onCopy={copyInviteLink}
      />
    </div>
  )
}
