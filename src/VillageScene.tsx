import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { asset } from './site'
import './village-scene.css'

const sources = [720, 1100, 1585].map((w) => asset('images/island-' + w + '.webp') + ' ' + w + 'w').join(', ')

// The hull sits on the waterline at (100, 200) in a 200 × 250 canvas.
// The water moves with the boat, independently of the rocking hull.
function Felucca({ route }: { route: 'near' | 'east' | 'west' }) {
  return (
    <div className={'felucca felucca-' + route}>
      <div className="felucca-rig">
        <svg className="felucca-water" viewBox="0 0 200 250">
          <path fill="#003f4f" opacity=".58" d="M20 208l44-15 112-10-13 22-43 11-26-3z" />
          <path
            fill="#ffeec3"
            opacity=".64"
            d="M48 207l101-2-40 7 29 2-43 4 6 3 31 3-70 4 15-5-20-2 43-8-62-2zm13 27 16-4 17 2-5 2 23 2-54 3z"
          />
          <path
            stroke="#fcf9dc"
            fill="none"
            strokeLinecap="round"
            strokeWidth="3"
            d="M12 212l32-6-9-2m123-2q43-10 27-15l-10-1m-16 24 19-4m-47 11 14-2M60 211l16-1m-53 8 8-1"
          />
        </svg>
        <svg className="felucca-hull" viewBox="0 0 200 250">
          <path fill="#f6c98b" stroke="#713c2b" strokeWidth="2" d="M112 65l14 120 5-1-17-122z" />
          <path d="M25 12Q86 55 166 171L39 149Q78 90 25 12" fill="#f5dfbd" />
          <path d="M25 12Q81 69 134 146L44 148Q83 96 25 12" fill="#fff5db" />
          <path
            d="M36 24Q90 88 55 142l12-4-19 10 52-3 11-32-3 31 25 5-14-21 28 27-54-7L38 151Q79 94 36 24"
            fill="#d2b69b"
            opacity=".63"
          />
          <path
            d="M61 73q11 36-7 67l26-14-14 11 40-41-20-31 11 37-19-30zM115 104l35 55-17-21z"
            fill="#fffaf1"
          />
          <path
            stroke="#ba9064"
            strokeWidth="1.8"
            d="M49 53l12 7m-6 12 22 8m-17 20 14 2m-18 16 11 1m-13 6 15 1m-29 23 63 5"
            fill="none"
          />
          <path d="M28 13Q108 74 165 170" stroke="#653822" strokeWidth="3.4" fill="none" />
          <path d="M31 15Q108 72 168 171M38 150l-9-1" stroke="#ffebc6" strokeWidth="2" fill="none" />
          <path
            d="M117 105l-8 80m11-81 12 75M38 149l30 41m50-91 27 82"
            stroke="#553520"
            strokeWidth="1.45"
            fill="none"
          />
          <path d="M28 181q67 6 150-13l-16 28q-67 18-120 7z" fill="#65331f" />
          <path d="M37 181q60 4 129-7l-12 12-94 6z" fill="#112e3d" />
          <path d="M50 188l4-19h6l5 19m17 0 2-17h8l5 17" fill="#fda321" />
          <path d="M65 188l3-21 7 1 5 21z" fill="#b42d15" />
          <path d="M91 188l5-16 6-1 7 14z" fill="#fff2cc" />
          <path d="M43 181l5-11m29 11 6-10m14 1 11 10" stroke="#723d1c" strokeWidth="2" />
          <circle cx="57" cy="166" r="4.4" fill="#773914" />
          <circle cx="71" cy="164" r="4.2" fill="#622f14" />
          <circle cx="87" cy="168" r="4" fill="#3a2419" />
          <circle cx="99" cy="168" r="4.6" fill="#7f441e" />
          <path d="M30 182q58 17 145-12l-13 23q-72 19-122 7z" fill="#b9321c" />
          <path d="M29 179q60 18 151-13l-15 16q-42 20-131 10z" fill="#fffae3" />
          <path d="M36 183l11 11 23 1-23-4m65-3 45-9-9 6z" fill="#c4bb9e" />
          <path d="M36 199q67 13 129-10" fill="none" stroke="#501e11" strokeWidth="2.4" />
          <path d="M71 203q59 2 86-9m5-13 16-16" fill="none" stroke="#fff2c8" strokeWidth="2.3" />
        </svg>
      </div>
    </div>
  )
}

function Kiln({ small = false }: { small?: boolean }) {
  return (
    <div className={small ? 'kiln kiln-small' : 'kiln'}>
      <svg className="kiln-plume" viewBox="0 0 80 112" fill="#fff8e9">
        <path
          d="M14 112C14 101-3 97 8 80Q5 72 16 67C34 60 14 52 27 40Q32 34 43 35C62 35 41 6 76 1Q55 11 65 22C70 40 43 43 44 50C52 71 18 72 26 80S12 97 18 112Z"
          opacity=".66"
        />
        <path
          d="M15 111C18 96 1 94 14 77S38 68 32 50 68 40 56 18Q62 39 45 42C28 46 46 65 26 73S26 92 17 111"
          opacity=".92"
        />
        <path d="M16 112Q13 102 19 93T17 80Q30 84 20 96Z" />
      </svg>
      <svg className="kiln-curl" viewBox="0 0 86 85" fill="#fff7e7">
        <path
          opacity=".72"
          d="M6 82Q0 68 18 57C14 43 32 48 29 35 25 15 59 22 63 11Q67 4 82 4C70 12 85 25 62 30 40 34 70 53 34 57Q13 67 6 82"
        />
        <path d="M9 79Q15 58 37 49C52 46 24 30 60 20Q74 16 74 10C72 24 37 22 48 41T26 57Q16 62 9 79Z" />
      </svg>
      <span className="kiln-ember" />
    </div>
  )
}

export function VillageScene() {
  const river = useRef<HTMLDivElement>(null)
  const [ready, loaded] = useState(false)
  const [visible, show] = useState(false)
  const [paused, pause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => pause(preference.matches)
    let onscreen = !('IntersectionObserver' in window)
    const update = () => show(onscreen && !document.hidden)
    const observer = onscreen
      ? null
      : new IntersectionObserver(([entry]) => {
          onscreen = entry.isIntersecting
          update()
        })
    observer?.observe(river.current!)
    update()
    document.addEventListener('visibilitychange', update)
    preference.addEventListener('change', onChange)
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
      preference.removeEventListener('change', onChange)
    }
  }, [])
  const label = paused ? 'Play village animation' : 'Pause village animation'
  return (
    <>
      <div className="river" ref={river} data-running={visible && ready && !paused}>
        <img
          src={asset('images/island-1100.webp')}
          srcSet={sources}
          sizes="(max-width: 740px) 92vw, 61vw"
          width="1585"
          height="992"
          fetchPriority="high"
          onLoad={() => loaded(true)}
          alt="An island of craft workshops on the Nile with three sailing boats and two pottery kilns"
        />
        <div className="river-life" aria-hidden="true" hidden={!ready}>
          <div className="river-upper">
            <Felucca route="west" />
            <Felucca route="east" />
          </div>
          <Felucca route="near" />
          <Kiln />
          <Kiln small />
          <span className="fountain-ripple" />
          <span className="water-light light-west" />
          <span className="water-light light-east" />
        </div>
      </div>
      <button className="river-toggle" onClick={() => pause(!paused)} aria-label={label} title={label}>
        {paused ? <Play size={17} fill="currentColor" /> : <Pause size={17} fill="currentColor" />}
      </button>
    </>
  )
}
