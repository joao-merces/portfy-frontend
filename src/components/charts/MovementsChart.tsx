import { useEffect, useRef, useState } from 'react'
import { animate, createScope, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { ChartGridLines, ChartYAxis } from './ChartAxes'
import { EvolutionTimes } from './EvolutionTimes'
import { divergingScale, slotCenter } from './chartScale'
import { formatMoney, formatMonthYear } from '../../lib/format'
import type { MonthlyMovement } from '../../lib/portfolio'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 14
const BOTTOM = 286

/** Barras mensais: compras acima do zero (verde) e vendas abaixo (vermelho). */
export function MovementsChart({ points }: { points: MonthlyMovement[] }) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const scale = divergingScale(
    Math.max(...points.map((point) => point.buys), 0),
    Math.max(...points.map((point) => point.sells), 0),
  )
  const yFor = (value: number): number =>
    BOTTOM - ((value - scale.min) / (scale.max - scale.min)) * (BOTTOM - TOP)
  const zero = yFor(0)
  const slot = WIDTH / Math.max(points.length, 1)
  const barWidth = Math.min(slot * 0.62, 56)
  const xPercentFor = (index: number): number => (slotCenter(index, points.length, WIDTH) / WIDTH) * 100

  const totalBuys = points.reduce((sum, point) => sum + point.buys, 0)
  const totalSells = points.reduce((sum, point) => sum + point.sells, 0)
  const description =
    points.length > 0
      ? `Compras e vendas de ${formatMonthYear(points[0].date)} a ${formatMonthYear(points[points.length - 1].date)}. Compras ${formatMoney(totalBuys)}. Vendas ${formatMoney(totalSells)}.`
      : 'Sem movimentações.'

  const active = hovered === null ? null : points[hovered]
  const tooltipLeft =
    hovered === null ? 0 : Math.min(88, Math.max(12, xPercentFor(hovered)))
  const tooltipTop = active ? Math.max(8, (yFor(active.buys) / HEIGHT) * 100) : 0
  const balance = active ? active.buys - active.sells : 0

  useEffect(() => {
    if (!root.current || reduced || points.length === 0) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      // Cascata com teto: com muitos meses, a última barra não espera segundos.
      const bars = container.querySelectorAll('.movement-bar')
      animate(bars, {
        scaleY: [0, 1],
        opacity: [0, 1],
        duration: MOTION.slow,
        delay: stagger(cascadeStep(bars.length, 40)),
        ease: EASE.emphasis,
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, reduced])

  return (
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
            const x = slot * index + (slot - barWidth) / 2
            const buyHeight = zero - yFor(point.buys)
            const sellHeight = yFor(-point.sells) - zero
            return (
              <g
                className="chart-bar-group"
                data-active={hovered === index || undefined}
                key={point.date.getTime()}
              >
                {point.buys > 0 && (
                  <rect
                    className="chart-bar movement-bar movement-buy-bar"
                    x={x}
                    y={zero - Math.max(buyHeight, 2)}
                    width={barWidth}
                    height={Math.max(buyHeight, 2)}
                    style={reduced ? undefined : { opacity: 0 }}
                  />
                )}
                {point.sells > 0 && (
                  <rect
                    className="chart-bar movement-bar movement-sell-bar"
                    x={x}
                    y={zero}
                    width={barWidth}
                    height={Math.max(sellHeight, 2)}
                    style={reduced ? undefined : { opacity: 0 }}
                  />
                )}
              </g>
            )
          })}
          {points.map((point, index) => (
            <rect
              className="chart-hit"
              data-field="movement-hit"
              key={`hit-${point.date.getTime()}`}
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
            title={formatMonthYear(active.date)}
            left={tooltipLeft}
            top={tooltipTop}
            rows={[
              { label: 'Compras', value: formatMoney(active.buys), color: 'var(--gain)' },
              { label: 'Vendas', value: formatMoney(active.sells), color: 'var(--loss)' },
              {
                label: 'Saldo',
                value: formatMoney(balance),
                tone: balance >= 0 ? 'gain' : 'loss',
              },
              ...(active.pending > 0
                ? [
                    {
                      label: 'Sem cotação do dólar',
                      value: `${active.pending} ${active.pending === 1 ? 'operação' : 'operações'}`,
                    },
                  ]
                : []),
            ]}
            large
          />
        )}
      </div>
      <EvolutionTimes points={points} xPercentFor={xPercentFor} allowRotated />
    </div>
  )
}
