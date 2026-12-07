import { useEffect, useRef, useState } from 'react'
import { animate, createScope, svg, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { ChartGridLines, ChartYAxis } from './ChartAxes'
import { EvolutionTimes } from './EvolutionTimes'
import { niceScale } from './chartScale'
import { hitAreas } from './hitAreas'
import { formatDate, formatMoney } from '../../lib/format'
import type { EvolutionPoint } from '../../lib/portfolio'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 14
const BOTTOM = 286

export function DividendsChart({
  points,
  type,
  labelFormatter = formatDate,
  summaryLabel = 'Total',
  valueLabel = 'Dividendos acumulados',
}: {
  points: EvolutionPoint[]
  type: 'line' | 'bar'
  labelFormatter?: (value: Date) => string
  summaryLabel?: string
  valueLabel?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const times = points.map((point) => point.date.getTime())
  const minTime = Math.min(...times)
  const maxTime = Math.max(...times)
  const maxValue = Math.max(...points.map((point) => point.value), 1)
  const slot = WIDTH / Math.max(points.length, 1)
  const barWidth = Math.min(slot * 0.62, 56)

  const xFor = (index: number, point: EvolutionPoint): number => {
    if (maxTime === minTime) {
      return (index / Math.max(points.length - 1, 1)) * WIDTH
    }
    return ((point.date.getTime() - minTime) / (maxTime - minTime)) * WIDTH
  }

  // Barras ficam no centro de cada faixa; a linha segue a escala de tempo.
  const pointX = (index: number, point: EvolutionPoint): number =>
    type === 'bar' ? slot * index + slot / 2 : xFor(index, point)
  const xPercentFor = (index: number, point: EvolutionPoint): number =>
    (pointX(index, point) / WIDTH) * 100
  const hits =
    type === 'bar'
      ? points.map((_, index) => ({ x: slot * index, width: slot }))
      : hitAreas(points.map((point, index) => xFor(index, point)), WIDTH)

  const scale = niceScale(maxValue)
  const yFor = (value: number): number => BOTTOM - (value / scale.max) * (BOTTOM - TOP)
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${xFor(index, point).toFixed(1)} ${yFor(point.value).toFixed(1)}`)
    .join(' ')

  const first = points[0]
  const last = points[points.length - 1]
  const description =
    points.length > 0
      ? `Dividendos de ${labelFormatter(first.date)} a ${labelFormatter(last.date)}. ${summaryLabel} ${formatMoney(last.value)}.`
      : 'Sem dividendos registrados.'

  const active = hovered === null ? null : points[hovered]
  const activeX = hovered === null || !active ? 0 : pointX(hovered, active)
  const tooltipLeft = active ? Math.min(88, Math.max(12, (activeX / WIDTH) * 100)) : 0
  const tooltipTop = active ? Math.max(8, (yFor(active.value) / HEIGHT) * 100) : 0

  useEffect(() => {
    if (!root.current || reduced || points.length === 0) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      if (type === 'bar') {
        // Cascata com teto: com muitos meses, a última barra não espera segundos.
        const bars = container.querySelectorAll('.dividend-bar')
        animate(bars, {
          scaleY: [0, 1],
          opacity: [0, 1],
          duration: MOTION.slow,
          delay: stagger(cascadeStep(bars.length, 55)),
          ease: EASE.emphasis,
        })
        return
      }

      const drawable = svg.createDrawable(container.querySelectorAll<SVGPathElement>('.dividend-line'))
      // A linha se desenha desacelerando; os pontos surgem atrás dela, da esquerda para a direita.
      animate(drawable, { draw: ['0 0', '0 1'], duration: MOTION.draw, ease: EASE.draw })
      animate(container.querySelectorAll('.dividend-line'), {
        opacity: [0, 1],
        duration: MOTION.quick,
        ease: EASE.enter,
      })
      const dots = container.querySelectorAll('.dividend-dot')
      animate(dots, {
        scale: [0, 1],
        opacity: [0, 1],
        duration: MOTION.standard,
        delay: stagger(cascadeStep(dots.length, 70), { start: MOTION.slow }),
        ease: 'outBack(1.2)',
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, type, reduced])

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
          {type === 'line' && active && hovered !== null && (
            <line className="chart-guide" x1={activeX} x2={activeX} y1={TOP} y2={BOTTOM} />
          )}
          {type === 'bar'
            ? points.map((point, index) => {
                const top = yFor(point.value)
                const height = Math.max(BOTTOM - top, 2)
                return (
                  <g
                    className="chart-bar-group"
                    data-active={hovered === index || undefined}
                    key={`${point.date.getTime()}-${index}`}
                  >
                    <rect
                      className="chart-bar dividend-bar"
                      x={slot * index + (slot - barWidth) / 2}
                      y={BOTTOM - height}
                      width={barWidth}
                      height={height}
                      style={reduced ? undefined : { opacity: 0 }}
                    />
                  </g>
                )
              })
            : points.length > 1 && (
                <path
                  className="chart-line dividend-line"
                  d={line}
                  style={reduced ? undefined : { opacity: 0 }}
                />
              )}
          {type === 'line' &&
            points.map((point, index) => (
              <g
                className="chart-point-group"
                data-active={hovered === index || undefined}
                key={`${point.date.getTime()}-${index}`}
              >
                <circle
                  className="chart-dot dividend-dot"
                  cx={xFor(index, point)}
                  cy={yFor(point.value)}
                  r="4"
                  style={reduced ? undefined : { opacity: 0 }}
                />
              </g>
            ))}
          {points.map((point, index) => (
            <rect
              className="chart-hit"
              data-field="dividend-hit"
              key={`hit-${point.date.getTime()}-${index}`}
              x={hits[index].x}
              y={TOP}
              width={hits[index].width}
              height={BOTTOM - TOP}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </svg>
        {active && (
          <ChartTooltip
            title={labelFormatter(active.date)}
            left={tooltipLeft}
            top={tooltipTop}
            rows={[
              {
                label: valueLabel,
                value: formatMoney(active.value),
                color: 'var(--gain)',
              },
            ]}
          />
        )}
        </div>
        <EvolutionTimes points={points} xPercentFor={xPercentFor} />
      </div>
    </>
  )
}
