import { useEffect, useRef, useState } from 'react'
import { animate, createScope, stagger } from 'animejs'
import { ChartTooltip } from './ChartTooltip'
import { formatCompactMoney, formatDate, formatMoney } from '../../lib/format'
import type { MarketEvolutionPoint } from '../../lib/market'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 26
const BOTTOM = 258

export function EvolutionBarChart({ points }: { points: MarketEvolutionPoint[] }) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const maxValue = Math.max(
    ...points.flatMap((point) => [point.invested, point.value]),
    1,
  )
  const slot = WIDTH / Math.max(points.length, 1)
  const barWidth = Math.min(slot * 0.62, 56)
  const yFor = (value: number): number => BOTTOM - (value / maxValue) * (BOTTOM - TOP)

  const first = points[0]
  const last = points[points.length - 1]
  const description =
    points.length > 0
      ? `Aplicações de ${formatDate(first.date)} a ${formatDate(last.date)}. Aplicado ${formatMoney(last.invested)}. Valorização ${formatMoney(last.value)}.`
      : 'Sem aplicações registradas.'

  const active = hovered === null ? null : points[hovered]
  const activeIndex = hovered
  const tooltipLeft =
    active && activeIndex !== null
      ? Math.min(88, Math.max(12, ((slot * activeIndex + slot / 2) / WIDTH) * 100))
      : 0
  const tooltipTop =
    active
      ? Math.max(8, (Math.min(yFor(active.invested), yFor(active.value)) / HEIGHT) * 100)
      : 0
  const resultColor = active && active.gain < 0 ? 'var(--loss)' : 'var(--appreciation)'
  const resultLabel = active && active.gain < 0 ? 'Desvalorização' : 'Valorização'

  useEffect(() => {
    if (!root.current || reduced || points.length === 0) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      animate(container.querySelectorAll('.evolution-invested-bar, .evolution-gain-bar, .evolution-loss-bar'), {
        scaleY: [0, 1],
        opacity: [0, 1],
        duration: 650,
        delay: stagger(55),
        ease: 'outQuart',
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, reduced])

  return (
    <>
      <div className="chart-frame" ref={root}>
        <span className="chart-axis chart-axis--top num">{formatCompactMoney(maxValue)}</span>
        <svg className="chart-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={description}>
          <line className="chart-grid-line" x1="0" y1={TOP} x2={WIDTH} y2={TOP} />
          <line className="chart-grid-line" x1="0" y1={(TOP + BOTTOM) / 2} x2={WIDTH} y2={(TOP + BOTTOM) / 2} />
          <line className="chart-grid-line" x1="0" y1={BOTTOM} x2={WIDTH} y2={BOTTOM} />
          {points.map((point, index) => {
            const investedTop = yFor(point.invested)
            const investedHeight = Math.max(BOTTOM - investedTop, 2)
            const marketTop = yFor(point.value)
            const x = slot * index + (slot - barWidth) / 2
            const gainHeight = Math.abs(marketTop - investedTop)
            const gainTop = point.gain >= 0 ? marketTop : investedTop
            const gainClass = point.gain >= 0 ? 'evolution-gain-bar' : 'evolution-loss-bar'

            return (
              <g key={`${point.date.getTime()}-${index}`}>
                <rect
                  className="chart-bar evolution-invested-bar"
                  x={x}
                  y={BOTTOM - investedHeight}
                  width={barWidth}
                  height={investedHeight}
                  style={reduced ? undefined : { opacity: 0 }}
                />
                {gainHeight > 1 && (
                  <rect
                    className={`chart-bar ${gainClass}`}
                    x={x}
                    y={gainTop}
                    width={barWidth}
                    height={Math.max(gainHeight, 2)}
                    style={reduced ? undefined : { opacity: 0 }}
                  />
                )}
              </g>
            )
          })}
          {points.map((point, index) => (
            <rect
              className="chart-hit"
              data-field="evolution-bar-hit"
              key={`hit-${point.date.getTime()}-${index}`}
              x={slot * index}
              y={TOP}
              width={slot}
              height={BOTTOM - TOP}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </svg>
        <span className="chart-axis chart-axis--bottom num">{formatCompactMoney(0)}</span>
        {active && (
          <ChartTooltip
            title={formatDate(active.date)}
            left={tooltipLeft}
            top={tooltipTop}
            rows={[
              { label: 'Aplicado', value: formatMoney(active.invested), color: 'var(--applied)' },
              {
                label: resultLabel,
                value: formatMoney(active.gain),
                color: resultColor,
                tone: active.gain >= 0 ? 'gain' : 'loss',
              },
              { label: 'Valor de mercado', value: formatMoney(active.value), color: 'var(--appreciation)' },
            ]}
            large
          />
        )}
      </div>
      <div className="chart-times">
        <span>{formatDate(first.date)}</span>
        <span>{formatDate(last.date)}</span>
      </div>
    </>
  )
}
