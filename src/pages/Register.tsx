import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, setToken } from '../lib/api'
import { showFormError } from '../lib/formFeedback'
import { navigate } from '../lib/router'
import { Button, Field, Logo, Toast, useToast } from '../components/ui'
import { HCaptchaCheckbox } from '../components/HCaptchaCheckbox'

const sitekey = import.meta.env.VITE_HCAPTCHA_SITEKEY ?? ''

export function Register() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const { toast, showToast, dismissToast } = useToast()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setErrors({})

    const feedback = { notify: showToast, setErrors }
    if (!name.trim()) {
      showFormError(new Error('Informe seu nome.'), feedback, 'name')
      setBusy(false)
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showFormError(new Error('Informe um e-mail válido.'), feedback, 'email')
      setBusy(false)
      return
    }
    if (password.length < 8) {
      showFormError(new Error('A senha deve ter pelo menos 8 caracteres.'), feedback, 'password')
      setBusy(false)
      return
    }
    if (!sitekey) {
      showFormError(new Error('Captcha não configurado.'), feedback, 'captcha')
      setBusy(false)
      return
    }
    if (!captchaToken) {
      showFormError(new Error('Confirme que você é uma pessoa.'), feedback, 'captcha')
      setBusy(false)
      return
    }

    try {
      await api.register({ name, email, password, captcha_token: captchaToken })
      const response = await api.login({ email, password })
      setToken(response.token)
      navigate('/dashboard')
    } catch (cause) {
      showFormError(cause, { notify: showToast, setErrors })
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-box">
        <Logo />
        <div className="auth-head">
          <h1 className="auth-title">Criar conta</h1>
          <p className="auth-text">Uma conta para acompanhar todas as suas carteiras.</p>
        </div>

        <form className="form" noValidate onSubmit={handleSubmit}>
          <Field
            id="register-name"
            label="Nome"
            dataField="name"
            value={name}
            error={errors.name}
            placeholder="Seu nome"
            autoComplete="name"
            required
            onChange={setName}
          />
          <Field
            id="register-email"
            label="E-mail"
            type="email"
            dataField="email"
            value={email}
            error={errors.email}
            placeholder="voce@exemplo.com"
            autoComplete="email"
            required
            onChange={setEmail}
          />
          <Field
            id="register-password"
            label="Senha"
            type="password"
            dataField="password"
            value={password}
            error={errors.password}
            placeholder="Pelo menos 8 caracteres"
            autoComplete="new-password"
            required
            onChange={setPassword}
          />
          {sitekey ? (
            <div className="captcha-field" data-field="captcha" tabIndex={-1}>
              <HCaptchaCheckbox sitekey={sitekey} onVerify={setCaptchaToken} />
            </div>
          ) : (
            <p className="field-hint field-hint--warning">Captcha não configurado.</p>
          )}
          <div className="form-actions">
            <Button type="submit" block disabled={busy}>
              {busy ? 'Criando conta…' : 'Criar conta'}
            </Button>
          </div>
        </form>

        <p className="auth-alt">
          Já tem conta? <a href="#/login">Entrar</a>
        </p>
        <a className="auth-back" href="#/">
          Voltar ao início
        </a>
        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </div>
  )
}
