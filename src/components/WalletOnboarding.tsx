import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../lib/api'
import { describeError } from '../lib/errors'
import type { Wallet } from '../types'
import { Button, Field, Icon } from './ui'

interface WalletOnboardingProps {
  onCreated: (wallet: Wallet) => void
  onError: (cause: unknown) => void
}

export function WalletOnboarding({ onCreated, onError }: WalletOnboardingProps) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.querySelector<HTMLInputElement>('#onboarding-wallet-name')?.focus()
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmed = name.trim()
    if (!trimmed) {
      const failure = new Error('Wallet name is required')
      setError(describeError(failure).message)
      onError(failure)
      return
    }

    setBusy(true)

    try {
      const wallet = await api.createWallet({ name: trimmed })
      setError('')
      onCreated(wallet)
    } catch (cause) {
      setError(describeError(cause).message)
      onError(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="onboarding-backdrop">
      <div
        className="popover-panel wallet-onboarding"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <div className="onboarding-head">
          <span className="onboarding-icon">
            <Icon name="wallet" size={22} />
          </span>
          <div>
            <h2 className="onboarding-title" id="onboarding-title">
              Crie sua primeira carteira
            </h2>
            <p className="onboarding-text">
              Dê um nome para começar. O painel libera depois que a carteira for criada.
            </p>
          </div>
        </div>

        <form className="wallet-onboarding-form" noValidate onSubmit={handleSubmit}>
          <Field
            id="onboarding-wallet-name"
            label="Nome da carteira"
            dataField="walletName"
            value={name}
            placeholder="Ex.: Investimentos"
            autoComplete="off"
            error={error}
            required
            onChange={setName}
          />
          <Button type="submit" block disabled={busy}>
            <Icon name="plus" />
            {busy ? 'Criando…' : 'Criar carteira'}
          </Button>
        </form>
      </div>
    </div>
  )
}
