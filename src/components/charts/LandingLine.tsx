import { useEffect, useRef } from 'react'
import { animate, createScope, svg, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'

const VALUES = [8, 14, 12, 21, 18, 31, 28, 43, 38, 56, 51, 69, 64, 82, 78, 96]
const WIDTH = 1200
const HEIGHT = 260
const TOP = 18
const BOTTOM = 228

export function LandingLine() {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const max = Math.max(...VALUES)
  const xFor = (index: number) => (index / (VALUES.length - 1)) * WIDTH
  const yFor = (value: number) => BOTTOM - (value / max) * (BOTTOM - TOP)
  const line = VALUES.map((value, index) => `${index === 0 ? 'M' : 'L'}${xFor(index).toFixed(1)} ${yFor(value).toFixed(1)}`).join(' ')
  const dots = [0, 4, 8, 12, VALUES.length - 1]

  useEffect(() => {
    if (!root.current || reduced) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      const drawable = svg.createDrawable(container.querySelectorAll<SVGPathElement>('.hero-line'))

      // Vitrine da página inicial: revelação mais longa que a dos painéis,
      // ainda desacelerando, com os pontos chegando atrás da linha.
      animate(drawable, {
        draw: ['0 0', '0 1'],
        duration: MOTION.draw + 300,
        ease: EASE.draw,
      })

      animate(container.querySelectorAll('.hero-line'), {
        opacity: [0, 1],
        duration: MOTION.quick,
        ease: EASE.enter,
      })

      const dots = container.querySelectorAll('.hero-dot')
      animate(dots, {
        scale: [0, 1],
        opacity: [0, 1],
        duration: MOTION.standard + 60,
        delay: stagger(cascadeStep(dots.length, 110, 550), { start: MOTION.slow + 180 }),
        ease: 'outBack(1.2)',
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [reduced])

  return (
    <div ref={root}>
      <svg className="hero-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Linha ilustrativa de evolução de uma carteira">
        <line className="hero-grid-line" x1="0" y1={TOP} x2={WIDTH} y2={TOP} />
        <line className="hero-grid-line" x1="0" y1={(TOP + BOTTOM) / 2} x2={WIDTH} y2={(TOP + BOTTOM) / 2} />
        <line className="hero-grid-line" x1="0" y1={BOTTOM} x2={WIDTH} y2={BOTTOM} />
        <path className="hero-line" d={line} style={reduced ? undefined : { opacity: 0 }} />
        {dots.map((index) => (
          <circle
            className="hero-dot"
            key={index}
            cx={xFor(index)}
            cy={yFor(VALUES[index])}
            r="5"
            style={reduced ? undefined : { opacity: 0 }}
          />
        ))}
      </svg>
    </div>
  )
}
