import { useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Field, Icon, Panel, Popover, SelectField } from '../components/ui'
import { api } from '../lib/api'
import { formatMoney, formatQuantity, formatUsdMoney } from '../lib/format'
import { DIVIDEND_KIND_LABELS, dividendBreakdown } from '../lib/market'
import {
  downloadPortfolio,
  downloadTemplate,
  EMPTY_EXPORT_FILTERS,
  filterExportRows,
  filterReceivableRows,
  parseImportFile,
  toCreateTransactionInput,
} from '../lib/spreadsheet'
import type {
  ExportFilters,
  ExportRow,
  ImportFormat,
  ParsedImportRow,
  ReceivableExportRow,
} from '../lib/spreadsheet'
import { ASSET_TYPE_ORDER, assetTypeLabel, isUsdAsset } from '../types'
import type { ExchangeRates, MarketDividend, Transaction } from '../types'

interface DataTransferProps {
  walletId: string
  transactions: Transaction[]
  dividends: MarketDividend[]
  rates: ExchangeRates
  spotRate: number | undefined
  now: Date
  onImported: () => void
  onError: (cause: unknown) => void
}

export function DataTransfer({
  walletId,
  transactions,
  dividends,
  rates,
  spotRate,
  now,
  onImported,
  onError,
}: DataTransferProps) {
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ParsedImportRow[]>([])
  const [missingHeaders, setMissingHeaders] = useState<string[]>([])
  const [assetTypeMissing, setAssetTypeMissing] = useState(false)
  const [importAssetType, setImportAssetType] = useState('')
  const [emptyFile, setEmptyFile] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [exportFilters, setExportFilters] = useState<ExportFilters>(EMPTY_EXPORT_FILTERS)

  const validRows = useMemo(() => rows.filter((row) => row.valid), [rows])
  const invalidCount = rows.length - validRows.length

  const allExportRows = useMemo<ExportRow[]>(
    () =>
      transactions.map((transaction) => ({
        data: transaction.transaction_date.slice(0, 10),
        nome: transaction.asset_name,
        quantidade: transaction.quantity,
        valor: transaction.price,
        moeda: isUsdAsset(transaction.asset_type) ? 'USD' : 'BRL',
        tipo: transaction.transaction_type === 'SELL' ? 'venda' : 'compra',
        classe: assetTypeLabel(transaction.asset_type),
      })),
    [transactions],
  )
  const exportRows = useMemo(
    () => filterExportRows(allExportRows, exportFilters),
    [allExportRows, exportFilters],
  )
  // Todos os proventos recebidos, com a quantidade na data-com, em reais.
  const allReceivableRows = useMemo<ReceivableExportRow[]>(
    () =>
      dividendBreakdown(dividends, transactions, rates, spotRate, { start: '', end: '' }, now)
        .payments.map((payment): ReceivableExportRow => ({
          data_pagamento: payment.paymentDate,
          data_com: payment.recordDate,
          ativo: payment.symbol,
          classe: payment.assetType === 'UNKNOWN' ? 'Outros' : assetTypeLabel(payment.assetType),
          tipo: DIVIDEND_KIND_LABELS[payment.kind],
          quantidade: payment.quantity,
          valor_por_cota: Math.round(payment.perShare * 1e8) / 1e8,
          moeda_origem: payment.kind === 'EXTERIOR' ? 'USD' : 'BRL',
          bruto: payment.gross,
          ir_retido: payment.withheld,
          liquido: payment.net,
        }))
        .sort((a, b) => a.data_pagamento.localeCompare(b.data_pagamento)),
    [dividends, transactions, rates, spotRate, now],
  )
  const receivableRows = useMemo(
    () => filterReceivableRows(allReceivableRows, exportFilters),
    [allReceivableRows, exportFilters],
  )
  const invalidPeriod =
    exportFilters.dateFrom.length > 0 &&
    exportFilters.dateTo.length > 0 &&
    exportFilters.dateFrom > exportFilters.dateTo
  const today = new Date().toLocaleDateString('sv-SE')
  const exportAssetOptions = [
    { value: '', label: 'Todas as classes' },
    ...ASSET_TYPE_ORDER.map((type) => ({ value: type, label: assetTypeLabel(type) })),
  ]

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setBusy(true)
    try {
      const maxDate = new Date().toLocaleDateString('sv-SE')
      const result = await parseImportFile(file, maxDate)
      setFileName(file.name)
      setRows(result.rows)
      setMissingHeaders(result.missingHeaders)
      setAssetTypeMissing(result.assetTypeMissing)
      setImportAssetType(result.assetTypeMissing ? '' : 'BRAZILIAN_STOCK')
      setEmptyFile(result.empty)
      setTruncated(result.truncated)
    } catch (cause) {
      onError(cause)
    } finally {
      setBusy(false)
    }
  }

  function handleImportAssetType(value: string) {
    setImportAssetType(value)
    if (!value) return
    setRows((current) =>
      current.map((row) => ({
        ...row,
        assetType: value,
        currency: row.currencyDeclared ? row.currency : isUsdAsset(value) ? 'USD' : 'BRL',
      })),
    )
  }

  async function handleImport() {
    if (!walletId || validRows.length === 0 || busy) return
    if (assetTypeMissing && !importAssetType) return

    setBusy(true)
    try {
      for (const row of validRows) {
        try {
          await api.createTransaction(toCreateTransactionInput(row, walletId))
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : 'falha ao registrar'
          throw new Error(`Linha ${row.line}: ${message}`, { cause })
        }
      }
      setFileName('')
      setRows([])
      setMissingHeaders([])
      setAssetTypeMissing(false)
      setImportAssetType('')
      setEmptyFile(false)
      setTruncated(false)
      onImported()
    } catch (cause) {
      onError(cause)
    } finally {
      setBusy(false)
    }
  }

  function handleTemplate(format: ImportFormat) {
    void downloadTemplate(format).catch(onError)
  }

  function updateExportFilter(key: keyof ExportFilters, value: string) {
    setExportFilters((current) => ({ ...current, [key]: value }))
  }

  function handleExport(format: ImportFormat) {
    if (exportRows.length === 0 || invalidPeriod) return
    const date = new Date().toLocaleDateString('sv-SE')
    void downloadPortfolio(exportRows, receivableRows, format, `portfy-${date}`).catch(onError)
  }

  const activeFilters = countActiveFilters(exportFilters)
  const exportDisabled = exportRows.length === 0 || invalidPeriod
  const importDisabled =
    busy || !walletId || validRows.length === 0 || (assetTypeMissing && !importAssetType)

  return (
    <div className="transfer-grid">
      <Panel
        title="Importar"
        note="Envie uma planilha e confira cada linha antes de registrar."
        className="transfer-panel"
      >
        {/* Com um arquivo válido carregado, o guia de colunas some para dar espaço à prévia. */}
        {(!fileName || missingHeaders.length > 0) && (
          <>
          <dl className="transfer-schema">
            <div className="transfer-schema-row">
              <dt>Obrigatórias</dt>
              <dd>
                <code>data</code>
                <code>nome</code>
                <code>quantidade</code>
                <code>valor</code>
              </dd>
            </div>
            <div className="transfer-schema-row">
              <dt>Opcionais</dt>
              <dd>
                <code>tipo</code>
                <code>classe</code>
                <code>moeda</code>
              </dd>
            </div>
            <div className="transfer-schema-row">
              <dt>Modelos</dt>
              <dd>
                <button
                  type="button"
                  className="transfer-link"
                  data-field="template-csv"
                  onClick={() => handleTemplate('csv')}
                >
                  <Icon name="download" size={14} />
                  CSV
                </button>
                <button
                  type="button"
                  className="transfer-link"
                  data-field="template-xlsx"
                  onClick={() => handleTemplate('xlsx')}
                >
                  <Icon name="download" size={14} />
                  XLSX
                </button>
              </dd>
            </div>
          </dl>

          <details className="transfer-detail">
            <summary>Como importar ativos dos EUA</summary>
            <p>
              Use <code>classe=Stocks</code> com <code>valor</code> em dólar ou a coluna{' '}
              <code>preco_dolar</code>.
            </p>
          </details>
          </>
        )}

        <label
          className={['transfer-drop', rows.length > 0 ? 'transfer-drop--compact' : '']
            .filter(Boolean)
            .join(' ')}
          data-busy={busy || undefined}
        >
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            data-field="import-file"
            disabled={busy}
            onChange={(event) => void handleFile(event)}
          />
          <span className="transfer-drop-icon">
            <Icon name="upload" size={20} />
          </span>
          <span className="transfer-drop-copy">
            <strong>{fileName || 'Escolha ou arraste uma planilha'}</strong>
            <span>
              {fileName ? 'Clique ou arraste para trocar' : 'CSV, XLSX ou XLS · prévia de até 500 linhas'}
            </span>
          </span>
          <span className="button button--quiet button--small transfer-drop-action" aria-hidden="true">
            {fileName ? 'Trocar' : 'Escolher arquivo'}
          </span>
        </label>

        {(missingHeaders.length > 0 || emptyFile || truncated || invalidCount > 0) && (
          <div className="transfer-feedback">
            {missingHeaders.length > 0 && (
              <p className="notice" role="alert" data-field="import-missing">
                Colunas faltando: {missingHeaders.join(', ')}.
              </p>
            )}
            {emptyFile && <p className="notice" role="alert">Arquivo sem linhas.</p>}
            {truncated && <p className="field-hint">Prévia limitada a 500 linhas.</p>}
            {invalidCount > 0 && (
              <p className="notice" role="alert">
                {invalidCount === 1
                  ? '1 linha inválida não será importada.'
                  : `${invalidCount} linhas inválidas não serão importadas.`}
              </p>
            )}
          </div>
        )}

        {assetTypeMissing && rows.length > 0 && (
          <div className="transfer-class-choice">
            <SelectField
              id="import-asset-type"
              label="Classe das linhas"
              value={importAssetType}
              options={[
                { value: '', label: 'Selecione' },
                ...ASSET_TYPE_ORDER.map((type) => ({ value: type, label: assetTypeLabel(type) })),
              ]}
              dataField="import-class"
              onChange={handleImportAssetType}
            />
            <p className="field-hint" data-field="import-class-required">
              A planilha não tem a coluna classe. A classe escolhida vale para todas as linhas.
            </p>
          </div>
        )}

        {rows.length > 0 && (
          <>
            <div className="transfer-section-head">
              <p className="transfer-section-title">Prévia da importação</p>
              <span className="transfer-count num">
                {Math.min(rows.length, 20)} de {rows.length} exibidas
              </span>
            </div>
            <div className="table-scroll transfer-preview" data-field="import-preview">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Linha</th>
                    <th>Data</th>
                    <th>Ativo</th>
                    <th className="cell-num">Qtd.</th>
                    <th className="cell-num">Valor</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 20).map((row) => (
                    <tr key={row.line}>
                      <td className="num">{row.line}</td>
                      <td className="num">{formatShortDate(row.date)}</td>
                      <td>
                        <span className="transfer-asset">
                          <span className="cell-name">{row.assetName || '—'}</span>
                          <span className="transfer-asset-class">{assetTypeLabel(row.assetType)}</span>
                        </span>
                      </td>
                      <td className="cell-num">{row.quantity === null ? '—' : formatQuantity(row.quantity)}</td>
                      <td className="cell-num">
                        {row.price === null
                          ? '—'
                          : row.currency === 'USD'
                            ? formatUsdMoney(row.price)
                            : formatMoney(row.price)}
                      </td>
                      <td>
                        {row.valid ? (
                          <span className="transfer-status transfer-status--ok">
                            <Icon name="check" size={14} />
                            Pronto
                          </span>
                        ) : (
                          <span className="transfer-status transfer-status--error">{row.errors.join(' ')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="transfer-footer">
              <span className="transfer-count num">
                {validRows.length} {validRows.length === 1 ? 'pronta' : 'prontas'}
                {invalidCount > 0 && ` · ${invalidCount} ${invalidCount === 1 ? 'inválida' : 'inválidas'}`}
              </span>
              <Button data-field="import-submit" disabled={importDisabled} onClick={() => void handleImport()}>
                {busy
                  ? 'Importando…'
                  : `Importar ${validRows.length} ${validRows.length === 1 ? 'linha' : 'linhas'}`}
              </Button>
            </div>
          </>
        )}
      </Panel>

      <Panel
        title="Exportar"
        note="Baixe as movimentações da carteira com as mesmas colunas do modelo de importação."
        className="transfer-panel"
      >
        <div className="transfer-toolbar">
          <Popover
            className="button button--quiet button--small"
            panelClassName="popover-panel--filters"
            panelLabel="Filtros de exportação"
            dataField="export-filters"
            align="start"
            disabled={allExportRows.length === 0}
            label={
              <>
                <Icon name="filters" />
                <span>Filtros</span>
                {activeFilters > 0 && <span className="transfer-badge num">{activeFilters}</span>}
              </>
            }
          >
            {(close) => (
              <div className="export-filter-form">
                <p className="popover-title">Filtrar movimentações</p>
                <Field
                  id="export-name"
                  label="Nome do ativo"
                  dataField="export-name"
                  value={exportFilters.name}
                  placeholder="Ex.: PETR4"
                  onChange={(value) => updateExportFilter('name', value)}
                />
                <div className="form-pair">
                  <SelectField
                    id="export-asset-type"
                    label="Classe do ativo"
                    dataField="export-asset-type"
                    value={exportFilters.assetType}
                    options={exportAssetOptions}
                    onChange={(value) => updateExportFilter('assetType', value)}
                  />
                  <SelectField
                    id="export-currency"
                    label="Moeda"
                    dataField="export-currency"
                    value={exportFilters.currency}
                    options={[
                      { value: 'ALL', label: 'Todas' },
                      { value: 'BRL', label: 'Real (BRL)' },
                      { value: 'USD', label: 'Dólar (USD)' },
                    ]}
                    onChange={(value) => updateExportFilter('currency', value)}
                  />
                </div>
                <div className="form-pair">
                  <Field
                    id="export-date-from"
                    label="De"
                    type="date"
                    max={today}
                    dataField="export-date-from"
                    value={exportFilters.dateFrom}
                    onChange={(value) => updateExportFilter('dateFrom', value)}
                  />
                  <Field
                    id="export-date-to"
                    label="Até"
                    type="date"
                    max={today}
                    dataField="export-date-to"
                    value={exportFilters.dateTo}
                    onChange={(value) => updateExportFilter('dateTo', value)}
                  />
                </div>
                <div className="field">
                  <span className="field-label">Tipo de transação</span>
                  <div
                    className="operation-switch operation-switch--triple"
                    role="group"
                    aria-label="Tipo de transação"
                    tabIndex={-1}
                    data-field="export-transaction-type"
                  >
                    {(
                      [
                        ['ALL', 'Todos'],
                        ['BUY', 'Compra'],
                        ['SELL', 'Venda'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className="operation-option"
                        data-active={exportFilters.transactionType === value || undefined}
                        aria-pressed={exportFilters.transactionType === value}
                        onClick={() => updateExportFilter('transactionType', value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {invalidPeriod && (
                  <p className="field-hint field-hint--warning" role="alert">
                    A data inicial deve ser menor ou igual à data final.
                  </p>
                )}
                <div className="transfer-popover-footer">
                  <span className="field-hint num" data-field="export-filter-count">
                    {exportRows.length} {exportRows.length === 1 ? 'movimentação' : 'movimentações'}
                  </span>
                  <div className="transfer-popover-actions">
                    <Button
                      variant="quiet"
                      small
                      data-field="export-filters-clear"
                      disabled={activeFilters === 0}
                      onClick={() => setExportFilters(EMPTY_EXPORT_FILTERS)}
                    >
                      Limpar
                    </Button>
                    <Button small onClick={close}>
                      Concluir
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Popover>

          <div className="transfer-downloads">
            <Button
              variant="quiet"
              small
              data-field="export-csv"
              disabled={exportDisabled}
              onClick={() => handleExport('csv')}
            >
              <Icon name="download" />
              CSV
            </Button>
            <Button
              small
              data-field="export-xlsx"
              disabled={exportDisabled}
              onClick={() => handleExport('xlsx')}
            >
              <Icon name="download" />
              Excel
            </Button>
          </div>
        </div>

        <p className="field-hint transfer-receivables-hint" data-field="export-receivables">
          {receivableRows.length > 0 ? (
            <>
              Inclui <span className="num">{receivableRows.length}</span>{' '}
              {receivableRows.length === 1 ? 'recebível' : 'recebíveis'}, em abas próprias no Excel
              ou num segundo arquivo CSV.
            </>
          ) : (
            'Nenhum recebível nesse período para incluir no arquivo.'
          )}
        </p>

        <div className="transfer-section-head">
          <p className="transfer-section-title">Prévia da exportação</p>
          <span className="transfer-count num" data-field="export-count">
            {activeFilters > 0
              ? `${exportRows.length} de ${allExportRows.length} ${allExportRows.length === 1 ? 'movimentação' : 'movimentações'}`
              : `${allExportRows.length} ${allExportRows.length === 1 ? 'movimentação' : 'movimentações'}`}
          </span>
        </div>
        {exportRows.length === 0 ? (
          <p className="transfer-empty">
            {transactions.length === 0
              ? 'Nenhuma movimentação para exportar nesta carteira.'
              : 'Nenhuma movimentação com esses filtros.'}
          </p>
        ) : (
          <>
            <div className="table-scroll transfer-preview" data-field="export-preview">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Ativo</th>
                    <th>Tipo</th>
                    <th className="cell-num">Qtd.</th>
                    <th className="cell-num">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {exportRows.slice(0, 20).map((row, index) => (
                    <tr key={`${row.data}-${row.nome}-${index}`}>
                      <td className="num">{formatShortDate(row.data)}</td>
                      <td>
                        <span className="transfer-asset">
                          <span className="cell-name">{row.nome}</span>
                          <span className="transfer-asset-class">{row.classe}</span>
                        </span>
                      </td>
                      <td>
                        <span className={`transfer-kind transfer-kind--${row.tipo === 'venda' ? 'sell' : 'buy'}`}>
                          {row.tipo === 'venda' ? 'Venda' : 'Compra'}
                        </span>
                      </td>
                      <td className="cell-num">{formatQuantity(row.quantidade)}</td>
                      <td className="cell-num">
                        {row.moeda === 'USD' ? formatUsdMoney(row.valor) : formatMoney(row.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {exportRows.length > 20 && (
              <p className="transfer-more">
                Mostrando as primeiras 20. O arquivo inclui todas as {exportRows.length}.
              </p>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}

function countActiveFilters(filters: ExportFilters): number {
  return (Object.keys(EMPTY_EXPORT_FILTERS) as (keyof ExportFilters)[]).filter(
    (key) => filters[key].trim() !== EMPTY_EXPORT_FILTERS[key],
  ).length
}

/** "2026-03-09" → "09/03/2026", sem passar por fuso horário. */
function formatShortDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || '—'
}
