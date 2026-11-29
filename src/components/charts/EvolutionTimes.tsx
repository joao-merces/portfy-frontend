import { useEffect, useRef, useState } from 'react'
import { formatMonthYear } from '../../lib/format'

interface EvolutionTimesProps<T extends { date: Date }> {
  points: T[]
  xPercentFor: (index: number, point: T) => number
  /** Inclina os rótulos (MM/AA) quando o período exibido passa de um ano. */
  allowRotated?: boolean
}

// Largura reservada para cada rótulo ("set/26") mais o respiro entre eles.
const HORIZONTAL_LABEL_WIDTH = 44
const HORIZONTAL_LABEL_GAP = 14
// Inclinados a 45°, cada rótulo ocupa na horizontal pouco mais que a altura da linha.
const ROTATED_LABEL_WIDTH = 16
const ROTATED_LABEL_GAP = 6

interface TimeLabel {
  key: string
  label: string
  left: number
}

function numericMonthYear(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = String(date.getFullYear() % 100).padStart(2, '0')
  return `${month}/${year}`
}

/** Verdadeiro quando o intervalo entre o primeiro e o último ponto passa de 12 meses. */
function spansMoreThanAYear(points: { date: Date }[]): boolean {
  if (points.length < 2) return false
  const first = points[0].date
  const last = points[points.length - 1].date
  const months = (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth()
  return months > 12
}

/** Escolhe rótulos que cabem lado a lado, sempre mantendo o último. */
function pickLabels(
  candidates: TimeLabel[],
  widthPx: number,
  labelWidth: number,
  labelGap: number,
): TimeLabel[] {
  if (widthPx <= 0) return candidates.length > 0 ? [candidates[candidates.length - 1]] : []
  const minGap = ((labelWidth + labelGap) / widthPx) * 100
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

export function EvolutionTimes<T extends { date: Date }>({
  points,
  xPercentFor,
  allowRotated = false,
}: EvolutionTimesProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const rotated = allowRotated && spansMoreThanAYear(points)

  const candidates = points
    .map((point, index) => ({
      key: `${point.date.getTime()}-${index}`,
      label: rotated ? numericMonthYear(point.date) : formatMonthYear(point.date),
      left: xPercentFor(index, point),
    }))
    .filter((item, index, all) => index === 0 || item.label !== all[index - 1].label)

  const labelWidth = rotated ? ROTATED_LABEL_WIDTH : HORIZONTAL_LABEL_WIDTH
  const labelGap = rotated ? ROTATED_LABEL_GAP : HORIZONTAL_LABEL_GAP
  const visible = pickLabels(candidates, width, labelWidth, labelGap)
  const edge = width > 0 ? (labelWidth / 2 / width) * 100 : 0

  return (
    <div
      className={`chart-times chart-times--points chart-times--evolution${rotated ? ' chart-times--rotated' : ''}`}
      data-field="evolution-times"
      aria-hidden="true"
      ref={ref}
    >
      {visible.map((item) => {
        // Inclinados, o fim do rótulo encosta no ponto. Retos, nas bordas o
        // rótulo é alinhado para dentro em vez de centralizado.
        const align = rotated
          ? 'rotated'
          : item.left < edge ? 'start' : item.left > 100 - edge ? 'end' : 'center'
        return (
          <span className={`chart-time chart-time--${align}`} key={item.key} style={{ left: `${item.left}%` }}>
            {item.label}
          </span>
        )
      })}
    </div>
  )
}
