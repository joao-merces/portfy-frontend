import { useEffect, useId, useRef, useState } from 'react'
import { animate, createScope, svg, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { ChartGridLines, ChartYAxis } from './ChartAxes'
import { EvolutionTimes } from './EvolutionTimes'
import { niceScale, slotCenter } from './chartScale'
import { hitAreas } from './hitAreas'
import { formatMoney, formatMonth, formatMonthYear } from '../../lib/format'
import type { MarketEvolutionPoint } from '../../lib/market'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 14
const BOTTOM = 286

export function EvolutionChart({ points }: { points: MarketEvolutionPoint[] }) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const maxValue = Math.max(
    ...points.flatMap((point) => [point.invested, point.value]),
    1,
  )

  const xFor = (index: number): number => slotCenter(index, points.length, WIDTH)

  const xPercentFor = (index: number): number => (xFor(index) / WIDTH) * 100

  const scale = niceScale(maxValue)
  const yFor = (value: number): number => BOTTOM - (value / scale.max) * (BOTTOM - TOP)

  const investedLine = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${xFor(index).toFixed(1)} ${yFor(point.invested).toFixed(1)}`,
    )
    .join(' ')

  const marketLine = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${xFor(index).toFixed(1)} ${yFor(point.value).toFixed(1)}`,
    )
    .join(' ')

  const hasLine = points.length > 1

  const firstX = points.length > 0 ? xFor(0).toFixed(1) : '0'
  const lastX = points.length > 0 ? xFor(points.length - 1).toFixed(1) : '0'
  const investedReverse = points
    .map((point, index) => `L${xFor(index).toFixed(1)} ${yFor(point.invested).toFixed(1)}`)
    .reverse()
    .join(' ')

  // Área sob o valor aplicado.
  const investedArea = `${investedLine} L${lastX} ${BOTTOM} L${firstX} ${BOTTOM} Z`
  // Faixa entre o valor de mercado e o aplicado (valorização).
  const gainBand = `${marketLine} ${investedReverse} Z`
  // Recortes: acima da linha do aplicado (ganho) e abaixo dela (perda).
  const aboveInvested = `${investedLine} L${lastX} 0 L${firstX} 0 Z`
  const belowInvested = `${investedLine} L${lastX} ${HEIGHT} L${firstX} ${HEIGHT} Z`
  const clipId = useId().replace(/:/g, '')
  const hits = hitAreas(points.map((_, index) => xFor(index)), WIDTH)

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
      ? Math.min(88, Math.max(12, (xFor(activeIndex) / WIDTH) * 100))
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
      if (hasLine) {
        const drawable = svg.createDrawable(
          container.querySelectorAll<SVGPathElement>('.evolution-invested-line, .evolution-market-line'),
        )
        // A linha se desenha desacelerando; os pontos surgem atrás dela.
        animate(drawable, {
          draw: ['0 0', '0 1'],
          duration: MOTION.draw,
          ease: EASE.draw,
        })

        animate(
          container.querySelectorAll('.evolution-invested-line, .evolution-market-line'),
          {
            opacity: [0, 1],
            duration: MOTION.quick,
            ease: EASE.enter,
          },
        )
      }

      const dots = container.querySelectorAll('.evolution-invested-dot, .evolution-market-dot')
      animate(dots, {
        scale: [0, 1],
        opacity: [0, 1],
        duration: MOTION.standard,
        delay: stagger(cascadeStep(dots.length, 70), { start: hasLine ? MOTION.slow : 0 }),
        ease: 'outBack(1.2)',
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, reduced, hasLine])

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
          {hovered !== null && (
            <line
              className="chart-guide"
              x1={xFor(hovered)}
              x2={xFor(hovered)}
              y1={TOP}
              y2={BOTTOM}
            />
          )}
          {hasLine && (
            <>
              <defs>
                <clipPath id={`${clipId}-above`}>
                  <path d={aboveInvested} />
                </clipPath>
                <clipPath id={`${clipId}-below`}>
                  <path d={belowInvested} />
                </clipPath>
              </defs>
              <path
                className="evolution-area evolution-invested-area"
                d={investedArea}
              />
              <path
                className="evolution-area evolution-gain-area"
                d={gainBand}
                clipPath={`url(#${clipId}-above)`}
              />
              <path
                className="evolution-area evolution-loss-area"
                d={gainBand}
                clipPath={`url(#${clipId}-below)`}
              />
              <path
                className="chart-line evolution-line evolution-invested-line"
                d={investedLine}
                style={reduced ? undefined : { opacity: 0 }}
              />
              <path
                className="chart-line evolution-market-line"
                d={marketLine}
                style={reduced ? undefined : { opacity: 0 }}
              />
            </>
          )}
          {points.map((point, index) => (
            <g
              className="chart-point-group"
              data-active={hovered === index || undefined}
              key={`${point.date.getTime()}-${index}`}
            >
              <circle
                className="chart-dot evolution-dot evolution-invested-dot"
                cx={xFor(index)}
                cy={yFor(point.invested)}
                r="3.5"
                style={reduced ? undefined : { opacity: 0 }}
              />
              <circle
                className="chart-dot evolution-market-dot"
                cx={xFor(index)}
                cy={yFor(point.value)}
                r="3.5"
                style={reduced ? undefined : { opacity: 0 }}
              />
            </g>
          ))}
          {points.map((point, index) => (
            <rect
              className="chart-hit"
              data-field="evolution-hit"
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
