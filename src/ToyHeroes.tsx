import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Joystick, X } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { detailPath, price, useMarket, type Item } from './market'
import './toy-heroes.css'

function Twinkle({ size = 30 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} viewBox="0 0 52 64" fill="currentColor">
      <path d="M26 0Q28 28 52 32Q28 36 26 64Q24 36 0 32Q24 28 26 0" />
    </svg>
  )
}

function Sticker() {
  return (
    <svg
      className="arc-mascot"
      viewBox="0 0 128 128"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="3.8"
    >
      <path
        fill="#ff80ad"
        d="M64 18C79-10 111 7 98 33C126 22 139 57 110 64C139 77 121 107 96 96C108 124 75 138 64 110C51 138 22 122 32 96C5 107-10 75 18 64C-10 53 5 21 32 32C21 5 52-10 64 18Z"
      />
      <circle cx="64" cy="64" r="34" fill="#ffdf4e" />
      <path d="M52 51v10M75 51v10M45 69Q64 92 83 69" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  )
}

const candy = ['#ffd746', '#ff87b1', '#53a7ff', '#f84b41', '#48dfa9']
function Capsule({
  item,
  x,
  y,
  index,
  radius = 53,
}: {
  item: Item
  x: number
  y: number
  index: number
  radius?: number
}) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + radius / 54 + ')'}>
      <circle r="54" fill={candy[index % candy.length]} strokeWidth="3.8" />
      <circle r="46" fill="#fff7dc" strokeWidth="2" />
      <image
        href={item.image}
        x="-44"
        y="-44"
        width="88"
        height="88"
        clipPath="url(#arc-photo)"
        preserveAspectRatio="xMidYMid slice"
      />
      <path d="M-38 -29Q-32 -38 -19 -43" stroke="#fff" fill="none" strokeWidth="6" strokeLinecap="round" />
    </g>
  )
}

function Machine({ items, playing }: { items: Item[]; playing: boolean }) {
  return (
    <svg
      viewBox="0 0 550 540"
      className="arc-machine"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="4.2"
      strokeLinejoin="round"
    >
      <defs>
        <clipPath id="arc-photo">
          <circle r="44" />
        </clipPath>
        <clipPath id="arc-window">
          <rect x="73" y="93" width="404" height="315" rx="15" />
        </clipPath>
        <pattern id="arc-spots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.5" stroke="none" fill="#2e98ab" opacity=".34" />
        </pattern>
      </defs>
      <ellipse cx="275" cy="510" rx="268" ry="24" fill="#217a6133" stroke="none" />
      <rect x="52" y="460" width="76" height="55" rx="15" fill="currentColor" />
      <rect x="422" y="460" width="76" height="55" rx="15" fill="currentColor" />
      <rect x="41" y="65" width="468" height="432" rx="22" fill="#ff5f6d" />
      <rect x="53" y="88" width="444" height="339" rx="20" fill="#f52d39" />
      <rect x="71" y="93" width="408" height="318" rx="16" fill="#9fe8fa" />
      <g clipPath="url(#arc-window)">
        <rect x="73" y="94" width="404" height="318" stroke="none" fill="url(#arc-spots)" />
        <path
          d="M51 204 165 90H215L51 254ZM51 271 232 90H246L51 285ZM350 295 502 143V173L380 295Z"
          fill="white"
          opacity=".5"
          stroke="none"
        />
        <g className={playing ? 'arc-grab' : 'arc-glide'}>
          <path d="M0 -210V-40" strokeWidth="8" />
          <path
            d="M-12 -32 -60 7Q-78 28 -49 60L-42 57Q-60 32 -49 18L0 -17 49 18Q60 32 42 57L49 60Q78 28 60 7L12 -32Z"
            fill="#fff6de"
            strokeWidth="3.4"
          />
          <rect x="-20" y="-57" width="40" height="39" rx="10" fill="#ffcc30" />
          <path d="M-10 -47H9" strokeLinecap="round" stroke="#fff4cc" strokeWidth="5" />
          <Capsule x={0} y={24} radius={50} index={3} item={items[0]} />
        </g>
        {[
          [97, 362],
          [191, 333],
          [352, 324],
          [457, 338],
          [140, 409],
          [405, 414],
          [257, 414],
          [290, 352],
        ].map(([x, y], i) => (
          <Capsule
            key={i}
            x={x}
            y={y}
            radius={i === 7 ? 58 : 54}
            index={i}
            item={items[(i + 1) % items.length]}
          />
        ))}
      </g>
      <g strokeLinecap="round">
        <rect x="18" y="26" width="514" height="86" rx="29" fill="#d52937" />
        <rect x="18" y="14" width="514" height="86" rx="29" fill="#ff7589" />
        <rect x="36" y="30" width="478" height="54" rx="21" fill="#fff9df" strokeWidth="3.5" />
        <text
          x="275"
          y="71"
          textAnchor="middle"
          stroke="none"
          fill="#d92436"
          fontFamily="Bricolage Grotesque Variable,sans-serif"
          fontWeight="800"
          fontSize="40"
          letterSpacing="1"
        >
          LUCKY DIP
        </text>
        {[59, 89, 119, 431, 461, 491].map((x, i) => (
          <circle
            key={x}
            className="arc-lamp"
            style={{ animationDelay: (i % 2) * -0.65 + 's' }}
            cx={x}
            cy="57"
            r="9"
            strokeWidth="2.5"
            fill="#ffdc41"
          />
        ))}
        <path d="M55 393H495L537 429Q539 433 535 438H15Q11 433 13 429Z" fill="#ff9cc2" />
        <rect x="12" y="429" width="526" height="65" rx="14" fill="#ff5968" />
        <path d="M32 441H135M415 441H518" strokeWidth="6" stroke="#ffa1c5" />
        <rect x="177" y="442" width="196" height="39" rx="12" fill="#fff8d9" strokeWidth="3.5" />
        <rect x="192" y="453" width="166" height="17" rx="8" fill="currentColor" stroke="none" />
        <g className={playing ? 'arc-stick' : ''}>
          <ellipse cx="89" cy="413" rx="39" ry="8" fill="#fcdb35" />
          <path d="M83 411 77 374H89L95 411Z" fill="#fff8dc" />
          <circle cx="82" cy="364" r="25" fill="#ed3139" />
          <path d="M70 357Q73 352 79 351" stroke="#fff6e1" strokeWidth="5" />
        </g>
        <rect x="374" y="397" width="52" height="20" rx="9" fill="#5e97ff" strokeWidth="3.5" />
        <rect x="441" y="397" width="52" height="20" rx="9" fill="#ffdb43" strokeWidth="3.5" />
        <path d="M45 461H123M45 474H123M427 461H505M427 474H505" strokeWidth="5" />
      </g>
    </svg>
  )
}

export function Arcade() {
  const { data, go } = useMarket()
  const [draw, setDraw] = useState<{ item: Item; playing: boolean }>()
  const reduce = useReducedMotion()
  const products = data.products.length ? data.products : data.workshops
  if (!products.length) return null
  const tray = products.length >= 12 ? [6, 10, 1, 0, 5, 8, 4, 11, 3].map((i) => products[i]) : products
  const first = draw?.item || tray[0]
  const playing = !!draw?.playing
  const ready = draw && !playing
  function pick() {
    const rest = products.filter((p) => p !== first && p.stock > 0)
    setDraw({
      item: rest[Math.floor(Math.random() * rest.length)] || products.find((p) => p.stock > 0) || first,
      playing: !reduce,
    })
  }
  return (
    <section className="arcade" aria-label="Lucky dip">
      <div className="wrap arc-stage">
        <div className="arc-copy">
          <div className="arc-kicker">
            <Twinkle size={15} /> The Kenzi arcade <Twinkle size={15} />
          </div>
          <h1>
            Lucky
            <br />
            <span>finds!</span>
            <Sticker />
          </h1>
          <p>One little game, a whole market of handmade treasures. What will you discover?</p>
          <div className="arc-actions">
            <button
              className="primary arc-play"
              aria-disabled={playing}
              onClick={() => {
                if (!playing) pick()
              }}
            >
              <Joystick size={22} />
              {playing ? 'Picking…' : ready ? 'Play again' : 'Surprise me'}
            </button>
            <button className="textlink" onClick={() => go(data.products.length ? '/shop' : '/workshops')}>
              {data.products.length ? 'Shop all' : 'Workshops'} <ArrowUpRight size={18} />
            </button>
          </div>
        </div>
        <div
          className="arc-game"
          aria-live="polite"
          onAnimationEnd={(e) => {
            if (e.target instanceof Element && e.target.classList.contains('arc-grab'))
              setDraw((prev) => prev && { ...prev, playing: false })
          }}
        >
          <Twinkle size={42} />
          <Twinkle size={24} />
          <Twinkle size={32} />
          <button
            className="arc-lever"
            aria-label="Play claw machine"
            aria-disabled={playing}
            onClick={() => {
              if (!playing) pick()
            }}
          >
            <Machine items={[first, ...tray.slice(1)]} playing={playing} />
          </button>
          {ready && (
            <button className="arc-reveal" onClick={() => go(detailPath(first))}>
              <img src={first.image} alt="" />
              <span>
                <small>Your lucky pick</small>
                <strong>{first.name}</strong>
                {price(first.price)}
                <b>
                  View {'category' in first ? 'piece' : 'workshop'} <ArrowRight size={17} />
                </b>
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

function Engraving() {
  return (
    <svg
      className="cab-engraving"
      viewBox="0 0 190 62"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    >
      <path d="M2 31H59M131 31H188M34 36H63M127 36H156M95 2C95 18 83 31 67 31C83 31 95 44 95 60C95 44 107 31 123 31C107 31 95 18 95 2Z" />
      <path d="M95 18Q95 31 82 31Q95 31 95 44Q95 31 108 31Q95 31 95 18" fill="currentColor" />
      <path d="M74 10L83 19M116 10L107 19M74 52L83 43M116 52L107 43M68 20L76 23M122 20L114 23M68 42L76 39M122 42L114 39" />
    </svg>
  )
}

export function Cabinet() {
  const { data, go } = useMarket()
  const [chosen, select] = useState<Item>()
  const items: Item[] =
    data.products.length >= 10
      ? [data.products[1], data.products[0], data.products[9], data.products[3]]
      : [...data.products, ...data.workshops].slice(0, 4)
  if (!items.length) return null
  const active = items.find((i) => i.id === chosen?.id)
  const maker = active && data.stores.find((s) => s.id === active.storeId)
  return (
    <section className="cabinet" aria-label="Cabinet of curiosities">
      <div className="cab-frame">
        <div className="cab-panel" aria-live="polite">
          {active ? (
            <div className="cab-item" key={active.id}>
              <button className="cab-close" aria-label="Close drawer" onClick={() => select(undefined)}>
                <X size={19} />
              </button>
              <span className="cab-label">
                Drawer 0{items.indexOf(active) + 1} · {maker?.city || 'Egypt'}
              </span>
              <img src={active.image} alt="" />
              <h2>{active.name}</h2>
              <p>
                {maker?.name} · {price(active.price)}
              </p>
              <button className="primary" onClick={() => go(detailPath(active))}>
                View {'category' in active ? 'piece' : 'workshop'} <ArrowRight size={17} />
              </button>
            </div>
          ) : (
            <div className="cab-title">
              <Engraving />
              <span className="cab-label">Handcrafted in Egypt</span>
              <h1>
                Cabinet <em>of</em>
                <br />
                Curiosities
              </h1>
              <p>
                Each drawer holds a handmade find.
                <br />
                Pull one open to take a closer look.
              </p>
              <button className="primary" onClick={() => go(data.products.length ? '/shop' : '/workshops')}>
                Explore {data.products.length ? 'the shop' : 'workshops'} <ArrowRight size={18} />
              </button>
            </div>
          )}
        </div>
        {items.map((p, i) => (
          <button
            className="cab-drawer"
            key={p.id}
            aria-label={('category' in p ? p.category : 'Workshop') + ' drawer ' + (i + 1)}
            aria-pressed={active === p}
            onClick={() => select(active === p ? undefined : p)}
          >
            <span className="cab-window">
              <img src={p.image} alt="" />
            </span>
            <span className="cab-wood">
              <span className="cab-brass">{'category' in p ? p.category : 'Workshop'}</span>
              <span className="cab-pull" />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
