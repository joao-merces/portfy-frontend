import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { animate, createScope, stagger } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { ChartTooltip } from './ChartTooltip'
import { formatCompactMoney, formatMoney, formatPercent } from '../../lib/format'

export interface DonutGroup {
  type: string
  label: string
  total: number
}

const CENTER = 90
const RADIUS = 68
// Borda de cima do anel (raio + metade da espessura em foco), em % da altura.
const RING_TOP_PERCENT = ((CENTER - RADIUS - 11) / (CENTER * 2)) * 100
const shareFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

interface DonutSegment {
  type: string
  label: string
  total: number
  percent: number
  color: string
  start: number
  end: number
  path: string
}

function polar(angle: number): { x: number; y: number } {
  const radians = ((angle - 90) * Math.PI) / 180
  return {
    x: CENTER + RADIUS * Math.cos(radians),
    y: CENTER + RADIUS * Math.sin(radians),
  }
}

function arcPath(start: number, end: number): string {
  // Um arco SVG com início e fim no mesmo ponto não desenha nada: a volta
  // inteira (um item só) vira dois meios-arcos.
  if (end - start >= 359.99) {
    const top = polar(0)
    const bottom = polar(180)
    return `M ${top.x.toFixed(2)} ${top.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 1 1 ${bottom.x.toFixed(2)} ${bottom.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 1 1 ${top.x.toFixed(2)} ${top.y.toFixed(2)}`
  }
  const from = polar(end)
  const to = polar(start)
  const large = end - start > 180 ? 1 : 0
  return `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${large} 0 ${to.x.toFixed(2)} ${to.y.toFixed(2)}`
}

export function AllocationDonut({
  groups,
  valueLabel = 'Aplicado',
}: {
  groups: DonutGroup[]
  valueLabel?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const [hovered, setHovered] = useState<DonutSegment | null>(null)
  const [pointer, setPointer] = useState({ left: 50, top: 50 })
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const total = groups.reduce((sum, group) => sum + group.total, 0)
  const gap = groups.length > 1 ? 1.6 : 0

  const segments = useMemo(() => {
    const result = groups.reduce<{ cursor: number; items: DonutSegment[] }>(
      (accumulator, group, index) => {
        const percent = total > 0 ? (group.total / total) * 100 : 0
        const sweep = percent * 3.6
        const spacing = Math.min(gap, sweep * 0.3)
        const start = accumulator.cursor + spacing / 2
        const end = accumulator.cursor + sweep - spacing / 2

        return {
          cursor: accumulator.cursor + sweep,
          items: [
            ...accumulator.items,
            {
              type: group.type,
              label: group.label,
              total: group.total,
              percent,
              color: `var(--chart-${(index % 8) + 1})`,
              start,
              end,
              path: end > start ? arcPath(start, end) : '',
            },
          ],
        }
      },
      { cursor: 0, items: [] },
    )

    return result.items
  }, [groups, total, gap])

  const legendSegments = useMemo(
    () => [...segments].sort((a, b) => b.total - a.total),
    [segments],
  )

  useEffect(() => {
    if (!root.current || reduced || segments.length === 0) return

    const container = root.current
    scope.current = createScope({ root }).add(() => {
      const slices = container.querySelectorAll('.donut-segment')
      animate(slices, {
        strokeDashoffset: [100, 0],
        duration: MOTION.slow * 2,
        delay: stagger(cascadeStep(slices.length, 90)),
        ease: EASE.emphasis,
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [segments, reduced])

  const description = segments
    .map((segment) => `${segment.label}: ${formatPercent(segment.percent)}`)
    .join('. ')

  function handleMove(event: MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * 180 - CENTER
    const y = ((event.clientY - rect.top) / rect.height) * 180 - CENTER
    const raw = (Math.atan2(y, x) * 180) / Math.PI + 180
    const angle = raw >= 360 ? raw - 360 : raw
    const exact = segments.find((segment) => angle >= segment.start && angle < segment.end)
    const closest = segments.reduce((best, segment) => {
      const mid = (segment.start + segment.end) / 2
      const distance = Math.min(Math.abs(angle - mid), 360 - Math.abs(angle - mid))
      return distance < best.distance ? { segment, distance } : best
    }, { segment: null as DonutSegment | null, distance: Number.POSITIVE_INFINITY }).segment
    setHovered(exact ?? closest)
    setPointer({
      left: Math.min(88, Math.max(12, ((event.clientX - rect.left) / rect.width) * 100)),
      // Sempre acima do anel, para não cobrir a fatia nem o total no centro.
      top: RING_TOP_PERCENT,
    })
  }

  return (
    <div className="donut" ref={root}>
      <div className="chart-frame donut-frame">
        <svg
          className="donut-svg"
          viewBox="0 0 180 180"
          role="img"
          aria-label={description}
          onMouseMove={handleMove}
          onMouseLeave={() => setHovered(null)}
          data-hovering={hovered !== null || undefined}
        >
          <circle className="donut-track" cx={CENTER} cy={CENTER} r={RADIUS} />
          {segments.map((segment) =>
            segment.path ? (
              <path
                key={segment.type}
                className="donut-segment"
                data-active={hovered?.type === segment.type || undefined}
                d={segment.path}
                pathLength={100}
                stroke={segment.color}
                strokeDasharray={100}
                strokeDashoffset={reduced ? 0 : 100}
              />
            ) : null,
          )}
          <text className="donut-center-value num" x={CENTER} y="86" textAnchor="middle">
            {formatCompactMoney(total)}
          </text>
          <text className="donut-center-label" x={CENTER} y="106" textAnchor="middle">
            Total
          </text>
        </svg>
        {hovered && (
          <ChartTooltip
            title={hovered.label}
            left={pointer.left}
            top={pointer.top}
            rows={[
              { label: valueLabel, value: formatMoney(hovered.total), color: hovered.color },
              {
                label: 'Participação',
                value: `${shareFormatter.format(hovered.percent)}%`,
              },
            ]}
            large
          />
        )}
      </div>

      <ul className="donut-legend">
        {legendSegments.map((segment) => (
          <li key={segment.type} data-active={hovered?.type === segment.type || undefined}>
            <span className="donut-swatch" style={{ background: segment.color }} aria-hidden="true" />
            <span className="donut-label">{segment.label}</span>
            <span className="donut-value num">{formatMoney(segment.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
