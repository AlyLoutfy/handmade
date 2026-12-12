import { useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Heart,
  CalendarDays,
  MousePointer2,
  GripHorizontal,
  Store,
  Clock3,
  Image,
  RotateCcw,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useMarket, price, detailPath } from './market'
import './bureau.css'

const wallpapers = ['#a4baff', '#feab98', '#a9dcbf', '#e3b5ff']
const order = [6, 1, 3, 4, 11, 9, 2, 8, 7, 5, 0, 10]
export function Bureau() {
  const { data, go, open } = useMarket()
  const [wall, setWall] = useState(0)
  const [file, set] = useState(0)
  const [reset, restore] = useState(0)
  const bounds = useRef<HTMLDivElement>(null)
  const all = data.products.length ? data.products : data.workshops
  const photos = order.filter((i) => i < all.length).map((i) => all[i])
  const item = photos[file] || photos[0]
  const step = (n: number) => set((i) => (i + n + photos.length) % photos.length)
  const [front, focus] = useState(1)
  const icons = [
    { name: 'Market', Icon: Store, click: () => go('/shop') },
    { name: 'Classes', Icon: CalendarDays, click: () => go('/workshops') },
    { name: 'Saved', Icon: Heart, click: () => open('saved') },
  ]
  return (
    <section className="bureau" style={{ backgroundColor: wallpapers[wall] }}>
      <div className="bureau-field" ref={bounds}>
        <div className="bureau-icons">
          {icons.map(({ name, Icon, click }) => (
            <button key={name} onClick={click}>
              <span>
                <Icon size={27} />
              </span>
              {name}
            </button>
          ))}
        </div>
        <motion.div
          key={'welcome' + reset}
          className="bu-window bu-welcome"
          style={{ zIndex: front === 0 ? 3 : 1 }}
          drag
          dragConstraints={bounds}
          dragElastic={0}
          dragMomentum={false}
          onPointerDownCapture={() => focus(0)}
        >
          <div className="bu-bar">
            <span>
              <i />
              <i />
              <i />
            </span>
            readme.txt
            <GripHorizontal size={20} />
          </div>
          <div className="bu-type">
            <div className="bu-smile" aria-hidden="true">
              <i />
              <i />
            </div>
            <h1>
              Made by
              <br />
              humans<span>.</span>
            </h1>
            <p>Discover the people behind Egypt’s handmade goods, one file at a time.</p>
            <button className="bu-launch" onClick={() => go('/shop')}>
              Open shop <ArrowUpRight size={21} />
            </button>
          </div>
        </motion.div>
        {item && (
          <motion.div
            key={'gallery' + reset}
            className="bu-window bu-image"
            style={{ zIndex: front === 1 ? 3 : 2 }}
            drag
            dragConstraints={bounds}
            dragElastic={0}
            dragMomentum={false}
            onPointerDownCapture={() => focus(1)}
          >
            <div className="bu-bar">
              <Image size={17} />
              favorites_{String(file + 1).padStart(2, '0')}.jpg
              <GripHorizontal size={20} />
            </div>
            <button className="bu-open" onClick={() => go(detailPath(item))} aria-label={'View ' + item.name}>
              <img key={item.id} src={item.image} alt="" fetchPriority="high" draggable={false} />
              <span>
                {price(item.price)} <ArrowUpRight size={16} />
              </span>
            </button>
            <div className="bu-tools">
              <button aria-label="Previous file" disabled={photos.length < 2} onClick={() => step(-1)}>
                <ArrowLeft size={18} />
              </button>
              <button aria-live="polite" onClick={() => go(detailPath(item))}>
                {item.name}
              </button>
              <button aria-label="Next file" disabled={photos.length < 2} onClick={() => step(1)}>
                <ArrowRight size={18} />
              </button>
            </div>
            <MousePointer2 className="bu-cursor" size={65} fill="#faffef" aria-hidden="true" />
          </motion.div>
        )}
        <div className="bu-wall">
          <div>Wallpaper</div>
          {wallpapers.map((color, i) => (
            <button
              aria-pressed={i === wall}
              key={color}
              aria-label={'Set ' + ['blue', 'coral', 'mint', 'purple'][i] + ' wallpaper'}
              onClick={() => setWall(i)}
              style={{ background: color }}
            />
          ))}
        </div>
      </div>
      <div className="bu-task">
        <button
          className="bu-restart"
          onClick={() => {
            restore(reset + 1)
            set(0)
            setWall(0)
            focus(1)
          }}
        >
          <RotateCcw size={15} /> Reset desktop
        </button>
        <span>
          <GripHorizontal size={18} /> Drag windows to move
        </span>
        <span>
          <Clock3 size={16} /> Cairo, EG
        </span>
      </div>
    </section>
  )
}
