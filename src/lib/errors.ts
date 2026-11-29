import { ApiError } from './api'

export interface FieldError {
  message: string
  field?: string
  status?: number
  toastOnly?: boolean
}

const ERROR_MESSAGES: Readonly<Record<string, Omit<FieldError, 'status'>>> = {
  'Invalid asset type': { field: 'assetType', message: 'Tipo de ativo inválido.' },
  'Invalid transaction type': { field: 'transactionType', message: 'Tipo de movimentação inválido.' },
  'Transaction date cannot be in the future': {
    field: 'transactionDate',
    message: 'A data da movimentação não pode ser futura.',
  },
  'Invalid transaction date': { field: 'transactionDate', message: 'Data de movimentação inválida.' },
  'Price must be greater than zero': { field: 'price', message: 'O preço deve ser maior que zero.' },
  'Quantity must be greater than zero': { field: 'quantity', message: 'A quantidade deve ser maior que zero.' },
  'Invested amount must be greater than zero': {
    field: 'investedAmount',
    message: 'O valor investido deve ser maior que zero.',
  },
  'Indexer is required': { field: 'indexer', message: 'Informe o indexador.' },
  'Invalid indexer': { field: 'indexer', message: 'Indexador inválido.' },
  'Indexer rate is required': { field: 'indexerRate', message: 'Informe a taxa do indexador.' },
  'Invalid indexer rate': { field: 'indexerRate', message: 'Taxa do indexador inválida.' },
  'CDI percentage must be between 0 and 1000': {
    field: 'indexerRate',
    message: 'O percentual do CDI deve estar entre 0 e 1000.',
  },
  'IPCA spread must be between -100 and 1000': {
    field: 'indexerRate',
    message: 'O spread do IPCA deve estar entre -100 e 1000.',
  },
  'Maturity date cannot be used with no maturity': {
    field: 'maturityDate',
    message: 'Remova a data de vencimento para um título sem vencimento.',
  },
  'Maturity date is required': {
    field: 'maturityDate',
    message: 'Informe a data de vencimento.',
  },
  'Maturity date must be after transaction date': {
    field: 'maturityDate',
    message: 'O vencimento deve ser posterior à data da movimentação.',
  },
  'Insufficient quantity': {
    field: 'quantity',
    message: 'Quantidade insuficiente para venda.',
    toastOnly: true,
  },
  'Asset name is required': { field: 'assetName', message: 'Informe o nome do ativo.' },
  'Wallet not found': { field: 'walletId', message: 'Carteira não encontrada.' },
  'Wallet name is required': { field: 'walletName', message: 'Informe o nome da carteira.' },
  'Wallet name already exists': { field: 'walletName', message: 'Já existe uma carteira com esse nome.' },
  'Invalid email or password': { message: 'E-mail ou senha inválidos.' },
  Unauthorized: { message: 'Sessão expirada. Entre novamente.' },
  'Invalid current password': { field: 'currentPassword', message: 'Senha atual incorreta.' },
  'Email already in use': { field: 'email', message: 'Este e-mail já está em uso.' },
  'Invalid confirmation': { field: 'confirmation', message: 'Digite CONFIRMAR para excluir a conta.' },
}

const BINDING_FIELDS: Readonly<Record<string, string>> = {
  WalletID: 'walletId',
  AssetName: 'assetName',
  AssetType: 'assetType',
  TransactionType: 'transactionType',
  TransactionDate: 'transactionDate',
  Quantity: 'quantity',
  Price: 'price',
  Password: 'password',
  Name: 'walletName',
  Email: 'email',
  CurrentPassword: 'currentPassword',
  NewPassword: 'newPassword',
}

export function describeError(cause: unknown): FieldError {
  const status = cause instanceof ApiError ? cause.status : undefined
  const raw = cause instanceof Error ? cause.message : ''
  const mapped = ERROR_MESSAGES[raw]

  if (mapped) {
    return { ...mapped, status }
  }

  for (const [key, field] of Object.entries(BINDING_FIELDS)) {
    if (raw.includes(`'${key}'`)) {
      return { field, message: 'Verifique o campo destacado.', status }
    }
  }

  return { message: raw || 'Não foi possível concluir a solicitação.', status }
}
