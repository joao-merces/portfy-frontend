import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AppRail } from '../components/AppRail'
import { Button, Field, Modal, Toast, useToast } from '../components/ui'
import type { ToastTone } from '../components/ui'
import { ApiError, api, clearToken, setToken } from '../lib/api'
import { describeError } from '../lib/errors'
import { showFormError, type FormErrorFeedback } from '../lib/formFeedback'
import { navigate, settingsHref } from '../lib/router'
import type { SettingsSection } from '../lib/router'
import { currentUiMode, setUiMode } from '../lib/uiMode'
import type { UiMode } from '../lib/uiMode'
import type { User, Wallet } from '../types'

const DELETE_CONFIRMATION = 'CONFIRMAR'

const SECTIONS: readonly { key: SettingsSection; label: string }[] = [
  { key: 'account', label: 'Conta pessoal' },
  { key: 'personalization', label: 'Personalização' },
]

type Notify = (message: string, tone?: ToastTone) => void
type FormErrors = Record<string, string>
type FormFeedback = FormErrorFeedback

/** Mostra o erro no campo, em um toast, e faz o campo tremer. */
function showFieldError(feedback: FormFeedback, message: string, field?: string) {
  showFormError(new Error(message), feedback, field)
}

/** Traduz um erro da API em erros de campo; sessão expirada leva ao login. */
function handleFailure(cause: unknown, feedback: FormFeedback) {
  const detail = describeError(cause)
  if (detail.status === 401) {
    clearToken()
    navigate('/login')
    return
  }
  showFormError(cause, feedback)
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

const UI_MODES: readonly { value: UiMode; label: string; description: string }[] = [
  { value: 'flat', label: 'Lisa', description: 'Visual anterior, com menos destaques.' },
  { value: 'cards', label: 'Baseado em cartões', description: 'Painéis elevados e hierarquia clara.' },
]

function PersonalizationSettings({ notify }: { notify: Notify }) {
  const [mode, setMode] = useState<UiMode>(currentUiMode)
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [name, setName] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Wallet | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const feedback: FormFeedback = { setErrors, notify, root: form }

  useEffect(() => {
    const controller = new AbortController()

    api
      .listWallets(controller.signal)
      .then(setWallets)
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

  function chooseMode(next: UiMode) {
    if (next === mode) return
    setUiMode(next)
    setMode(next)
    notify('Interface atualizada.', 'success')
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextName = name.trim()

    if (!nextName) {
      showFieldError(feedback, 'Informe o nome da carteira.', 'walletName')
      return
    }
    if (wallets.some((wallet) => wallet.name.toLowerCase() === nextName.toLowerCase())) {
      showFieldError(feedback, 'Já existe uma carteira com este nome.', 'walletName')
      return
    }

    setErrors({})
    setBusy(true)
    try {
      const wallet = await api.createWallet({ name: nextName })
      setWallets((current) => [...current, wallet])
      setName('')
      notify('Carteira criada.', 'success')
    } catch (cause) {
      handleFailure(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  async function handleSetDefault(wallet: Wallet) {
    setBusy(true)
    try {
      const updated = await api.setDefaultWallet(wallet.id)
      setWallets((current) =>
        current.map((item) => ({ ...item, is_default: item.id === updated.id })),
      )
      notify('Carteira padrão atualizada.', 'success')
    } catch (cause) {
      handleFailure(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    const target = deleteTarget

    setBusy(true)
    try {
      await api.deleteWallet(target.id)
      setWallets(await api.listWallets())
      setDeleteTarget(null)
      notify('Carteira excluída.', 'success')
    } catch (cause) {
      handleFailure(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  function closeDelete() {
    if (busy) return
    setDeleteTarget(null)
  }

  return (
    <div className="settings-sections">
      <SettingsRow
        title="Modo da interface"
        text="Escolha o visual da Visão geral. A preferência fica salva neste navegador."
      >
        <div className="ui-mode-options" role="radiogroup" aria-label="Modo da interface">
          {UI_MODES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              className={`ui-mode-option${mode === option.value ? ' ui-mode-option--active' : ''}`}
              onClick={() => chooseMode(option.value)}
            >
              <strong>{option.label}</strong>
              <span>{option.description}</span>
            </button>
          ))}
        </div>
      </SettingsRow>

      <SettingsRow
        title="Carteiras"
        text="Defina a carteira exibida ao abrir o app, crie novas carteiras ou remova as que não usa."
      >
        {loadError ? (
          <p className="notice">{loadError}</p>
        ) : wallets.length === 0 ? (
          <p className="panel-note">Nenhuma carteira encontrada.</p>
        ) : (
          <ul className="wallet-list">
            {wallets.map((wallet) => (
              <li className="wallet-item" key={wallet.id}>
                <div className="wallet-item-info">
                  <strong>{wallet.name}</strong>
                  {wallet.is_default && <span className="wallet-badge">Padrão</span>}
                </div>
                <div className="wallet-item-actions">
                  <Button
                    small
                    variant="quiet"
                    disabled={wallet.is_default || busy}
                    onClick={() => void handleSetDefault(wallet)}
                  >
                    Definir padrão
                  </Button>
                  <Button
                    small
                    className="button--danger"
                    disabled={busy}
                    onClick={() => setDeleteTarget(wallet)}
                  >
                    Excluir
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form
          ref={form}
          className="form settings-form wallet-create-form"
          noValidate
          onSubmit={(event) => void handleCreate(event)}
        >
          <Field
            id="settings-wallet-name"
            label="Nova carteira"
            dataField="walletName"
            value={name}
            placeholder="Ex.: Longo prazo"
            error={errors.walletName}
            required
            onChange={setName}
          />
          <div>
            <Button type="submit" small disabled={busy}>
              {busy ? 'Salvando…' : 'Criar carteira'}
            </Button>
          </div>
        </form>
      </SettingsRow>

      <Modal open={deleteTarget !== null} title="Excluir carteira" onClose={closeDelete}>
        <div className="delete-form">
          <p className="delete-form-text">
            Isso apaga a carteira “{deleteTarget?.name}” e todas as movimentações dela. Não é possível
            desfazer.
          </p>
          <div className="delete-form-actions">
            <Button variant="quiet" small onClick={closeDelete} disabled={busy}>
              Cancelar
            </Button>
            <Button
              small
              className="button--danger"
              disabled={busy}
              onClick={() => void handleDelete()}
            >
              {busy ? 'Excluindo…' : 'Excluir carteira'}
            </Button>
          </div>
        </div>
      </Modal>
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
        {section === 'personalization' && <PersonalizationSettings notify={showToast} />}
      </main>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
