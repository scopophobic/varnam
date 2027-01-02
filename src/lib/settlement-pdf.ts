import { agency } from './invoice'
import {
  formatLongDate,
  formatSealDate,
  normalizeReviewUrl,
  validateSettlement,
  type SettlementDraft,
} from './settlement'

const PAGE = { width: 620, height: 877, left: 52, right: 568 }
const PDF_PT = { width: 595.28, height: 841.89 }

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The Varnam logo could not be loaded.'))
    image.src = src
  })
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number, color: string) {
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2
    const r = i % 2 === 0 ? outerR : innerR
    const px = cx + Math.cos(angle) * r
    const py = cy + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function drawPaidSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sealDate: string,
  color: string,
  sansFont: string,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.14)
  ctx.strokeStyle = color
  ctx.fillStyle = color

  // Outer & inner concentric rings
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(0, 0, 48, 0, Math.PI * 2)
  ctx.stroke()

  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.arc(0, 0, 41.5, 0, Math.PI * 2)
  ctx.stroke()

  // Center horizontal rule bars flanking text
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(-34, -13)
  ctx.lineTo(34, -13)
  ctx.moveTo(-34, 15)
  ctx.lineTo(34, 15)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Tiny top star accent
  drawStar(ctx, 0, -26, 4, 1.8, color)

  ctx.font = `700 12.5px ${sansFont}`
  ctx.fillText('PAID', 0, -4)
  ctx.font = `700 9px ${sansFont}`
  ctx.fillText('IN FULL', 0, 7.5)

  ctx.font = `600 7.5px ${sansFont}`
  ctx.fillText(sealDate, 0, 25)

  ctx.restore()
}

/** Render the editorial payment-cleared thank-you stationery to canvas and embed it in jsPDF. */
export async function generateSettlementPdf(draft: SettlementDraft, brandScriptFont?: string) {
  const error = validateSettlement(draft)
  if (error) throw new Error(error)

  const { jsPDF } = await import('jspdf')
  const [logo, signature] = await Promise.all([
    loadImage('/images/branding/varnam-logo.png'),
    loadImage('/images/branding/signature.png').catch(() => null),
  ])

  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = PAGE.width * scale
  canvas.height = PAGE.height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not create the PDF canvas.')
  ctx.scale(scale, scale)

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  pdf.setProperties({
    title: `Payment Cleared - ${draft.customer.trim()}`,
    author: agency.displayName,
  })

  const bodyFont = getComputedStyle(document.body).fontFamily || 'Arial, sans-serif'
  const serifFont = getComputedStyle(document.documentElement).getPropertyValue('--font-serif').trim() || 'Georgia, serif'
  const sansFont = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || bodyFont
  const malayalamFont = getComputedStyle(document.documentElement).getPropertyValue('--font-mlm').trim() || 'sans-serif'
  const font = `${malayalamFont}, Arial, ${sansFont}`
  const serif = `Georgia, ${serifFont}`
  const scriptFont = brandScriptFont || "'Playball', Georgia, serif"

  if (typeof document.fonts?.load === 'function') {
    await Promise.allSettled([
      document.fonts.load(`400 28px ${scriptFont}`, agency.displayName),
      document.fonts.ready,
    ])
  }

  const colors = {
    ink: '#1C2623',
    teal: '#0F766E',
    tealSoft: '#2E8077',
    muted: '#5F6F68',
    lightInk: '#7E8D86',
    gold: '#C89B3C',
    leaf: '#4D8B31',
    coral: '#B85A3A',
    line: '#D4DDD7',
    rule: '#B7C6BE',
  }

  const contentWidth = PAGE.right - PAGE.left
  const centerX = PAGE.width / 2

  const text = (
    value: string,
    x: number,
    y: number,
    size = 11,
    color = colors.ink,
    weight = '400',
    family = font,
    align: CanvasTextAlign = 'left',
  ) => {
    ctx.font = `${weight} ${size}px ${family}`
    ctx.fillStyle = color
    ctx.textBaseline = 'top'
    ctx.textAlign = align
    ctx.fillText(value, x, y)
    ctx.textAlign = 'left'
  }
  const rule = (y: number, color = colors.line, left = PAGE.left, right = PAGE.right) => {
    ctx.fillStyle = color
    ctx.fillRect(left, y, right - left, 0.85)
  }
  const wrap = (value: string, maxWidth: number, size: number, weight = '400', family = font) => {
    ctx.font = `${weight} ${size}px ${family}`
    const lines: string[] = []
    for (const sourceLine of value.split('\n')) {
      let line = ''
      for (const word of sourceLine.split(/\s+/)) {
        if (!word) continue
        const candidate = line ? `${line} ${word}` : word
        if (ctx.measureText(candidate).width <= maxWidth || !line) line = candidate
        else {
          lines.push(line)
          line = word
        }
      }
      if (line) lines.push(line)
    }
    return lines
  }
  const roundedRect = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }

  // Crisp cotton paper background
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, PAGE.width, PAGE.height)

  // Painter's colour-swatch edge band across the top (drawn from Varnam's parrot-globe mark)
  const swatches = [colors.teal, colors.leaf, colors.gold, colors.coral]
  const swatchW = PAGE.width / swatches.length
  swatches.forEach((swatch, i) => {
    ctx.fillStyle = swatch
    ctx.fillRect(i * swatchW, 0, swatchW + 0.5, 6)
  })

  // Shared Varnam letterhead (exact same logo + Playball wordmark + contact details)
  const logoWidth = 88
  const logoHeight = logo.naturalWidth > 0 ? Math.round((logo.naturalHeight / logo.naturalWidth) * logoWidth) : 81
  ctx.drawImage(logo, 46, 36, logoWidth, logoHeight)
  const brandX = 148
  const brandMaxWidth = 286
  ctx.font = `400 24px ${scriptFont}`
  const measuredBrand = ctx.measureText(agency.displayName).width
  const brandSize = measuredBrand > brandMaxWidth ? Math.floor((24 * brandMaxWidth) / measuredBrand) : 24
  text(agency.displayName, brandX, 44 + (24 - brandSize) * 0.5, brandSize, agency.brandColor, '400', scriptFont)
  ctx.fillStyle = '#9C9287'
  ctx.fillRect(brandX, 76, brandMaxWidth, 0.9)
  agency.address.forEach((line, index) => text(line, brandX, 84 + index * 12.5, 8, colors.muted))
  text(`${agency.phone}  |  ${agency.website}`, brandX, 111, 8, colors.muted)

  text('Payment cleared', PAGE.right, 47, 9.5, colors.teal, '600', font, 'right')
  text(formatLongDate(draft.settlementDate), PAGE.right, 63, 8, colors.muted, '400', font, 'right')
  rule(144, colors.rule)

  // Editorial hero greeting paired with crisp angled teal seal
  const customer = draft.customer.trim()
  const greetingTop = 178
  text('Thank you,', PAGE.left, greetingTop, 28, colors.ink, '400', serif)
  const nameLines = wrap(`${customer}.`, 356, 30, '700', serif).slice(0, 2)
  let hy = greetingTop + 34
  nameLines.forEach(line => {
    text(line, PAGE.left, hy, 30, colors.ink, '700', serif)
    hy += 34
  })

  // Quiet confirmation line directly beneath name
  hy += 8
  const confirmLines = wrap(
    'Your project is complete and all dues have been settled in full. No balance remains.',
    348,
    10.5,
  )
  confirmLines.forEach(line => {
    text(line, PAGE.left, hy, 10.5, colors.muted)
    hy += 16.5
  })

  // Official studio seal anchored opposite the greeting
  drawPaidSeal(ctx, PAGE.right - 54, greetingTop + 50, formatSealDate(draft.settlementDate), colors.tealSoft, font)

  // Open hairline metadata strip (zero boxes!)
  const metaY = Math.max(hy + 22, 314)
  rule(metaY, colors.line)
  const colDate = PAGE.left
  const colProject = PAGE.left + 150
  const colCleared = PAGE.right

  const projectText = draft.projectReference.trim() || 'Painting & design work'
  const projectLines = wrap(projectText, 240, 9.2, '600').slice(0, 2)

  text('Date', colDate, metaY + 13, 8, colors.lightInk, '500')
  text(formatLongDate(draft.date), colDate, metaY + 27, 9.2, colors.ink, '600')

  text('Project', colProject, metaY + 13, 8, colors.lightInk, '500')
  projectLines.forEach((line, i) => text(line, colProject, metaY + 27 + i * 12.5, 9.2, colors.ink, '600'))

  text('Cleared on', colCleared, metaY + 13, 8, colors.lightInk, '500', font, 'right')
  text(formatLongDate(draft.settlementDate), colCleared, metaY + 27, 9.2, colors.teal, '600', font, 'right')

  let afterMetaY = metaY + 52 + Math.max(0, projectLines.length - 1) * 12.5
  if (draft.address.trim()) {
    const addrLines = wrap(draft.address.trim(), contentWidth - 88, 8.6).slice(0, 2)
    text('Site address', PAGE.left, afterMetaY, 8, colors.lightInk, '500')
    addrLines.forEach((line, i) => text(line, PAGE.left + 72, afterMetaY - 1 + i * 12, 8.6, colors.muted))
    afterMetaY += addrLines.length * 12 + 8
  }
  rule(afterMetaY, colors.line)

  // Warm personal appreciation note (centered breathing room, serif body)
  let bodyY = afterMetaY + 34
  const thanks = wrap(
    `It was a genuine pleasure bringing fresh colour to your space. Thank you for welcoming ${agency.displayName} into your home—we are always glad to help whenever you need us again.`,
    442,
    11.5,
    '400',
    serif,
  )
  thanks.forEach(line => {
    text(line, centerX, bodyY, 11.5, colors.ink, '400', serif, 'center')
    bodyY += 19.5
  })

  // Review invitation — open, centered, 5 ochre stars, real clickable button!
  const reviewTop = bodyY + 26
  rule(reviewTop, colors.line, centerX - 60, centerX + 60)

  const starY = reviewTop + 24
  const starSpacing = 22
  for (let i = 0; i < 5; i++) {
    drawStar(ctx, centerX + (i - 2) * starSpacing, starY, 7, 3, colors.gold)
  }

  text('Happy with our work?', centerX, starY + 19, 14, colors.ink, '700', serif, 'center')
  text('A quick Google review helps other homeowners find our small team.', centerX, starY + 41, 9.6, colors.muted, '400', font, 'center')

  const reviewUrl = normalizeReviewUrl(draft.reviewUrl)
  let linkRect: { x: number; y: number; w: number; h: number; url: string } | null = null
  let reviewEnd = starY + 84
  if (reviewUrl) {
    const btnLabel = 'Leave a Google Review'
    ctx.font = `600 10px ${font}`
    const btnW = ctx.measureText(btnLabel).width + 44
    const btnH = 30
    const btnX = centerX - btnW / 2
    const btnY = starY + 64
    roundedRect(btnX, btnY, btnW, btnH, 15, colors.teal)
    text(btnLabel, centerX, btnY + 9, 10, '#FFFFFF', '600', font, 'center')

    const shortUrl = reviewUrl.replace(/^https?:\/\//, '')
    text(shortUrl, centerX, btnY + 38, 8, colors.lightInk, '400', font, 'center')
    reviewEnd = btnY + 50

    const kx = PDF_PT.width / PAGE.width
    const ky = PDF_PT.height / PAGE.height
    linkRect = { x: btnX * kx, y: btnY * ky, w: btnW * kx, h: btnH * ky, url: reviewUrl }
  } else {
    text('Search “Varnam Painting & Designs” on Google to leave a review.', centerX, starY + 64, 9.5, colors.teal, '600', font, 'center')
  }

  // Quiet signature & closing anchored comfortably near bottom
  const signTop = Math.max(reviewEnd + 24, 696)
  rule(signTop - 22, colors.line)
  text('Warm regards,', PAGE.left, signTop, 9.5, colors.muted)
  let sy = signTop + 18
  if (draft.signatoryName.trim()) {
    text(draft.signatoryName.trim(), PAGE.left, sy, 11.5, colors.ink, '700')
    sy += 17
  }
  text(agency.displayName, PAGE.left, sy, 10.5, agency.brandColor, '700')
  sy += 16
  text(`${agency.phone}   |   ${agency.website}`, PAGE.left, sy, 8.3, colors.muted)

  if (signature) {
    ctx.drawImage(signature, PAGE.right - 122, signTop - 10, 112, 84)
    text('Authorised signatory', PAGE.right - 66, signTop + 75, 8, colors.muted, '400', font, 'center')
  }

  // Footer
  rule(824, colors.line)
  text('Bringing life to spaces through colours.', PAGE.left, 840, 8.5, colors.lightInk, '400', serif)
  text('Page 1', PAGE.right, 840, 8.5, colors.lightInk, '400', font, 'right')

  const image = canvas.toDataURL('image/jpeg', 0.96)
  pdf.addImage(image, 'JPEG', 0, 0, PDF_PT.width, PDF_PT.height, undefined, 'FAST')
  if (linkRect) {
    pdf.link(linkRect.x, linkRect.y, linkRect.w, linkRect.h, { url: linkRect.url })
  }

  const safeCustomer = draft.customer.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const filename = safeCustomer
    ? `payment-cleared-${safeCustomer}-${draft.settlementDate}.pdf`
    : `payment-cleared-${draft.settlementDate}.pdf`
  const blob = pdf.output('blob')
  const file = typeof File === 'function'
    ? new File([blob], filename, { type: 'application/pdf' })
    : Object.assign(blob, { name: filename, lastModified: Date.now() })
  return { file: file as File, previews: [image] }
}
