import { useEffect, useId, useRef, useState } from 'react'
import { animate, createScope, svg, stagger } from 'animejs'
import { ChartTooltip } from './ChartTooltip'
import { formatCompactMoney, formatDate, formatMoney } from '../../lib/format'
import type { MarketEvolutionPoint } from '../../lib/market'

const WIDTH = 1000
const HEIGHT = 300
const TOP = 26
const BOTTOM = 258

export function EvolutionChart({ points }: { points: MarketEvolutionPoint[] }) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const times = points.map((point) => point.date.getTime())
  const minTime = Math.min(...times)
  const maxTime = Math.max(...times)
  const maxValue = Math.max(
    ...points.flatMap((point) => [point.invested, point.value]),
    1,
  )

  const xFor = (index: number, point: MarketEvolutionPoint): number => {
    if (maxTime === minTime) {
      return (index / Math.max(points.length - 1, 1)) * WIDTH
    }
    return ((point.date.getTime() - minTime) / (maxTime - minTime)) * WIDTH
  }

  const yFor = (value: number): number => BOTTOM - (value / maxValue) * (BOTTOM - TOP)

  const investedLine = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${xFor(index, point).toFixed(1)} ${yFor(point.invested).toFixed(1)}`,
    )
    .join(' ')

  const marketLine = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${xFor(index, point).toFixed(1)} ${yFor(point.value).toFixed(1)}`,
    )
    .join(' ')

  const hasLine = points.length > 1

  const firstX = points.length > 0 ? xFor(0, points[0]).toFixed(1) : '0'
  const lastX = points.length > 0 ? xFor(points.length - 1, points[points.length - 1]).toFixed(1) : '0'
  const investedReverse = points
    .map((point, index) => `L${xFor(index, point).toFixed(1)} ${yFor(point.invested).toFixed(1)}`)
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
  const slot = WIDTH / Math.max(points.length, 1)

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
      ? Math.min(88, Math.max(12, (xFor(activeIndex, active) / WIDTH) * 100))
      : 0
  const tooltipTop =
    active
      ? Math.max(8, (Math.min(yFor(active.invested), yFor(active.value)) / HEIGHT) * 100)
      : 0
  const resultColor = active && active.gain < 0 ? 'var(--loss)' : 'var(--gain)'
  const resultLabel = active && active.gain < 0 ? 'Desvalorização' : 'Valorização'

  useEffect(() => {
    if (!root.current || reduced || points.length === 0) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      if (hasLine) {
        const [drawable] = svg.createDrawable(
          container.querySelectorAll<SVGPathElement>('.evolution-invested-line, .evolution-market-line'),
        )
        animate(drawable, {
          draw: ['0 0', '0 1'],
          duration: 1200,
          ease: 'inOutQuad',
        })

        animate(container.querySelectorAll('.evolution-area'), {
          opacity: [0, 1],
          duration: 700,
          delay: 500,
          ease: 'outQuad',
        })

        animate(
          container.querySelectorAll('.evolution-invested-line, .evolution-market-line'),
          {
            opacity: [0, 1],
            duration: 140,
            ease: 'linear',
          },
        )
      }

      animate(
        container.querySelectorAll('.evolution-invested-dot, .evolution-market-dot'),
        {
          scale: [0, 1],
          opacity: [0, 1],
          duration: 420,
          delay: stagger(70, { start: 700 }),
          ease: 'outQuad',
        },
      )
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [points, reduced, hasLine])

  return (
    <>
      <div className="chart-frame" ref={root}>
        <span className="chart-axis chart-axis--top num">{formatCompactMoney(maxValue)}</span>
        <svg
          className="chart-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={description}
        >
          <line className="chart-grid-line" x1="0" y1={TOP} x2={WIDTH} y2={TOP} />
          <line className="chart-grid-line" x1="0" y1={(TOP + BOTTOM) / 2} x2={WIDTH} y2={(TOP + BOTTOM) / 2} />
          <line className="chart-grid-line" x1="0" y1={BOTTOM} x2={WIDTH} y2={BOTTOM} />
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
                style={reduced ? undefined : { opacity: 0 }}
              />
              <path
                className="evolution-area evolution-gain-area"
                d={gainBand}
                clipPath={`url(#${clipId}-above)`}
                style={reduced ? undefined : { opacity: 0 }}
              />
              <path
                className="evolution-area evolution-loss-area"
                d={gainBand}
                clipPath={`url(#${clipId}-below)`}
                style={reduced ? undefined : { opacity: 0 }}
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
            <g key={`${point.date.getTime()}-${index}`}>
              <circle
                className="chart-dot evolution-dot evolution-invested-dot"
                cx={xFor(index, point)}
                cy={yFor(point.invested)}
                r="3.5"
                style={reduced ? undefined : { opacity: 0 }}
              />
              <circle
                className="chart-dot evolution-market-dot"
                cx={xFor(index, point)}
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
              { label: 'Aplicado', value: formatMoney(active.invested), color: 'var(--chart-3)' },
              { label: 'Valor de mercado', value: formatMoney(active.value), color: resultColor },
              {
                label: resultLabel,
                value: formatMoney(active.gain),
                color: resultColor,
                tone: active.gain >= 0 ? 'gain' : 'loss',
              },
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
