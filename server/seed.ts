import type { Store, Product, Workshop } from '../shared/types.ts'

const stores: Store[] = [
  {
    id: 'nile',
    name: 'Nile Clay Studio',
    city: 'Fayoum',
    description:
      'From a small studio in Tunis Village, we throw and glaze earthenware in the shifting colors of Lake Qarun.',
  },
  {
    id: 'dar',
    name: 'Dar Leather',
    city: 'Cairo',
    description: 'Two siblings in Old Cairo cut, dye and saddle-stitch small runs of full-grain leather goods.',
  },
  {
    id: 'forma',
    name: 'Forma Woodworks',
    city: 'Alexandria',
    description: 'A family workshop pairing traditional joinery with the clean lines of modern Egyptian homes.',
  },
  {
    id: 'noura',
    name: 'Noura Atelier',
    city: 'Giza',
    description:
      'Hand-hammered brass, freshwater pearls and vivid stones become sculptural pieces for every day.',
  },
  {
    id: 'loom',
    name: 'The Loom House',
    city: 'Cairo',
    description:
      'We work on upright looms and embroider by hand, drawing patterns from the landscape of Upper Egypt.',
  },
  {
    id: 'palm',
    name: 'Siwa Palm',
    city: 'Siwa',
    description: 'Our small collective weaves locally gathered date palm leaves into sturdy everyday baskets.',
  },
]
const pieces: [string, string, string, number, number, string][] = [
  [
    'nile',
    'Ceramics',
    'Dune Vessel Duo',
    1250,
    4,
    'A pair of wheel-thrown vessels in sand and ivory with little loop handles. Each speckled surface is unique. About 24 and 16 cm tall. For dried stems or a shelf of their own.',
  ],
  [
    'dar',
    'Leather',
    'Sienna Saddle Bag',
    2850,
    3,
    'A curved flap and a solid brass buckle give this everyday crossbody its shape. Hand-stitched cognac leather develops a deeper patina with wear. Adjustable strap, 24 × 18 cm.',
  ],
  [
    'forma',
    'Furniture',
    'Nakhla Lounge Chair',
    8400,
    2,
    'Solid walnut, gently rounded arms and natural cord woven by hand. The generous low seat is made for a long afternoon with a book. 68 × 74 × 80 cm.',
  ],
  [
    'noura',
    'Jewelry',
    'Solar Hammered Cuff',
    980,
    6,
    'A wide open brass cuff hammered by hand and finished in gold plate. Each facet catches light differently. Adjustable fit. Rings shown for styling.',
  ],
  [
    'loom',
    'Textiles',
    'Oasis Kilim Rug',
    3400,
    3,
    'A warm flatweave in rust, charcoal and cream, handwoven with a cotton warp and wool weft. One 120 × 180 cm rug, finished with knotted fringe.',
  ],
  [
    'palm',
    'Basketry',
    'Siwa Market Basket',
    640,
    8,
    'Braided palm leaves, two wrapped handles and a roomy round base. Ideal for the market or for keeping blankets close at hand. Diameter approximately 36 cm.',
  ],
  [
    'nile',
    'Ceramics',
    'Cobalt Stripe Mug',
    460,
    12,
    'A generous loop handle and freehand stripes of cobalt glaze. A little different every time it comes out of the kiln. Holds about 320 ml.',
  ],
  [
    'dar',
    'Leather',
    'Cairo Fold Wallet',
    890,
    5,
    'Hand-burnished edges and a brass press stud on vegetable-tanned leather. The compact interior has room for cards and folded notes. 11 × 9 cm closed.',
  ],
  [
    'forma',
    'Furniture',
    'Pebble Side Table',
    3950,
    2,
    'Three hand-turned legs meet a pebble-shaped solid walnut top. A natural oil finish brings out the grain. 42 cm across, 40 cm high.',
  ],
  [
    'nile',
    'Lighting',
    'Sahara Linen Lamp',
    2100,
    3,
    'A wheel-thrown terracotta base with a dome of warm woven linen. Made for a soft pool of light on a bedside table. 38 cm tall. Bulb sold separately.',
  ],
  [
    'noura',
    'Jewelry',
    'Lagoon Pearl Bracelet',
    760,
    7,
    'Turquoise beads and freshwater pearls strung by hand with a tiny sun charm. Adjustable from 16 to 19 cm.',
  ],
  [
    'loom',
    'Textiles',
    'Sinai Cushion Cover',
    680,
    9,
    'Traditional counted stitches form a geometric landscape in brick red on cream cotton. A 45 cm square cover with a concealed zip. Insert sold separately.',
  ],
]
const products: Product[] = pieces.map(([storeId, category, name, price, stock, description], i) => ({
  id: 'p' + (i + 1),
  storeId,
  category,
  name,
  price,
  stock,
  description,
  image: '/images/p' + (i + 1) + '.webp',
}))

function session(
  n: number,
  storeId: string,
  name: string,
  price: number,
  stock: number,
  days: number,
  location: string,
  description: string,
): Workshop {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + days)
  date.setUTCHours(12, 0, 0, 0)
  return {
    id: 'w' + n,
    storeId,
    name,
    description,
    image: '/images/class' + n + '.webp',
    stock,
    price,
    location,
    startsAt: date.toISOString(),
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(location + ', Egypt'),
  }
}
const workshops = [
  session(
    1,
    'nile',
    'Clay on the Wheel',
    850,
    6,
    7,
    'Tunis Village, Fayoum',
    'Spend two hours at the wheel learning to center clay and pull your first bowl. Clay, tools and a firing are included. Beginners welcome.',
  ),
  session(
    2,
    'dar',
    'Leather Wallet Making',
    1250,
    4,
    13,
    'Darb 1718, Old Cairo',
    'Cut, punch and saddle-stitch a pocket wallet in a relaxed three-hour session. Pick your leather and thread at the workbench. All materials provided.',
  ),
  session(
    3,
    'loom',
    'Weave a Mini Kilim',
    1100,
    7,
    21,
    'Fustat, Cairo',
    'Learn the rhythm of a frame loom and create a small wool hanging in your own colors. Allow three hours. No weaving experience needed.',
  ),
  session(
    4,
    'noura',
    'Pearls & Beadwork',
    650,
    5,
    28,
    'Dokki, Giza',
    'Design a bracelet with freshwater pearls and colorful beads. We will cover pattern, stringing and finishing over two hours. Tools and materials included.',
  ),
]
export const seed = { products, workshops, stores }
