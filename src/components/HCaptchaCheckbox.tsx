import { useEffect, useRef } from 'react'
import type { HCaptchaApi } from '../lib/hcaptcha'
import { loadHCaptcha } from '../lib/hcaptcha'

interface HCaptchaCheckboxProps {
  sitekey: string
  theme?: 'light' | 'dark'
  onVerify: (token: string | null) => void
}

export function HCaptchaCheckbox({ sitekey, theme = 'dark', onVerify }: HCaptchaCheckboxProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    let api: HCaptchaApi | undefined
    let widgetId: string | undefined

    loadHCaptcha()
      .then((hcaptcha) => {
        api = hcaptcha
        if (!active || !containerRef.current) return

        widgetId = hcaptcha.render(containerRef.current, {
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
      if (api && widgetId !== undefined) api.reset(widgetId)
    }
  }, [sitekey, theme, onVerify])

  return <div className="captcha" ref={containerRef} />
}
