import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { CardSize, ViColor } from '@unwrapped/model'

import type { LayoutNode, PillNode, Scrim } from '@/cards/compositor'

// The frame every card shares (storyboard §0.1, §0.4, §K; CONCEPT.jpg):
// brand row and tag pill on top, date, venue, URL and hashtag at the foot.
// Card pixels are 1080 wide; 9:16 is 1920 tall, 4:5 is 1350.

export const W = 1080
/** 8% side margins. */
export const MX = 87
export const INNER = W - MX * 2
/** IG story safe lines on 1920: about 250 px top and bottom. */
export const SAFE = 250

export interface Geometry {
  size: CardSize
  tall: boolean
  height: number
  /** First content row (Z1 top). */
  top: number
  /** Content must end above this (the footer starts below it). */
  bottom: number
  /** Top of the footer's first line. */
  footY: number
}

export function geometry(size: CardSize): Geometry {
  return size === '9x16'
    ? { size, tall: true, height: 1920, top: 300, bottom: 1490, footY: 1530 }
    : // 4:5 drops Z4 and below; the brand moves to the top 6% (storyboard §0.4).
      { size, tall: false, height: 1350, top: 150, bottom: 1170, footY: 1206 }
}

/** Pick by size: `[story, post]`. */
export const by = <T>(g: Geometry, tall: T, post: T): T => (g.tall ? tall : post)

/**
 * An outline pill on a solid Navy backing of the same shape, so its label keeps >= 4.5:1
 * contrast whatever the universe draws behind it (bright nebula, planet column). The backing
 * is a filled Navy pill with the same text, size and padding: same width, label invisible.
 */
export function backedPill(p: Omit<PillNode, 'type'>): LayoutNode[] {
  return [
    { ...p, type: 'pill', color: 'navy', filled: true },
    { ...p, type: 'pill', filled: false },
  ]
}

/** Brand row, tag pill and (debug only) the IG safe-area guide. */
export function header(g: Geometry, tag: string, color: ViColor): LayoutNode[] {
  const guide: LayoutNode[] = g.tall
    ? [{ type: 'safeAreaGuide', top: SAFE, bottom: SAFE, label: 'IG' }]
    : []
  return [
    ...guide,
    {
      type: 'logo',
      x: MX,
      y: by(g, 107, 51),
      text: cardsCopy.brandMark.text,
      size: 56,
      letterSpacing: 8,
    },
    ...backedPill({
      x: W - MX,
      y: by(g, 103, 47),
      align: 'right',
      text: tag,
      size: 30,
      height: 64,
      color,
    }),
  ]
}

const footLine = (
  g: Geometry,
  text: string,
  row: 0 | 1,
  opts: { x: number; width: number; align?: 'right'; weight?: number },
): LayoutNode => ({
  type: 'text',
  x: opts.x,
  y: g.footY + row * 52,
  width: opts.width,
  text,
  size: 32,
  weight: opts.weight ?? 700,
  lineHeight: 1.3,
  maxLines: 1,
  align: opts.align ?? 'left',
})

/** Campaign URL on the cards (the footer QR): no personal data, only which card. */
export function campaignUrl(utmContent: string): string {
  const q = new URLSearchParams({
    utm_source: 'unwrapped',
    utm_medium: 'card',
    utm_content: utmContent,
  })
  return `https://${cardsCopy.url.text}?${q.toString()}`
}

const QR = 108
const QR_GAP = 22

/**
 * Footer on every card: date and venue (or the invite) on the left; the URL and hashtag on
 * the right, beside a QR to the card's campaign URL.
 * `short` (A, B, Leak, group, story frames): date · venue and the invite.
 * `full` (C): event and the full venue name.
 */
export function footer(g: Geometry, variant: 'short' | 'full', utmContent: string): LayoutNode[] {
  const right = W - MX - QR - QR_GAP
  const rightCol = { x: right - 400, width: 400, align: 'right' as const }
  return [
    footLine(g, variant === 'full' ? cardsCopy.footerDateFull.text : cardsCopy.footerDate.text, 0, {
      x: MX,
      width: 560,
    }),
    footLine(g, variant === 'full' ? cardsCopy.footerVenue.text : cardsCopy.footerInvite.text, 1, {
      x: MX,
      width: 560,
    }),
    footLine(g, cardsCopy.url.text, 0, { ...rightCol, weight: 500 }),
    footLine(g, cardsCopy.hashtag.text, 1, rightCol),
    {
      type: 'qr',
      x: W - MX - QR,
      y: g.footY - 8,
      size: QR,
      data: campaignUrl(utmContent),
      margin: 1.5,
    },
  ]
}

/** Scrim under the footer, as fractions of the card. */
export function footerScrim(g: Geometry): Scrim {
  const y = (g.footY - 40) / g.height
  return { x: 0, y, width: 1, height: Math.min(1 - y, 180 / g.height), strength: 0.7 }
}

/** Scrim from card pixels. */
export function scrimPx(
  g: Geometry,
  y: number,
  height: number,
  strength = 0.55,
  x = 0,
  width = W,
): Scrim {
  return { x: x / W, y: y / g.height, width: width / W, height: height / g.height, strength }
}
