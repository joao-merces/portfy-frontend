import { useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Icon, Panel, SelectField } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatMoney, formatQuantity, formatUsdMoney } from '../lib/format'
import {
  downloadTemplate,
  downloadTransactions,
  parseImportFile,
  toCreateTransactionInput,
} from '../lib/spreadsheet'
import type { ExportRow, ImportFormat, ParsedImportRow } from '../lib/spreadsheet'
import { ASSET_TYPE_ORDER, assetTypeLabel, isUsdAsset } from '../types'
import type { Transaction } from '../types'

interface DataTransferProps {
  walletId: string
  transactions: Transaction[]
  onImported: () => void
  onError: (cause: unknown) => void
}

export function DataTransfer({ walletId, transactions, onImported, onError }: DataTransferProps) {
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ParsedImportRow[]>([])
  const [missingHeaders, setMissingHeaders] = useState<string[]>([])
  const [assetTypeMissing, setAssetTypeMissing] = useState(false)
  const [importAssetType, setImportAssetType] = useState('')
  const [emptyFile, setEmptyFile] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const [exportFormat, setExportFormat] = useState<ImportFormat>('csv')
  const [busy, setBusy] = useState(false)

  const validRows = useMemo(() => rows.filter((row) => row.valid), [rows])
  const invalidCount = rows.length - validRows.length

  const exportRows = useMemo<ExportRow[]>(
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

  function handleExport(format: ImportFormat) {
    if (exportRows.length === 0) return
    const date = new Date().toLocaleDateString('sv-SE')
    void downloadTransactions(exportRows, format, `portfy-movimentacoes-${date}`).catch(onError)
  }

  return (
    <div className="transfer-grid">
      <Panel title="Importar" note="CSV, XLSX ou XLS. A prévia aparece antes de registrar.">
        <div className="transfer-help">
          <p>
            Colunas obrigatórias: <code>data</code>, <code>nome</code>, <code>quantidade</code>,{' '}
            <code>valor</code>.
          </p>
          <p>
            Opcionais: <code>tipo</code> (compra ou venda), <code>classe</code> e <code>moeda</code>.
          </p>
          <p>
            Compra no exterior: use <code>classe=Stocks</code> com <code>valor</code> em dólar ou a
            coluna <code>preco_dolar</code>.
          </p>
          <p>Arquivo sem <code>classe</code>: escolha uma classe para todas as linhas antes de importar.</p>
        </div>

        <div className="transfer-actions">
          <label className="button button--primary transfer-file">
            <Icon name="transfer" />
            Escolher arquivo
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              data-field="import-file"
              disabled={busy}
              onChange={(event) => void handleFile(event)}
            />
          </label>
          <Button variant="quiet" data-field="template-csv" onClick={() => handleTemplate('csv')}>
            Modelo CSV
          </Button>
          <Button variant="quiet" data-field="template-xlsx" onClick={() => handleTemplate('xlsx')}>
            Modelo XLSX
          </Button>
        </div>

        {fileName && <p className="transfer-file-name">{fileName}</p>}
        {missingHeaders.length > 0 && (
          <p className="notice" role="alert" data-field="import-missing">
            Colunas faltando: {missingHeaders.join(', ')}.
          </p>
        )}
        {emptyFile && <p className="notice" role="alert">Arquivo sem linhas.</p>}
        {truncated && <p className="field-hint">Prévia limitada a 500 linhas.</p>}
        {invalidCount > 0 && (
          <p className="notice" role="alert">
            {invalidCount} {invalidCount === 1 ? 'linha inválida' : 'linhas inválidas'} não serão
            importadas.
          </p>
        )}

        {assetTypeMissing && rows.length > 0 && (
          <div className="transfer-class-choice">
            <p className="field-hint" data-field="import-class-required">
              Arquivo sem coluna classe. Escolha a classe aplicada a todas as linhas.
            </p>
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
          </div>
        )}

        {rows.length > 0 && (
          <div className="table-scroll transfer-preview" data-field="import-preview">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Linha</th>
                  <th>Data</th>
                  <th>Ativo</th>
                  <th>Classe</th>
                  <th className="cell-num">Qtd.</th>
                  <th className="cell-num">Valor</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 20).map((row) => (
                  <tr key={row.line}>
                    <td>{row.line}</td>
                    <td>{row.date}</td>
                    <td className="cell-name">{row.assetName}</td>
                    <td>{assetTypeLabel(row.assetType)}</td>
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
                        <span className="transfer-status transfer-status--ok">Pronto</span>
                      ) : (
                        <span className="transfer-status transfer-status--error">{row.errors.join(' ')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="transfer-actions">
          <Button
            data-field="import-submit"
            disabled={busy || !walletId || validRows.length === 0 || (assetTypeMissing && !importAssetType)}
            onClick={() => void handleImport()}
          >
            {busy ? 'Importando…' : `Importar ${validRows.length} ${validRows.length === 1 ? 'linha' : 'linhas'}`}
          </Button>
        </div>
      </Panel>

      <Panel title="Exportar" note="Movimentações da carteira selecionada. Mesmo formato das colunas de importação.">
        <SelectField
          id="export-format"
          label="Formato"
          value={exportFormat}
          options={[
            { value: 'csv', label: 'CSV' },
            { value: 'xlsx', label: 'Excel (XLSX)' },
          ]}
          onChange={(value) => setExportFormat(value as ImportFormat)}
        />

        <div className="transfer-actions">
          <Button
            variant="quiet"
            data-field="export-csv"
            disabled={exportRows.length === 0}
            onClick={() => handleExport('csv')}
          >
            Baixar CSV
          </Button>
          <Button
            variant="quiet"
            data-field="export-xlsx"
            disabled={exportRows.length === 0}
            onClick={() => handleExport('xlsx')}
          >
            Baixar XLSX
          </Button>
        </div>

        <p className="chart-caption">Prévia da exportação</p>
        {exportRows.length === 0 ? (
          <p className="loading">Sem movimentações nesta carteira.</p>
        ) : (
          <div className="table-scroll transfer-preview" data-field="export-preview">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Ativo</th>
                  <th className="cell-num">Qtd.</th>
                  <th className="cell-num">Valor</th>
                  <th>Moeda</th>
                  <th>Tipo</th>
                  <th>Classe</th>
                </tr>
              </thead>
              <tbody>
                {exportRows.slice(0, 20).map((row, index) => (
                  <tr key={`${row.data}-${row.nome}-${index}`}>
                    <td>{formatDate(row.data)}</td>
                    <td className="cell-name">{row.nome}</td>
                    <td className="cell-num">{formatQuantity(row.quantidade)}</td>
                    <td className="cell-num">
                      {row.moeda === 'USD' ? formatUsdMoney(row.valor) : formatMoney(row.valor)}
                    </td>
                    <td>{row.moeda}</td>
                    <td>{row.tipo}</td>
                    <td>{row.classe}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
