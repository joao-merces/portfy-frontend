import { useEffect, useMemo, useRef } from 'react'
import { animate, createScope } from 'animejs'
import { EASE, MOTION, cascadeStep } from '../../lib/motion'
import { formatMoney, formatPercent } from '../../lib/format'
import type { AssetGroup } from '../../lib/portfolio'

export function AllocationChart({ groups }: { groups: AssetGroup[] }) {
  const root = useRef<HTMLDivElement>(null)
  const scope = useRef<ReturnType<typeof createScope> | null>(null)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const total = groups.reduce((sum, group) => sum + group.total, 0)
  const rows = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        percent: total > 0 ? (group.total / total) * 100 : 0,
      })),
    [groups, total],
  )

  useEffect(() => {
    if (!root.current || reduced || rows.length === 0) return

    const fills = root.current.querySelectorAll<HTMLElement>('.allocation-fill')

    scope.current = createScope({ root }).add(() => {
      const step = cascadeStep(fills.length, 80)
      fills.forEach((fill, index) => {
        animate(fill, {
          width: ['0%', `${rows[index].percent}%`],
          duration: MOTION.slow * 2,
          delay: MOTION.quick + index * step,
          ease: EASE.emphasis,
        })
      })
    })

    return () => {
      scope.current?.revert()
      scope.current = null
    }
  }, [rows, reduced])

  return (
    <div ref={root}>
      {rows.map((row) => (
        <div className="allocation-row" key={row.type}>
          <div className="allocation-meta">
            <span className="allocation-name">{row.label}</span>
            <span className="allocation-percent num">{formatPercent(row.percent)}</span>
          </div>
          <div className="allocation-track">
            <span
              className="allocation-fill"
              style={reduced ? { width: `${row.percent}%` } : undefined}
            />
          </div>
          <p className="allocation-total num">{formatMoney(row.total)}</p>
        </div>
      ))}
    </div>
  )
}
