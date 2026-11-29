import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, api, setToken } from '../lib/api'
import { navigate } from '../lib/router'
import { Button, Field, Logo } from '../components/ui'

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Não foi possível criar a conta. Tente novamente.'
}

export function Register() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')

    try {
      await api.register({ name, email, password })
      const response = await api.login({ email, password })
      setToken(response.token)
      navigate('/dashboard')
    } catch (cause) {
      setError(errorMessage(cause))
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

        <form className="form" onSubmit={handleSubmit}>
          <Field
            id="register-name"
            label="Nome"
            value={name}
            placeholder="Seu nome"
            autoComplete="name"
            required
            onChange={setName}
          />
          <Field
            id="register-email"
            label="E-mail"
            type="email"
            value={email}
            placeholder="voce@exemplo.com"
            autoComplete="email"
            required
            onChange={setEmail}
          />
          <Field
            id="register-password"
            label="Senha"
            type="password"
            value={password}
            placeholder="Pelo menos 8 caracteres"
            autoComplete="new-password"
            required
            onChange={setPassword}
          />
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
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
      </div>
    </div>
  )
}
