import { useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { api, listB3Tickers } from '../lib/api'
import { searchCatalogAssets } from '../lib/assetCatalog'
import type { CatalogGroup } from '../lib/assetCatalog'
import { describeError } from '../lib/errors'
import {
  formatAssetName,
  formatQuantity,
  maskDecimalInput,
  parseDecimalInput,
  toMaskedDecimal,
} from '../lib/format'
import { ASSET_TYPE_LABELS, ASSET_TYPE_ORDER, isUsdAsset } from '../types'
import type { Position, TickerSuggestion } from '../types'
import { Button, Field, Icon, Popover, SelectField } from './ui'

interface TransactionPopoverProps {
  walletId: string
  positions: Position[]
  onCreated: () => void
  onError: (cause: unknown) => void
}

interface TransactionDraft {
  walletId: string
  assetName: string
  assetType: string
  transactionType: string
  quantity: string
  price: string
  transactionDate: string
}

type TickerGroup = 'BRAZILIAN' | CatalogGroup

function tickerGroup(assetType: string): TickerGroup | null {
  if (assetType.startsWith('BRAZILIAN_')) return 'BRAZILIAN'
  if (assetType === 'CRYPTO') return 'CRYPTO'
  if (isUsdAsset(assetType)) return 'US'
  return null
}

function todayValue(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const PRICE_DECIMALS = 2
const CRYPTO_QUANTITY_DECIMALS = 8

function isCryptoAsset(assetType: string): boolean {
  return assetType === 'CRYPTO'
}

function parseDecimal(value: string): number {
  return parseDecimalInput(value)
}

/** Ajusta a quantidade já digitada ao formato da nova classe de ativo. */
function convertQuantity(value: string, fromType: string, toType: string): string {
  const fromCrypto = isCryptoAsset(fromType)
  const toCrypto = isCryptoAsset(toType)
  if (fromCrypto === toCrypto || !value) return value

  const parsed = parseDecimalInput(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return ''
  return toCrypto ? toMaskedDecimal(parsed, CRYPTO_QUANTITY_DECIMALS) : String(parsed)
}

function suggestionAssetType(item: TickerSuggestion): string {
  if (item.assetType && ASSET_TYPE_LABELS[item.assetType]) {
    return item.assetType
  }
  if (
    item.subType === 'fii' ||
    item.subType === 'fi-infra' ||
    item.subType === 'fi-agro' ||
    item.subType === 'fip' ||
    item.subType === 'fidc'
  ) {
    return 'BRAZILIAN_FII'
  }
  if (item.subType === 'etf') {
    return 'BRAZILIAN_ETF'
  }
  return 'BRAZILIAN_STOCK'
}

function validateTransaction(
  draft: TransactionDraft,
  positions: Position[],
  maxDate: string,
): Error | null {
  if (!draft.walletId) return new Error('Wallet not found')
  if (!draft.assetName.trim()) return new Error('Asset name is required')
  if (!ASSET_TYPE_LABELS[draft.assetType]) return new Error('Invalid asset type')
  if (draft.transactionType !== 'BUY' && draft.transactionType !== 'SELL') {
    return new Error('Invalid transaction type')
  }

  const parsedQuantity = parseDecimal(draft.quantity)
  if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
    return new Error('Quantity must be greater than zero')
  }

  const parsedPrice = parseDecimal(draft.price)
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return new Error('Price must be greater than zero')
  }

  const parsedDate = new Date(`${draft.transactionDate}T00:00:00`)
  if (Number.isNaN(parsedDate.getTime())) {
    return new Error('Invalid transaction date')
  }
  if (draft.transactionDate > maxDate) {
    return new Error('Transaction date cannot be in the future')
  }

  if (draft.transactionType === 'SELL') {
    const position = positions.find(
      (item) => formatAssetName(item.asset_name) === draft.assetName.trim(),
    )
    if (!position || parsedQuantity > position.quantity) {
      return new Error('Insufficient quantity')
    }
  }

  return null
}

export function TransactionPopover({
  walletId,
  positions,
  onCreated,
  onError,
}: TransactionPopoverProps) {
  const [assetName, setAssetName] = useState('')
  const [assetType, setAssetType] = useState('BRAZILIAN_STOCK')
  const [transactionType, setTransactionType] = useState('BUY')
  const [quantity, setQuantity] = useState('')
  const [price, setPrice] = useState('')
  const [today] = useState(todayValue)
  const [transactionDate, setTransactionDate] = useState(today)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [suggestions, setSuggestions] = useState<TickerSuggestion[]>([])
  const [suggestionIndex, setSuggestionIndex] = useState(0)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [selectedTicker, setSelectedTicker] = useState('')

  const assetOptions = ASSET_TYPE_ORDER.map((value) => ({
    value,
    label: ASSET_TYPE_LABELS[value] ?? value,
  }))

  const isSell = transactionType === 'SELL'
  const isUsd = isUsdAsset(assetType)
  const isCrypto = isCryptoAsset(assetType)
  const group = tickerGroup(assetType)
  const tickerQuery = assetName.trim()
  const shouldLookupTickers = group !== null && tickerQuery.length >= 2 && tickerQuery !== selectedTicker
  const visibleSuggestions = shouldLookupTickers && suggestionsOpen ? suggestions : []
  const assetPlaceholder =
    group === 'US'
      ? 'Ex.: AAPL ou Apple'
      : group === 'CRYPTO'
        ? 'Ex.: BTC ou Bitcoin'
        : 'Ex.: PETR4 ou Petrobras'
  const available = positions.find(
    (item) => formatAssetName(item.asset_name) === assetName.trim(),
  )

  useEffect(() => {
    if (!group || !shouldLookupTickers) {
      return
    }

    let active = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const lookup =
        group === 'BRAZILIAN'
          ? listB3Tickers(tickerQuery, controller.signal)
          : Promise.resolve(searchCatalogAssets(group, tickerQuery))

      void lookup
        .then((items) => {
          if (!active) return
          setSuggestions(items)
          setSuggestionIndex(0)
          setSuggestionsOpen(items.length > 0)
        })
        .catch(() => {
          if (!active) return
          setSuggestions([])
          setSuggestionsOpen(false)
        })
    }, 220)

    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [group, shouldLookupTickers, tickerQuery])

  function changeAssetType(nextType: string) {
    setQuantity((current) => convertQuantity(current, assetType, nextType))
    setAssetType(nextType)
  }

  function chooseSuggestion(item: TickerSuggestion) {
    setAssetName(formatAssetName(item.symbol))
    changeAssetType(suggestionAssetType(item))
    setSelectedTicker(formatAssetName(item.symbol))
    setSuggestions([])
    setSuggestionIndex(0)
    setSuggestionsOpen(false)
    setErrors((current) => {
      const next = { ...current }
      delete next.assetName
      delete next.assetType
      return next
    })
  }

  function handleAssetKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (visibleSuggestions.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSuggestionIndex((current) => (current + 1) % visibleSuggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSuggestionIndex(
        (current) => (current - 1 + visibleSuggestions.length) % visibleSuggestions.length,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      chooseSuggestion(visibleSuggestions[suggestionIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setSuggestionsOpen(false)
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>, close: () => void) {
    event.preventDefault()

    const validationError = validateTransaction(
      {
        walletId,
        assetName,
        assetType,
        transactionType,
        quantity,
        price,
        transactionDate,
      },
      positions,
      today,
    )

    if (validationError) {
      const detail = describeError(validationError)
      setErrors(detail.toastOnly ? {} : { [detail.field ?? 'form']: detail.message })
      onError(validationError)
      return
    }

    setErrors({})
    setBusy(true)

    try {
      await api.createTransaction({
        wallet_id: walletId,
        asset_name: assetName.trim(),
        asset_type: assetType,
        transaction_type: transactionType,
        quantity: parseDecimal(quantity),
        price: parseDecimal(price),
        transaction_date: new Date(`${transactionDate}T00:00:00`).toISOString(),
      })

      setAssetName('')
      setSelectedTicker('')
      setSuggestions([])
      setSuggestionIndex(0)
      setSuggestionsOpen(false)
      setQuantity('')
      setPrice('')
      setTransactionDate(today)
      onCreated()
      close()
    } catch (cause) {
      const detail = describeError(cause)
      if (detail.toastOnly) {
        setErrors({})
      } else {
        setErrors((current) => ({ ...current, [detail.field ?? 'form']: detail.message }))
      }
      onError(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      className="button"
      panelLabel="Adicionar movimentação"
      disabled={!walletId}
      label={
        <>
          <Icon name="plus" />
          <span>{walletId ? 'Adicionar movimentação' : 'Crie uma carteira para começar'}</span>
        </>
      }
    >
      {(close) => (
        <form className="transaction-form" onSubmit={(event) => void handleCreate(event, close)}>
          <p className="popover-title">Nova movimentação</p>
          <div className="autocomplete">
            <Field
              id="asset-name"
              label="Ativo"
              dataField="assetName"
              value={assetName}
              placeholder={assetPlaceholder}
              autoComplete="off"
              error={errors.assetName}
              required
              ariaAutocomplete={group ? 'list' : undefined}
              ariaControls={group ? 'asset-suggestions' : undefined}
              ariaExpanded={visibleSuggestions.length > 0}
              onKeyDown={handleAssetKeyDown}
              onBlur={() => setSuggestionsOpen(false)}
              onChange={(value) => {
                setAssetName(formatAssetName(value))
                setSelectedTicker('')
                setSuggestions([])
                setSuggestionIndex(0)
                setSuggestionsOpen(true)
              }}
            />
            {visibleSuggestions.length > 0 && (
              <ul className="autocomplete-list" id="asset-suggestions" role="listbox">
                {visibleSuggestions.map((item, index) => (
                  <li key={item.symbol}>
                    <button
                      type="button"
                      className="autocomplete-option"
                      role="option"
                      aria-selected={index === suggestionIndex}
                      data-active={index === suggestionIndex || undefined}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => chooseSuggestion(item)}
                    >
                      <span className="autocomplete-symbol">{formatAssetName(item.symbol)}</span>
                      <span className="autocomplete-name">{formatAssetName(item.name)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <SelectField
            id="asset-type"
            label="Classe do ativo"
            dataField="assetType"
            value={assetType}
            options={assetOptions}
            error={errors.assetType}
            onChange={(value) => {
              changeAssetType(value)
              setSelectedTicker('')
              setSuggestions([])
              setSuggestionIndex(0)
              setSuggestionsOpen(false)
            }}
          />
          <div className="field">
            <span className="field-label">Operação</span>
            <div
              className="operation-switch"
              role="group"
              aria-label="Operação"
              tabIndex={-1}
              data-field="transactionType"
              aria-describedby={errors.transactionType ? 'transaction-type-error' : undefined}
            >
              <button
                type="button"
                className="operation-option"
                data-active={!isSell || undefined}
                aria-pressed={!isSell}
                onClick={() => setTransactionType('BUY')}
              >
                <Icon name="buy" />
                Compra
              </button>
              <button
                type="button"
                className="operation-option"
                data-active={isSell || undefined}
                aria-pressed={isSell}
                onClick={() => setTransactionType('SELL')}
              >
                <Icon name="sell" />
                Venda
              </button>
            </div>
            {errors.transactionType && (
              <span className="notice field-notice" id="transaction-type-error" role="alert">
                {errors.transactionType}
              </span>
            )}
          </div>
          {isSell && (
            <p className={`field-hint${available ? '' : ' field-hint--warning'}`}>
              {available
                ? `Disponível: ${formatQuantity(available.quantity)} unidades.`
                : 'Sem posição aberta para este ativo.'}
            </p>
          )}
          <div className="form-pair">
            {isCrypto ? (
              <Field
                id="quantity"
                label="Quantidade"
                inputMode="numeric"
                autoComplete="off"
                dataField="quantity"
                value={quantity}
                placeholder="0,00000000"
                error={errors.quantity}
                required
                onChange={(value) => setQuantity(maskDecimalInput(value, CRYPTO_QUANTITY_DECIMALS))}
              />
            ) : (
              <Field
                id="quantity"
                label="Quantidade"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                dataField="quantity"
                value={quantity}
                placeholder="0"
                error={errors.quantity}
                required
                onChange={setQuantity}
              />
            )}
            <Field
              id="price"
              label={isUsd ? 'Preço unitário (USD)' : 'Preço unitário (R$)'}
              inputMode="numeric"
              autoComplete="off"
              dataField="price"
              value={price}
              placeholder="0,00"
              error={errors.price}
              required
              onChange={(value) => setPrice(maskDecimalInput(value, PRICE_DECIMALS))}
            />
          </div>
          {isUsd && (
            <p className="field-hint">
              Preço em dólar. Conversão para real usa a cotação do dia da compra.
            </p>
          )}
          <Field
            id="transaction-date"
            label="Data"
            type="date"
            max={today}
            dataField="transactionDate"
            value={transactionDate}
            error={errors.transactionDate}
            required
            onChange={setTransactionDate}
          />
          {errors.form && <p className="notice field-notice">{errors.form}</p>}
          <Button type="submit" block small disabled={busy}>
            {busy ? 'Registrando…' : 'Registrar movimentação'}
          </Button>
        </form>
      )}
    </Popover>
  )
}
