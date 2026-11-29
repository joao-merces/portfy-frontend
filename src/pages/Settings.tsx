import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode, RefObject } from 'react'
import { AppRail } from '../components/AppRail'
import { Button, Field, Modal, Toast, useToast } from '../components/ui'
import type { ToastTone } from '../components/ui'
import { ApiError, api, clearToken, setToken } from '../lib/api'
import { describeError } from '../lib/errors'
import { revealFieldError } from '../lib/motion'
import { navigate, settingsHref } from '../lib/router'
import type { SettingsSection } from '../lib/router'
import type { User } from '../types'

const DELETE_CONFIRMATION = 'CONFIRMAR'

const SECTIONS: readonly { key: SettingsSection; label: string }[] = [
  { key: 'account', label: 'Conta pessoal' },
]

type Notify = (message: string, tone?: ToastTone) => void
type FormErrors = Record<string, string>

interface FormFeedback {
  setErrors: (errors: FormErrors) => void
  notify: Notify
  root: RefObject<HTMLFormElement | null>
}

/** Mostra o erro no campo, em um toast, e faz o campo tremer. */
function showFieldError({ setErrors, notify, root }: FormFeedback, message: string, field?: string) {
  setErrors({ [field ?? 'form']: message })
  notify(message, 'error')
  if (field) {
    // Espera o React aplicar o estado de erro antes de animar o campo.
    window.requestAnimationFrame(() => revealFieldError(field, root.current ?? document))
  }
}

/** Traduz um erro da API em erros de campo; sessão expirada leva ao login. */
function handleFailure(cause: unknown, feedback: FormFeedback) {
  const detail = describeError(cause)
  if (detail.status === 401) {
    clearToken()
    navigate('/login')
    return
  }
  showFieldError(feedback, detail.message, detail.field)
}

function SettingsRow({
  title,
  text,
  danger = false,
  children,
}: {
  title: string
  text: string
  danger?: boolean
  children: ReactNode
}) {
  return (
    <section className={`settings-row${danger ? ' settings-row--danger' : ''}`}>
      <div className="settings-row-head">
        <h2 className="panel-title">{title}</h2>
        <p className="panel-note">{text}</p>
      </div>
      <div className="settings-row-body">{children}</div>
    </section>
  )
}

function EmailForm({
  user,
  onUpdated,
  notify,
}: {
  user: User | null
  onUpdated: (user: User) => void
  notify: Notify
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const feedback: FormFeedback = { setErrors, notify, root: form }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextEmail = email.trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      showFieldError(feedback, 'Informe um e-mail válido.', 'email')
      return
    }
    if (!password) {
      showFieldError(feedback, 'Informe a senha atual.', 'currentPassword')
      return
    }
    if (user && nextEmail.toLowerCase() === user.email.toLowerCase()) {
      showFieldError(feedback, 'Este já é o e-mail da conta.', 'email')
      return
    }

    setErrors({})
    setBusy(true)
    try {
      const response = await api.updateEmail({ email: nextEmail, current_password: password })
      setToken(response.token)
      onUpdated(response.user)
      setEmail('')
      setPassword('')
      notify('E-mail atualizado.', 'success')
    } catch (cause) {
      handleFailure(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={form} className="form settings-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
      <Field
        id="settings-email"
        label="Novo e-mail"
        type="email"
        dataField="email"
        value={email}
        placeholder={user?.email ?? 'voce@exemplo.com'}
        autoComplete="email"
        error={errors.email}
        required
        onChange={setEmail}
      />
      <Field
        id="settings-email-password"
        label="Senha atual"
        type="password"
        dataField="currentPassword"
        value={password}
        autoComplete="current-password"
        error={errors.currentPassword}
        required
        onChange={setPassword}
      />
      {errors.form && <p className="notice field-notice">{errors.form}</p>}
      <div>
        <Button type="submit" small disabled={busy}>
          {busy ? 'Salvando…' : 'Alterar e-mail'}
        </Button>
      </div>
    </form>
  )
}

function PasswordForm({ notify }: { notify: Notify }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const feedback: FormFeedback = { setErrors, notify, root: form }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!current) {
      showFieldError(feedback, 'Informe a senha atual.', 'currentPassword')
      return
    }
    if (next.length < 8) {
      showFieldError(feedback, 'A nova senha deve ter pelo menos 8 caracteres.', 'newPassword')
      return
    }
    if (next !== confirm) {
      showFieldError(feedback, 'As senhas não coincidem.', 'confirmPassword')
      return
    }

    setErrors({})
    setBusy(true)
    try {
      await api.updatePassword({ current_password: current, new_password: next })
      setCurrent('')
      setNext('')
      setConfirm('')
      notify('Senha alterada.', 'success')
    } catch (cause) {
      handleFailure(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={form} className="form settings-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
      <Field
        id="settings-password-current"
        label="Senha atual"
        type="password"
        dataField="currentPassword"
        value={current}
        autoComplete="current-password"
        error={errors.currentPassword}
        required
        onChange={setCurrent}
      />
      <Field
        id="settings-password-new"
        label="Nova senha"
        type="password"
        dataField="newPassword"
        value={next}
        autoComplete="new-password"
        error={errors.newPassword}
        required
        onChange={setNext}
      />
      <Field
        id="settings-password-confirm"
        label="Confirmar nova senha"
        type="password"
        dataField="confirmPassword"
        value={confirm}
        autoComplete="new-password"
        error={errors.confirmPassword}
        required
        onChange={setConfirm}
      />
      {errors.form && <p className="notice field-notice">{errors.form}</p>}
      <div>
        <Button type="submit" small disabled={busy}>
          {busy ? 'Salvando…' : 'Alterar senha'}
        </Button>
      </div>
    </form>
  )
}

function DeleteAccount({ notify }: { notify: Notify }) {
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const confirmed = confirmation === DELETE_CONFIRMATION

  function close() {
    if (busy) return
    setOpen(false)
    setConfirmation('')
    setErrors({})
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const feedback: FormFeedback = { setErrors, notify, root: form }

    if (!confirmed) {
      showFieldError(feedback, `Digite ${DELETE_CONFIRMATION} para excluir a conta.`, 'confirmation')
      return
    }

    setErrors({})
    setBusy(true)
    try {
      await api.deleteAccount(confirmation)
      clearToken()
      navigate('/')
    } catch (cause) {
      handleFailure(cause, feedback)
      setBusy(false)
    }
  }

  return (
    <>
      <Button small className="button--danger" onClick={() => setOpen(true)}>
        Excluir conta
      </Button>
      <Modal open={open} title="Excluir conta" onClose={close}>
        <form ref={form} className="delete-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
          <p className="delete-form-text">
            Isso apaga sua conta, todas as carteiras e movimentações. Não é possível desfazer.
          </p>
          <Field
            id="settings-delete-confirmation"
            label={`Digite ${DELETE_CONFIRMATION} para confirmar`}
            dataField="confirmation"
            value={confirmation}
            placeholder={DELETE_CONFIRMATION}
            autoComplete="off"
            error={errors.confirmation}
            required
            onChange={setConfirmation}
          />
          {errors.form && <p className="notice field-notice">{errors.form}</p>}
          <div className="delete-form-actions">
            <Button variant="quiet" small onClick={close} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" small className="button--danger" disabled={!confirmed || busy}>
              {busy ? 'Excluindo…' : 'Excluir definitivamente'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

function AccountSettings({ notify }: { notify: Notify }) {
  const [user, setUser] = useState<User | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    api
      .getAccount(controller.signal)
      .then(setUser)
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && cause.status === 401) {
          clearToken()
          navigate('/login')
          return
        }
        setLoadError(describeError(cause).message)
      })

    return () => controller.abort()
  }, [])

  return (
    <div className="settings-sections">
      <SettingsRow title="Dados da conta" text="Informações da conta conectada.">
        {loadError ? (
          <p className="notice">{loadError}</p>
        ) : (
          <dl className="settings-facts">
            <div>
              <dt>Nome</dt>
              <dd>{user?.name ?? '…'}</dd>
            </div>
            <div>
              <dt>E-mail</dt>
              <dd>{user?.email ?? '…'}</dd>
            </div>
          </dl>
        )}
      </SettingsRow>

      <SettingsRow title="E-mail" text="Usado para entrar na conta. Confirme com sua senha atual.">
        <EmailForm user={user} onUpdated={setUser} notify={notify} />
      </SettingsRow>

      <SettingsRow title="Senha" text="Use pelo menos 8 caracteres.">
        <PasswordForm notify={notify} />
      </SettingsRow>

      <SettingsRow
        title="Excluir conta"
        text="Remove permanentemente a conta, as carteiras e todas as movimentações."
        danger
      >
        <DeleteAccount notify={notify} />
      </SettingsRow>
    </div>
  )
}

export function Settings({ section }: { section: SettingsSection }) {
  const { toast, showToast, dismissToast } = useToast()

  return (
    <div className="app-shell">
      <AppRail active="settings" />

      <main className="content">
        <div className="page-head">
          <div>
            <h1 className="page-title">Configurações</h1>
            <p className="page-sub">Gerencie sua conta e preferências.</p>
          </div>
        </div>

        <nav className="settings-tabs segmented" aria-label="Seções das configurações">
          {SECTIONS.map((item) => (
            <a
              key={item.key}
              className="segment"
              href={settingsHref(item.key)}
              aria-current={section === item.key ? 'page' : undefined}
              data-active={section === item.key || undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {section === 'account' && <AccountSettings notify={showToast} />}
      </main>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
