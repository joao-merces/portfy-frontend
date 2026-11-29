import { useState } from 'react'
import type { FormEvent } from 'react'
import { describeError } from '../lib/errors'
import { api } from '../lib/api'
import type { Wallet } from '../types'
import { Button, Field, Icon, Popover } from './ui'

interface WalletPickerProps {
  wallets: Wallet[]
  selectedId: string
  onSelect: (id: string) => void
  onCreated: (wallet: Wallet) => void
  onError: (cause: unknown) => void
}

export function WalletPicker({
  wallets,
  selectedId,
  onSelect,
  onCreated,
  onError,
}: WalletPickerProps) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = wallets.find((wallet) => wallet.id === selectedId)

  async function handleCreate(event: FormEvent<HTMLFormElement>, close: () => void) {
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
      setName('')
      setCreating(false)
      onCreated(wallet)
      close()
    } catch (cause) {
      setError(describeError(cause).message)
      onError(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      className="wallet-trigger"
      panelLabel="Selecionar carteira"
      dataField="walletId"
      label={
        <>
          <span className="visually-hidden">Carteira: </span>
          <Icon name="wallet" />
          <span className="popover-value">{selected?.name ?? 'Nenhuma carteira'}</span>
          <Icon name="chevron" />
        </>
      }
    >
      {(close) => (
        <div className="wallet-popover">
          <p className="popover-title">Carteiras</p>
          <div className="wallet-options">
            {wallets.map((wallet) => (
              <button
                key={wallet.id}
                type="button"
                className="wallet-option"
                data-selected={wallet.id === selectedId || undefined}
                onClick={() => {
                  onSelect(wallet.id)
                  close()
                }}
              >
                <span>{wallet.name}</span>
                {wallet.id === selectedId && (
                  <span className="wallet-check">
                    <Icon name="check" />
                  </span>
                )}
              </button>
            ))}
            {wallets.length === 0 && <p className="popover-empty">Crie a primeira carteira.</p>}
          </div>

          <button
            type="button"
            className="popover-link"
            aria-expanded={creating}
            onClick={() => setCreating((value) => !value)}
          >
            <Icon name={creating ? 'close' : 'plus'} />
            {creating ? 'Cancelar' : 'Nova carteira'}
          </button>

          {creating && (
            <form
              className="popover-form"
              noValidate
              onSubmit={(event) => void handleCreate(event, close)}
            >
              <Field
                id="wallet-name"
                label="Nome da carteira"
                dataField="walletName"
                value={name}
                placeholder="Ex.: Investimentos"
                autoComplete="off"
                error={error}
                required
                onChange={setName}
              />
              <Button type="submit" block small disabled={busy}>
                {busy ? 'Criando…' : 'Criar carteira'}
              </Button>
            </form>
          )}
        </div>
      )}
    </Popover>
  )
}
