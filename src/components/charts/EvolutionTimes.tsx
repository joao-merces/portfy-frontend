import { useEffect, useRef, useState } from 'react'
import { formatMonthYear } from '../../lib/format'

interface EvolutionTimesProps<T extends { date: Date }> {
  points: T[]
  xPercentFor: (index: number, point: T) => number
}

// Largura reservada para cada rótulo ("set/26") mais o respiro entre eles.
const LABEL_WIDTH = 44
const LABEL_GAP = 14

interface TimeLabel {
  key: string
  label: string
  left: number
}

/** Escolhe rótulos que cabem lado a lado, sempre mantendo o último. */
function pickLabels(candidates: TimeLabel[], widthPx: number): TimeLabel[] {
  if (widthPx <= 0) return candidates.length > 0 ? [candidates[candidates.length - 1]] : []
  const minGap = ((LABEL_WIDTH + LABEL_GAP) / widthPx) * 100
  const picked: TimeLabel[] = []

  for (const item of candidates) {
    const previous = picked[picked.length - 1]
    if (!previous || item.left - previous.left >= minGap) picked.push(item)
  }

  const last = candidates[candidates.length - 1]
  if (last && picked[picked.length - 1] !== last) {
    while (picked.length > 0 && last.left - picked[picked.length - 1].left < minGap) {
      picked.pop()
    }
    picked.push(last)
  }

  return picked
}

export function EvolutionTimes<T extends { date: Date }>({ points, xPercentFor }: EvolutionTimesProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const candidates = points
    .map((point, index) => ({
      key: `${point.date.getTime()}-${index}`,
      label: formatMonthYear(point.date),
      left: xPercentFor(index, point),
    }))
    .filter((item, index, all) => index === 0 || item.label !== all[index - 1].label)

  const visible = pickLabels(candidates, width)
  const edge = width > 0 ? (LABEL_WIDTH / 2 / width) * 100 : 0

  return (
    <div
      className="chart-times chart-times--points chart-times--evolution"
      data-field="evolution-times"
      aria-hidden="true"
      ref={ref}
    >
      {visible.map((item) => {
        // Nas bordas, alinha o rótulo para dentro em vez de centralizar.
        const align = item.left < edge ? 'start' : item.left > 100 - edge ? 'end' : 'center'
        return (
          <span className={`chart-time chart-time--${align}`} key={item.key} style={{ left: `${item.left}%` }}>
            {item.label}
          </span>
        )
      })}
    </div>
  )
}
