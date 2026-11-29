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
  'Insufficient quantity': {
    field: 'quantity',
    message: 'Quantidade insuficiente para venda.',
    toastOnly: true,
  },
  'Asset name is required': { field: 'assetName', message: 'Informe o nome do ativo.' },
  'Wallet not found': { field: 'walletId', message: 'Carteira não encontrada.' },
  'Wallet name is required': { field: 'walletName', message: 'Informe o nome da carteira.' },
  'Wallet name already exists': { field: 'walletName', message: 'Já existe uma carteira com esse nome.' },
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
