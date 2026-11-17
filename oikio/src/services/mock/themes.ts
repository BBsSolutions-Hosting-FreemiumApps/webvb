import type { SiteProduct } from '../../types/sandbox'

/** Content fixtures for the mock engine. The prompt's keywords pick a theme; everything else is deterministic. */
export interface Theme {
  id: string
  keywords: string[]
  name: string
  tagline: string
  headline: string
  subheadline: string
  cta: string
  nav: string[]
  perks: string[]
  palette: string
  products: Omit<SiteProduct, 'id'>[]
}

export const THEMES: Theme[] = [
  {
    id: 'coffee',
    keywords: ['coffee', 'espresso', 'roaster', 'roastery', 'cafe', 'beans', 'tea'],
    name: 'Ember & Oak',
    tagline: 'Small-batch coffee',
    headline: 'Coffee, roasted to order.',
    subheadline: 'Single-origin beans roasted this week and shipped within 48 hours.',
    cta: 'Shop the roast',
    nav: ['Coffee', 'Subscriptions', 'Brewing', 'Journal'],
    perks: ['Roasted to order', 'Free shipping over €35', 'Pause or cancel any time'],
    palette: 'terracotta',
    products: [
      { name: 'Guji Natural', blurb: 'Light roast. Jasmine, peach.', price: 14.5, badge: 'Bestseller', hue: 28 },
      { name: 'Huila Washed', blurb: 'Medium roast. Caramel, cacao.', price: 13, hue: 18 },
      { name: 'House Espresso', blurb: 'Dark roast. Hazelnut, molasses.', price: 12.5, hue: 10 },
      { name: 'Swiss Water Decaf', blurb: 'Medium roast. Toffee, orange.', price: 13.5, badge: 'New', hue: 38 },
    ],
  },
  {
    id: 'sneakers',
    keywords: ['sneaker', 'sneakers', 'shoes', 'shoe', 'footwear', 'running', 'trainers'],
    name: 'Stride Lab',
    tagline: 'Everyday performance footwear',
    headline: 'Built for every mile.',
    subheadline: 'Lightweight, recycled and tested by runners who also walk to work.',
    cta: 'Find your pair',
    nav: ['Men', 'Women', 'Running', 'Sale'],
    perks: ['Free returns for 60 days', 'Made from 70% recycled materials', 'Two-year warranty'],
    palette: 'azure',
    products: [
      { name: 'Cloud Runner', blurb: 'Neutral road shoe.', price: 129, badge: 'Bestseller', hue: 212 },
      { name: 'Daily Low', blurb: 'Minimal everyday sneaker.', price: 99, hue: 190 },
      { name: 'Trail Rise', blurb: 'Grip for wet ground.', price: 139, hue: 160 },
      { name: 'Court Classic', blurb: 'Leather, no logo.', price: 89, badge: 'New', hue: 230 },
    ],
  },
  {
    id: 'plants',
    keywords: ['plant', 'plants', 'garden', 'flower', 'flowers', 'florist', 'botanical'],
    name: 'Fern & Fable',
    tagline: 'Plants with personality',
    headline: 'Bring the outside in.',
    subheadline: 'Healthy, hand-picked houseplants with care cards that actually help.',
    cta: 'Browse plants',
    nav: ['Plants', 'Pots', 'Care', 'Gifts'],
    perks: ['Arrives healthy or it is on us', 'Free shipping over €50', 'Care reminders by message'],
    palette: 'forest',
    products: [
      { name: 'Monstera Deliciosa', blurb: 'Easy, dramatic, loves light.', price: 34, badge: 'Bestseller', hue: 150 },
      { name: 'Snake Plant', blurb: 'Forgiving in low light.', price: 22, hue: 135 },
      { name: 'Trailing Pothos', blurb: 'Grows fast, trails far.', price: 18, hue: 120 },
      { name: 'Fiddle Leaf Fig', blurb: 'A statement for bright rooms.', price: 48, badge: 'New', hue: 165 },
    ],
  },
  {
    id: 'skincare',
    keywords: ['skincare', 'skin', 'beauty', 'cosmetics', 'makeup', 'cream'],
    name: 'Halo Botanics',
    tagline: 'Skincare, simplified',
    headline: 'Three steps. Real results.',
    subheadline: 'A short routine of gentle, dermatologist-tested formulas.',
    cta: 'Build your routine',
    nav: ['Cleanse', 'Treat', 'Protect', 'Routines'],
    perks: ['Fragrance free', 'Cruelty free and vegan', '30-day skin promise'],
    palette: 'plum',
    products: [
      { name: 'Gentle Cleanser', blurb: 'Soft gel for every skin type.', price: 22, hue: 320 },
      { name: 'Daily Serum', blurb: 'Niacinamide and hyaluronic acid.', price: 38, badge: 'Bestseller', hue: 335 },
      { name: 'Barrier Cream', blurb: 'Rich, calming moisturiser.', price: 29, hue: 350 },
      { name: 'SPF 50 Fluid', blurb: 'Invisible daily sun protection.', price: 26, badge: 'New', hue: 20 },
    ],
  },
  {
    id: 'studio',
    keywords: [],
    name: 'Lumen Goods',
    tagline: 'Objects for slow living',
    headline: 'Considered objects for everyday life.',
    subheadline: 'Small runs of homeware made by independent studios, shipped with care.',
    cta: 'Shop the collection',
    nav: ['New', 'Kitchen', 'Living', 'Gifts'],
    perks: ['Carbon-neutral shipping', 'Free returns for 30 days', 'Gift wrapping included'],
    palette: 'graphite',
    products: [
      { name: 'Ceramic Pour-Over', blurb: 'Hand-glazed in small batches.', price: 42, badge: 'Bestseller', hue: 45 },
      { name: 'Linen Throw', blurb: 'Stonewashed, 140 × 200 cm.', price: 68, hue: 200 },
      { name: 'Oak Serving Tray', blurb: 'Solid oak, oiled finish.', price: 36, hue: 30 },
      { name: 'Soy Candle', blurb: 'Fig and cedar, 40 hours.', price: 24, badge: 'New', hue: 300 },
    ],
  },
]

const DEFAULT_THEME = THEMES[THEMES.length - 1] as Theme

export function pickTheme(prompt: string): Theme {
  const words: string[] = prompt.toLowerCase().match(/[a-z]+/g) ?? []
  return THEMES.find((t) => t.keywords.some((k) => words.includes(k))) ?? DEFAULT_THEME
}
