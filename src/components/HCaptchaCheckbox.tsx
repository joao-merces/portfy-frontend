import { useEffect, useRef, useState } from 'react'
import type { HCaptchaApi } from '../lib/hcaptcha'
import { loadHCaptcha } from '../lib/hcaptcha'
import { currentTheme, type Theme } from '../lib/theme'

interface HCaptchaCheckboxProps {
  sitekey: string
  onVerify: (token: string | null) => void
}

export function HCaptchaCheckbox({ sitekey, onVerify }: HCaptchaCheckboxProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<Theme>(currentTheme)

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()))
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let active = true
    let api: HCaptchaApi | undefined
    let widgetId: string | undefined

    loadHCaptcha()
      .then((hcaptcha) => {
        api = hcaptcha
        const container = containerRef.current
        if (!active || !container) return

        container.replaceChildren()
        widgetId = hcaptcha.render(container, {
          sitekey,
          theme,
          callback: (token: string) => onVerify(token),
          'expired-callback': () => onVerify(null),
          'error-callback': () => onVerify(null),
        })
      })
      .catch(() => onVerify(null))

    return () => {
      active = false
      onVerify(null)
      if (api && widgetId !== undefined) api.reset(widgetId)
    }
  }, [sitekey, theme, onVerify])

  return <div className="captcha" ref={containerRef} />
}
