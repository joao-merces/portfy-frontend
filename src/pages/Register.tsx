import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, setToken } from '../lib/api'
import { showFormError } from '../lib/formFeedback'
import { navigate } from '../lib/router'
import { Button, Field, Logo, Toast, useToast } from '../components/ui'

export function Register() {
  const [name, setName] = useState('')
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

    try {
      await api.register({ name, email, password })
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
