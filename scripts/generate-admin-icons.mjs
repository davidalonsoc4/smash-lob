// Generates the icons of the administration console PWAs (PROD: gold shield, PRE: same with the red PRE ribbon).
import sharp from "sharp"

const shield = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path d="M256 70 L400 124 V250 C400 340 338 410 256 446 C174 410 112 340 112 250 V124 Z" fill="#D7A544"/>
    <path d="M256 70 L400 124 V250 C400 340 338 410 256 446 Z" fill="#B98A2E"/>
    <text x="256" y="312" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="190" text-anchor="middle" fill="#0a0a0a">A</text>
  </g>`
const ribbon = `<g transform="rotate(-18 256 400)"><rect x="-60" y="360" width="640" height="78" fill="#dc3a3a"/><text x="256" y="415" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="54" text-anchor="middle" fill="#fff" letter-spacing="8">PRE</text></g>`

function svg({ pre, maskable }) {
  const bg = maskable ? `<rect width="512" height="512" fill="#0a0a0a"/>` : `<rect x="16" y="16" width="480" height="480" rx="108" fill="#0a0a0a"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${bg}${shield(maskable ? 0.78 : 0.95)}${pre ? ribbon : ""}</svg>`
}

for (const pre of [false, true]) {
  const tag = pre ? "admin-pre" : "admin"
  const normal = Buffer.from(svg({ pre, maskable: false }))
  const maskable = Buffer.from(svg({ pre, maskable: true }))
  await sharp(normal).resize(512, 512).png().toFile(`public/icon-${tag}-512.png`)
  await sharp(normal).resize(192, 192).png().toFile(`public/icon-${tag}-192.png`)
  await sharp(maskable).resize(512, 512).png().toFile(`public/icon-maskable-${tag}-512.png`)
  await sharp(maskable).resize(180, 180).png().toFile(`public/apple-touch-icon-${tag}.png`)
  await sharp(normal).resize(32, 32).png().toFile(`public/favicon-${tag}-32x32.png`)
}

// Small favicons for the browser tab.
for (const pre of [false, true]) {
  const tag = pre ? "admin-pre" : "admin"
  await sharp(Buffer.from(svg({ pre, maskable: false }))).resize(16, 16).png().toFile(`public/favicon-${tag}-16x16.png`)
}
