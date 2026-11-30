export interface HCaptchaApi {
  render: (container: HTMLElement, params: Record<string, unknown>) => string
  reset: (widgetId?: string) => void
}

type HCaptchaWindow = Window & {
  hcaptcha?: HCaptchaApi
  __portfyHCaptchaReady?: () => void
}

const SCRIPT_ID = 'portfy-hcaptcha'
let loader: Promise<HCaptchaApi> | null = null

export function loadHCaptcha(): Promise<HCaptchaApi> {
  if (loader) return loader

  loader = new Promise<HCaptchaApi>((resolve, reject) => {
    const target = window as HCaptchaWindow

    if (target.hcaptcha) {
      resolve(target.hcaptcha)
      return
    }

    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    const script = existing ?? document.createElement('script')
    script.id = SCRIPT_ID
    script.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=__portfyHCaptchaReady'
    script.async = true
    script.defer = true

    target.__portfyHCaptchaReady = () => {
      if (target.hcaptcha) {
        resolve(target.hcaptcha)
        return
      }
      loader = null
      reject(new Error('hCaptcha não inicializou.'))
    }

    script.onerror = () => {
      loader = null
      reject(new Error('Não foi possível carregar o hCaptcha.'))
    }

    if (!existing) document.head.appendChild(script)
  })

  return loader
}
