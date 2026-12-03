/** Branded QR (rounded modules, Smash & Lob mark) shared by every "share" surface. Client only. */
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

export async function renderQrPng(svg: string): Promise<Blob | null> {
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

/** Designed QR for any URL, as an SVG string. */
export async function createDesignedQrSvgForUrl(url: string) {
  const { default: createQrCode } = await import("qrcode-generator")
  const qrCode = createQrCode(0, "H")
  qrCode.addData(url, "Byte")
  qrCode.make()
  const logoDataUrl = await loadBrandMarkDataUrl()
  return createDesignedQrSvg(qrCode, logoDataUrl)
}
