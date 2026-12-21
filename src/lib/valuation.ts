export type FairMethodKey = 'bazin' | 'graham' | 'gordon' | 'parisotto' | 'projetivo'

export interface FairMethod {
  key: FairMethodKey
  label: string
  formula: string
  whenToUse: string
}

export interface FairResult {
  key: FairMethodKey
  label: string
  fairPrice: number | null
  margin: number | null
  formula: string
  whenToUse: string
  unavailableReason?: string
}

export const FAIR_METHODS: readonly FairMethod[] = [
  {
    key: 'bazin',
    label: 'Bazin',
    formula: 'Preço-teto = DPS 12m ÷ (yield mínimo / 100). Default: 6%.',
    whenToUse: 'Pagadoras recorrentes (bancos, elétricas, saneamento). Fraco se dividendo oscila ou tem evento extraordinário.',
  },
  {
    key: 'parisotto',
    label: 'Parisotto (média 5 anos)',
    formula: 'Preço-teto = média(DPS últimos 5 anos) ÷ (yield mínimo / 100). Default: 6%.',
    whenToUse: 'Suaviza um ano fora da curva. Bom para quem quer consistência de dividendos. Fraco se histórico curto ou payout mudou.',
  },
  {
    key: 'projetivo',
    label: 'Projetivo (Bazin + crescimento)',
    formula: 'Preço-teto = DPS 12m × (1 + g) ÷ (yield mínimo / 100).',
    whenToUse: 'Quando há crescimento esperado de dividendos. Sensível à premissa g; use valor conservador.',
  },
  {
    key: 'gordon',
    label: 'Gordon (DDM)',
    formula: 'Preço justo = DPS 12m × (1 + g) ÷ (k − g), com k > g.',
    whenToUse: 'Dividendos crescentes e previsíveis. Muito sensível a k e g; não usar se k <= g.',
  },
  {
    key: 'graham',
    label: 'Graham',
    formula: 'Preço justo = √(22,5 × LPA × VPA), com LPA e VPA positivos.',
    whenToUse: 'Empresas maduras com lucro e patrimônio consistentes. Não usar com prejuízo, VPA negativo ou growth puro.',
  },
]

export interface FairInputs {
  price: number | null
  dps12m: number | null
  dps5y: number[]
  eps: number | null
  bvps: number | null
  minYieldPercent: number
  requiredReturnPercent: number
  growthPercent: number
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function margin(fair: number | null, price: number | null): number | null {
  if (fair === null || price === null || price <= 0) return null
  return round2((1 - price / fair) * 100)
}

function avg(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0)
  if (valid.length === 0) return null
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

export function fairResults(input: FairInputs): FairResult[] {
  const y = input.minYieldPercent / 100
  const k = input.requiredReturnPercent / 100
  const g = input.growthPercent / 100

  const bazin: FairResult = {
    key: 'bazin',
    label: 'Bazin',
    formula: FAIR_METHODS[0].formula,
    whenToUse: FAIR_METHODS[0].whenToUse,
    fairPrice: null,
    margin: null,
  }
  if (y > 0 && input.dps12m !== null && input.dps12m > 0) {
    bazin.fairPrice = round2(input.dps12m / y)
    bazin.margin = margin(bazin.fairPrice, input.price)
  } else {
    bazin.unavailableReason = 'Sem DPS 12m ou yield mínimo inválido.'
  }

  const parisotto: FairResult = {
    key: 'parisotto',
    label: 'Parisotto (média 5 anos)',
    formula: FAIR_METHODS[1].formula,
    whenToUse: FAIR_METHODS[1].whenToUse,
    fairPrice: null,
    margin: null,
  }
  const dpsAvg = avg(input.dps5y)
  if (y > 0 && dpsAvg !== null && dpsAvg > 0) {
    parisotto.fairPrice = round2(dpsAvg / y)
    parisotto.margin = margin(parisotto.fairPrice, input.price)
  } else {
    parisotto.unavailableReason = 'Sem média de DPS (5 anos) ou yield mínimo inválido.'
  }

  const projetivo: FairResult = {
    key: 'projetivo',
    label: 'Projetivo (Bazin + crescimento)',
    formula: FAIR_METHODS[2].formula,
    whenToUse: FAIR_METHODS[2].whenToUse,
    fairPrice: null,
    margin: null,
  }
  if (y > 0 && input.dps12m !== null && input.dps12m > 0) {
    projetivo.fairPrice = round2((input.dps12m * (1 + g)) / y)
    projetivo.margin = margin(projetivo.fairPrice, input.price)
  } else {
    projetivo.unavailableReason = 'Sem DPS 12m ou yield mínimo inválido.'
  }

  const gordon: FairResult = {
    key: 'gordon',
    label: 'Gordon (DDM)',
    formula: FAIR_METHODS[3].formula,
    whenToUse: FAIR_METHODS[3].whenToUse,
    fairPrice: null,
    margin: null,
  }
  if (input.dps12m !== null && input.dps12m > 0 && k > g) {
    gordon.fairPrice = round2((input.dps12m * (1 + g)) / (k - g))
    gordon.margin = margin(gordon.fairPrice, input.price)
  } else {
    gordon.unavailableReason = 'Exige DPS 12m > 0 e retorno exigido > crescimento.'
  }

  const graham: FairResult = {
    key: 'graham',
    label: 'Graham',
    formula: FAIR_METHODS[4].formula,
    whenToUse: FAIR_METHODS[4].whenToUse,
    fairPrice: null,
    margin: null,
  }
  if (input.eps !== null && input.bvps !== null && input.eps > 0 && input.bvps > 0) {
    graham.fairPrice = round2(Math.sqrt(22.5 * input.eps * input.bvps))
    graham.margin = margin(graham.fairPrice, input.price)
  } else {
    graham.unavailableReason = 'Exige LPA > 0 e VPA > 0.'
  }

  return [bazin, parisotto, projetivo, gordon, graham]
}
