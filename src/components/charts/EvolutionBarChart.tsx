import { useEffect, useRef, useState } from 'react'
import { animate, createScope, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { ChartGridLines, ChartYAxis } from './ChartAxes'
import { EvolutionTimes } from './EvolutionTimes'
import { niceScale, slotCenter } from './chartScale'
import { formatMoney, formatMonth, formatMonthYear } from '../../lib/format'
import type { MarketEvolutionPoint } from '../../lib/market'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 14
const BOTTOM = 286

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
  const scale = niceScale(maxValue)
  const yFor = (value: number): number => BOTTOM - (value / scale.max) * (BOTTOM - TOP)
  const xPercentFor = (index: number): number => (slotCenter(index, points.length, WIDTH) / WIDTH) * 100

  const first = points[0]
  const last = points[points.length - 1]
  const description =
    points.length > 0
      ? `Carteira de ${formatMonthYear(first.date)} a ${formatMonthYear(last.date)}. Aplicado ${formatMoney(last.invested)}. Valor de mercado ${formatMoney(last.value)}.`
      : 'Sem aplicações registradas.'

  const active = hovered === null ? null : points[hovered]
  const activeIndex = hovered
  const tooltipLeft =
    active && activeIndex !== null
      ? Math.min(88, Math.max(12, (slotCenter(activeIndex, points.length, WIDTH) / WIDTH) * 100))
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
      // Cascata com teto: com muitos meses, a última barra não espera segundos.
      const bars = container.querySelectorAll('.evolution-invested-bar, .evolution-gain-bar, .evolution-loss-bar')
      animate(bars, {
        scaleY: [0, 1],
        opacity: [0, 1],
        duration: MOTION.slow,
        delay: stagger(cascadeStep(bars.length, 55)),
        ease: EASE.emphasis,
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, reduced])

  return (
    <>
      <div className="chart-frame chart-frame--evolution" ref={root}>
        <ChartYAxis ticks={scale.ticks} yFor={yFor} height={HEIGHT} />
        <div className="chart-plot">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={description}
          data-hovering={hovered !== null || undefined}
        >
          <ChartGridLines ticks={scale.ticks} yFor={yFor} width={WIDTH} />
          {points.map((point, index) => {
            const investedTop = yFor(point.invested)
            const investedHeight = Math.max(BOTTOM - investedTop, 2)
            const marketTop = yFor(point.value)
            const x = slot * index + (slot - barWidth) / 2
            const gainHeight = Math.abs(marketTop - investedTop)
            const gainTop = point.gain >= 0 ? marketTop : investedTop
            const gainClass = point.gain >= 0 ? 'evolution-gain-bar' : 'evolution-loss-bar'

            return (
              <g
                className="chart-bar-group"
                data-active={hovered === index || undefined}
                key={`${point.date.getTime()}-${index}`}
              >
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
        {active && (
          <ChartTooltip
            title={formatMonth(active.date)}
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
        <EvolutionTimes points={points} xPercentFor={xPercentFor} allowRotated />
      </div>
    </>
  )
}
