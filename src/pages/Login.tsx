import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, setToken } from '../lib/api'
import { showFormError } from '../lib/formFeedback'
import { navigate } from '../lib/router'
import { Button, Field, Logo, Toast, useToast } from '../components/ui'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const { toast, showToast, dismissToast } = useToast()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setErrors({})

    const feedback = { notify: showToast, setErrors }
    if (!email.trim()) {
      showFormError(new Error('Informe o e-mail.'), feedback, 'email')
      setBusy(false)
      return
    }
    if (!password) {
      showFormError(new Error('Informe a senha.'), feedback, 'password')
      setBusy(false)
      return
    }

    try {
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
          <h1 className="auth-title">Entrar na carteira</h1>
          <p className="auth-text">Use o e-mail e a senha da sua conta Portfy.</p>
        </div>

        <form className="form" noValidate onSubmit={handleSubmit}>
          <Field
            id="login-email"
            label="E-mail"
            type="email"
            dataField="email"
            value={email}
            placeholder="voce@exemplo.com"
            autoComplete="email"
            error={errors.email}
            required
            onChange={setEmail}
          />
          <Field
            id="login-password"
            label="Senha"
            type="password"
            dataField="password"
            value={password}
            autoComplete="current-password"
            error={errors.password}
            required
            onChange={setPassword}
          />
          <div className="form-actions">
            <Button type="submit" block disabled={busy}>
              {busy ? 'Entrando…' : 'Entrar'}
            </Button>
          </div>
        </form>

        <p className="auth-alt">
          Ainda não tem conta? <a href="#/register">Criar conta</a>
        </p>
        <a className="auth-back" href="#/">
          Voltar ao início
        </a>
        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </div>
  )
}
