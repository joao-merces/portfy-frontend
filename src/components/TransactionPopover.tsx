import { useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { api, listB3Tickers } from '../lib/api'
import { searchCatalogAssets } from '../lib/assetCatalog'
import type { CatalogGroup } from '../lib/assetCatalog'
import { describeError } from '../lib/errors'
import { showFormError, type FormNotify } from '../lib/formFeedback'
import {
  formatAssetName,
  formatQuantity,
  maskDecimalInput,
  parseDecimalInput,
  toMaskedDecimal,
} from '../lib/format'
import { ASSET_TYPE_LABELS, ASSET_TYPE_ORDER, INDEXERS, isFixedIncome, isUsdAsset } from '../types'
import type { Indexer, Position, TickerSuggestion } from '../types'
import { Button, Field, Icon, Popover, SelectField } from './ui'

interface TransactionPopoverProps {
  walletId: string
  positions: Position[]
  onCreated: () => void
  onError: (cause: unknown) => void
  notify: FormNotify
}

interface TransactionDraft {
  walletId: string
  assetName: string
  assetType: string
  transactionType: string
  quantity: string
  price: string
  investedAmount: string
  transactionDate: string
  indexer: Indexer
  indexerRate: string
  maturityDate: string
  noMaturity: boolean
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

function maskSignedDecimalInput(value: string, decimals: number): string {
  const negative = value.trim().startsWith('-')
  const masked = maskDecimalInput(value, decimals)
  return negative && masked ? `-${masked}` : masked
}

function validateFixedIncome(draft: TransactionDraft): Error | null {
  if (!isFixedIncome(draft.assetType)) return null
  if (!INDEXERS.includes(draft.indexer)) return new Error('Invalid indexer')

  const rate = parseDecimal(draft.indexerRate)
  if (!Number.isFinite(rate)) return new Error('Indexer rate is required')
  if (draft.indexer === 'CDI' && (rate <= 0 || rate > 1000)) {
    return new Error('CDI percentage must be between 0 and 1000')
  }
  if (draft.indexer === 'IPCA' && (rate <= -100 || rate > 1000)) {
    return new Error('IPCA spread must be between -100 and 1000')
  }

  if (draft.noMaturity) {
    return draft.maturityDate ? new Error('Maturity date cannot be used with no maturity') : null
  }
  if (!draft.maturityDate) return new Error('Maturity date is required')
  if (draft.maturityDate <= draft.transactionDate) {
    return new Error('Maturity date must be after transaction date')
  }

  return null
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

  const parsedQuantity = isFixedIncome(draft.assetType) ? 1 : parseDecimal(draft.quantity)
  if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
    return new Error('Quantity must be greater than zero')
  }

  const parsedPrice = isFixedIncome(draft.assetType)
    ? parseDecimal(draft.investedAmount)
    : parseDecimal(draft.price)
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return new Error(
      isFixedIncome(draft.assetType)
        ? 'Invested amount must be greater than zero'
        : 'Price must be greater than zero',
    )
  }

  const parsedDate = new Date(`${draft.transactionDate}T00:00:00`)
  if (Number.isNaN(parsedDate.getTime())) {
    return new Error('Invalid transaction date')
  }
  if (draft.transactionDate > maxDate) {
    return new Error('Transaction date cannot be in the future')
  }

  const fixedIncomeError = validateFixedIncome(draft)
  if (fixedIncomeError) return fixedIncomeError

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
  notify,
}: TransactionPopoverProps) {
  const [assetName, setAssetName] = useState('')
  const [assetType, setAssetType] = useState('BRAZILIAN_STOCK')
  const [transactionType, setTransactionType] = useState('BUY')
  const [quantity, setQuantity] = useState('')
  const [price, setPrice] = useState('')
  const [investedAmount, setInvestedAmount] = useState('')
  const [today] = useState(todayValue)
  const [transactionDate, setTransactionDate] = useState(today)
  const [indexer, setIndexer] = useState<Indexer>('CDI')
  const [indexerRate, setIndexerRate] = useState('100,00')
  const [maturityDate, setMaturityDate] = useState('')
  const [noMaturity, setNoMaturity] = useState(false)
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
  const isFixed = isFixedIncome(assetType)
  const group = tickerGroup(assetType)
  const tickerQuery = assetName.trim()
  const shouldLookupTickers = group !== null && tickerQuery.length >= 2 && tickerQuery !== selectedTicker
  const visibleSuggestions = shouldLookupTickers && suggestionsOpen ? suggestions : []
  const assetPlaceholder = isFixed
    ? 'Ex.: CDB Banco 2028'
    : group === 'US'
      ? 'Ex.: AAPL ou Apple'
      : group === 'CRYPTO'
        ? 'Ex.: BTC ou Bitcoin'
        : 'Ex.: PETR4 ou Petrobras'
  const available = positions.find(
    (item) => formatAssetName(item.asset_name) === assetName.trim(),
  )
  const operationField = (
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
    </div>
  )
  const sellHint = isSell ? (
    <p className={`field-hint${available ? '' : ' field-hint--warning'}`}>
      {available
        ? `Disponível: ${formatQuantity(available.quantity)} unidades.`
        : 'Sem posição aberta para este ativo.'}
    </p>
  ) : null
  const transactionDateField = (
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
  )
  const assetNameField = (
    <div className="autocomplete">
      <Field
        id="asset-name"
        label={isFixed ? 'Nome do título' : 'Ativo'}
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
  )
  const assetTypeField = (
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
    if (isFixedIncome(nextType) && !isFixed) {
      setInvestedAmount(price ? maskDecimalInput(price, 2) : '')
      setIndexer('CDI')
      setIndexerRate('100,00')
      setMaturityDate('')
      setNoMaturity(false)
    }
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
    setErrors({})

    const feedback = {
      notify,
      setErrors: (next: Record<string, string>) =>
        setErrors((current) => ({ ...current, ...next })),
    }

    const validationError = validateTransaction(
      {
        walletId,
        assetName,
        assetType,
        transactionType,
        quantity,
        price,
        investedAmount,
        transactionDate,
        indexer,
        indexerRate,
        maturityDate,
        noMaturity,
      },
      positions,
      today,
    )

    if (validationError) {
      showFormError(validationError, feedback)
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
        quantity: isFixed ? 1 : parseDecimal(quantity),
        price: isFixed ? parseDecimal(investedAmount) : parseDecimal(price),
        transaction_date: new Date(`${transactionDate}T00:00:00`).toISOString(),
        ...(isFixed
          ? {
              indexer,
              indexer_rate: parseDecimal(indexerRate),
              ...(noMaturity
                ? { no_maturity: true }
                : {
                    no_maturity: false,
                    maturity_date: new Date(`${maturityDate}T00:00:00`).toISOString(),
                  }),
            }
          : {}),
      })

      setAssetName('')
      setSelectedTicker('')
      setSuggestions([])
      setSuggestionIndex(0)
      setSuggestionsOpen(false)
      setQuantity('')
      setPrice('')
      setInvestedAmount('')
      setTransactionDate(today)
      setIndexer('CDI')
      setIndexerRate('100,00')
      setMaturityDate('')
      setNoMaturity(false)
      onCreated()
      close()
    } catch (cause) {
      if (describeError(cause).status === 401) {
        onError(cause)
        return
      }
      showFormError(cause, feedback)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      className="button"
      panelClassName={isFixed ? 'popover-panel--fixed' : ''}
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
        <form
          className={`transaction-form${isFixed ? ' transaction-form--fixed' : ''}`}
          noValidate
          onSubmit={(event) => void handleCreate(event, close)}
        >
          <p className="popover-title">Nova movimentação</p>
          {isFixed ? (
            <div className="form-pair form-pair--fixed">
              {assetNameField}
              {assetTypeField}
            </div>
          ) : (
            <>
              {assetNameField}
              {assetTypeField}
            </>
          )}
          {isFixed && (
            <div className="fixed-grid">
              <SelectField
                id="indexer"
                label="Indexador"
                dataField="indexer"
                value={indexer}
                options={INDEXERS.map((value) => ({ value, label: value }))}
                error={errors.indexer}
                onChange={(value) => {
                  setIndexer(value as Indexer)
                  setIndexerRate(value === 'CDI' ? '100,00' : '6,00')
                }}
              />
              <Field
                id="indexer-rate"
                label={indexer === 'CDI' ? 'Percentual do CDI (%)' : 'Spread IPCA (p.p.)'}
                inputMode="numeric"
                autoComplete="off"
                dataField="indexerRate"
                value={indexerRate}
                placeholder={indexer === 'CDI' ? '100,00' : '6,00'}
                error={errors.indexerRate}
                required
                onChange={(value) => setIndexerRate(maskSignedDecimalInput(value, 2))}
              />
              <div className="field">
                <span className="field-label">Vencimento</span>
                <div
                  className="operation-switch"
                  role="group"
                  aria-label="Vencimento"
                  tabIndex={-1}
                  data-field="maturityMode"
                  aria-describedby={errors.maturityDate ? 'maturity-date-error' : undefined}
                >
                  <button
                    type="button"
                    className="operation-option"
                    data-active={!noMaturity || undefined}
                    aria-pressed={!noMaturity}
                    onClick={() => setNoMaturity(false)}
                  >
                    Com vencimento
                  </button>
                  <button
                    type="button"
                    className="operation-option"
                    data-active={noMaturity || undefined}
                    aria-pressed={noMaturity}
                    onClick={() => {
                      setNoMaturity(true)
                      setMaturityDate('')
                      setErrors((current) => ({ ...current, maturityDate: '' }))
                    }}
                  >
                    Não vence
                  </button>
                </div>
              </div>
              {noMaturity ? (
                <span aria-hidden="true" />
              ) : (
                <Field
                  id="maturity-date"
                  label="Data de vencimento"
                  type="date"
                  min={transactionDate}
                  dataField="maturityDate"
                  value={maturityDate}
                  error={errors.maturityDate}
                  required
                  onChange={setMaturityDate}
                />
              )}
              <p className="field-hint">
                {indexer === 'CDI'
                  ? 'Ex.: 110% do CDI. Rentabilidade usa a taxa diária do Banco Central.'
                  : 'Ex.: IPCA + 6 p.p. Rentabilidade usa o IPCA mensal do Banco Central.'}
              </p>
            </div>
          )}
          {isFixed ? (
            <>
              {sellHint}
              <div className="form-pair form-pair--fixed">
                {operationField}
                {transactionDateField}
              </div>
              <Field
                id="invested-amount"
                label={isSell ? 'Valor resgatado (R$)' : 'Valor investido (R$)'}
                inputMode="numeric"
                autoComplete="off"
                dataField="investedAmount"
                value={investedAmount}
                placeholder="0,00"
                error={errors.investedAmount}
                required
                onChange={(value) => setInvestedAmount(maskDecimalInput(value, PRICE_DECIMALS))}
              />
            </>
          ) : (
            <>
              {operationField}
              {sellHint}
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
              {transactionDateField}
            </>
          )}
          <Button type="submit" block small disabled={busy}>
            {busy ? 'Registrando…' : 'Registrar movimentação'}
          </Button>
        </form>
      )}
    </Popover>
  )
}
