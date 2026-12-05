import type { AssetProfile } from '../types'

/*
 * Classificação dos ativos para os gráficos de Posições.
 *
 * Setor de ações vem da brapi (B3) e da Finnhub (EUA). Para FIIs não há fonte
 * gratuita confiável: a brapi e o informe da CVM trazem o segmento declarado
 * pelo administrador, que muitas vezes é "Multicategoria" ou está errado
 * (MXRF11 aparece como "Logística"). Por isso os FIIs mais negociados têm a
 * classificação aqui, e os demais caem no nome do fundo ou em "Não classificado".
 */

export const UNCLASSIFIED = 'Não classificado'

export type FiiKind = 'Tijolo' | 'Papel' | 'Híbrido' | 'Fundo de fundos' | 'Fiagro' | 'Desenvolvimento'

interface FiiClass {
  segment: string
  kind: FiiKind
}

const PAPER: FiiClass = { segment: 'Recebíveis imobiliários', kind: 'Papel' }
const LOGISTICS: FiiClass = { segment: 'Logística', kind: 'Tijolo' }
const MALLS: FiiClass = { segment: 'Shoppings', kind: 'Tijolo' }
const OFFICES: FiiClass = { segment: 'Lajes corporativas', kind: 'Tijolo' }
const URBAN: FiiClass = { segment: 'Renda urbana', kind: 'Tijolo' }
const BANKS: FiiClass = { segment: 'Agências bancárias', kind: 'Tijolo' }
const HYBRID: FiiClass = { segment: 'Híbrido', kind: 'Híbrido' }
const FOF: FiiClass = { segment: 'Fundo de fundos', kind: 'Fundo de fundos' }
const AGRO: FiiClass = { segment: 'Agronegócio', kind: 'Fiagro' }
const HEALTH: FiiClass = { segment: 'Hospitalar', kind: 'Tijolo' }
const EDUCATION: FiiClass = { segment: 'Educacional', kind: 'Tijolo' }
const HOTELS: FiiClass = { segment: 'Hotéis', kind: 'Tijolo' }
const DEVELOPMENT: FiiClass = { segment: 'Desenvolvimento', kind: 'Desenvolvimento' }

const FII_CLASSES: Readonly<Record<string, FiiClass>> = {
  // Papel (CRI)
  MXRF11: PAPER, KNCR11: PAPER, KNIP11: PAPER, KNSC11: PAPER, KNHY11: PAPER, KNUQ11: PAPER,
  CPTS11: PAPER, RECR11: PAPER, IRDM11: PAPER, HGCR11: PAPER, VGIR11: PAPER, MCCI11: PAPER,
  RBRR11: PAPER, RBRY11: PAPER, VRTA11: PAPER, BCRI11: PAPER, CVBI11: PAPER, DEVA11: PAPER,
  HABT11: PAPER, HCTR11: PAPER, VGHF11: PAPER, XPCI11: PAPER, OUJP11: PAPER, RZAK11: PAPER,
  AFHI11: PAPER, KCRE11: PAPER, PORD11: PAPER, VCJR11: PAPER, URPR11: PAPER, BTCI11: PAPER,
  RBHG11: PAPER, NCHB11: PAPER, SNCI11: PAPER, CACR11: PAPER, KIVO11: PAPER, MCHY11: PAPER,
  // Logística
  HGLG11: LOGISTICS, BTLG11: LOGISTICS, XPLG11: LOGISTICS, VILG11: LOGISTICS, LVBI11: LOGISTICS,
  BRCO11: LOGISTICS, GGRC11: LOGISTICS, RBRL11: LOGISTICS, SDIL11: LOGISTICS, PATL11: LOGISTICS,
  TRBL11: LOGISTICS, LOGG11: LOGISTICS, BLMG11: LOGISTICS, GTLG11: LOGISTICS,
  // Shoppings
  XPML11: MALLS, VISC11: MALLS, HSML11: MALLS, MALL11: MALLS, HGBS11: MALLS, PQDP11: MALLS,
  ABCP11: MALLS, FIGS11: MALLS, GSFI11: MALLS,
  // Lajes corporativas
  HGRE11: OFFICES, PVBI11: OFFICES, RBRP11: OFFICES, JSRE11: OFFICES, BRCR11: OFFICES,
  RCRB11: OFFICES, TEPP11: OFFICES, VINO11: OFFICES, GTWR11: OFFICES, XPPR11: OFFICES,
  RECT11: OFFICES, BROF11: OFFICES, AIEC11: OFFICES, CNES11: OFFICES,
  // Renda urbana e agências
  HGRU11: URBAN, TRXF11: URBAN, NEWU11: URBAN, RBVA11: URBAN,
  BBPO11: BANKS, AGCX11: BANKS, BBRC11: BANKS,
  // Híbridos
  KNRI11: HYBRID, ALZR11: HYBRID, GARE11: HYBRID, RBRD11: HYBRID, HGPO11: OFFICES,
  // Saúde, educação, hotéis
  HCRI11: HEALTH, NSLU11: HEALTH, RBED11: EDUCATION, FCFL11: EDUCATION, HTMX11: HOTELS,
  // Fundos de fundos
  BCFF11: FOF, KFOF11: FOF, HFOF11: FOF, RBRF11: FOF, MGFF11: FOF, XPSF11: FOF, RFOF11: FOF,
  CRFF11: FOF, BLMR11: FOF,
  // Fiagro
  XPCA11: AGRO, RZAG11: AGRO, KNCA11: AGRO, VGIA11: AGRO, SNAG11: AGRO, RURA11: AGRO,
  CPTR11: AGRO, AAGR11: AGRO, FGAA11: AGRO, GCRA11: AGRO, JGPX11: AGRO, BTRA11: AGRO,
  OIAG11: AGRO, EGAF11: AGRO, KNSE11: AGRO,
  // Desenvolvimento
  TGAR11: DEVELOPMENT,
}

/** Segmento e tipo do FII: catálogo, depois o nome do fundo, depois "Não classificado". */
export function fiiClass(symbol: string, profile: AssetProfile | undefined): { segment: string; kind: string } {
  const known = FII_CLASSES[symbol]
  if (known) return known

  const name = (profile?.name ?? '').toLocaleLowerCase('pt-BR')
  if (name.includes('fiagro') || name.includes('agro')) return AGRO
  if (/\bfof\b|fundo de fundos/.test(name)) return FOF
  if (/receb[ií]veis|cr[eé]dito|\bcri\b|renda imobili[aá]ria hy|high yield/.test(name)) return PAPER
  if (/log[ií]stic|\blog\b/.test(name)) return LOGISTICS
  if (/shopping|malls?\b/.test(name)) return MALLS
  if (/lajes|corporate|escrit[oó]rio/.test(name)) return OFFICES
  if (/h[ií]brido/.test(name)) return HYBRID
  return { segment: UNCLASSIFIED, kind: UNCLASSIFIED }
}

// Setores da Finnhub, em inglês, para o português.
const US_SECTORS: Readonly<Record<string, string>> = {
  Technology: 'Tecnologia',
  Semiconductors: 'Semicondutores',
  Software: 'Software',
  'Financial Services': 'Serviços financeiros',
  Banking: 'Bancos',
  Insurance: 'Seguros',
  'Real Estate': 'Imobiliário',
  Retail: 'Varejo',
  'Health Care': 'Saúde',
  Pharmaceuticals: 'Farmacêutico',
  Biotechnology: 'Biotecnologia',
  'Life Sciences Tools & Services': 'Saúde',
  Energy: 'Energia',
  'Oil & Gas': 'Petróleo e gás',
  Utilities: 'Utilidade pública',
  Media: 'Mídia',
  Telecommunication: 'Telecomunicações',
  Communications: 'Comunicações',
  Automobiles: 'Automóveis',
  Beverages: 'Bebidas',
  'Food Products': 'Alimentos',
  Tobacco: 'Tabaco',
  'Aerospace & Defense': 'Aeroespacial e defesa',
  Machinery: 'Máquinas',
  'Industrial Conglomerates': 'Conglomerados industriais',
  'Hotels, Restaurants & Leisure': 'Hotéis, restaurantes e lazer',
  'Consumer products': 'Bens de consumo',
  Chemicals: 'Químicos',
  'Logistics & Transportation': 'Logística e transporte',
  'Road & Rail': 'Transporte terrestre',
  Airlines: 'Aéreas',
  'Commercial Services & Supplies': 'Serviços comerciais',
  'Professional Services': 'Serviços profissionais',
  'Textiles, Apparel & Luxury Goods': 'Vestuário e luxo',
  'Metals & Mining': 'Mineração',
  Building: 'Construção',
  Construction: 'Construção',
  'Electrical Equipment': 'Equipamentos elétricos',
  'Trading Companies & Distributors': 'Distribuição',
  'Diversified Consumer Services': 'Serviços ao consumidor',
  Packaging: 'Embalagens',
}

export function stockSector(profile: AssetProfile | undefined, american: boolean): string {
  const sector = profile?.sector?.trim()
  if (!sector) return 'Sem setor'
  return american ? US_SECTORS[sector] ?? sector : sector
}

export function stockIndustry(profile: AssetProfile | undefined): string {
  return profile?.industry?.trim() || 'Sem subsetor'
}

// ETFs e fundos da B3 que investem fora do Brasil.
const FOREIGN_B3_FUNDS = new Set([
  'IVVB11', 'NASD11', 'SPXI11', 'WRLD11', 'ACWI11', 'EURP11', 'ASIA11', 'XINA11', 'BIVB11',
  'SPXB11', 'USTK11', 'TECK11', 'GOLD11', 'QQQM11', 'SMAC11', 'HTEK11', 'NDIV11',
])
const CRYPTO_B3_FUNDS = new Set(['HASH11', 'QBTC11', 'QETH11', 'BITH11', 'ETHE11', 'DEFI11', 'WEB311', 'NFTS11', 'BITI11'])
// BDRs terminam em 32, 33, 34, 35 ou 39.
const BDR = /^[A-Z]{4}3[2-59]$/

export type Exposure = 'Brasil' | 'Exterior' | 'Cripto'

/** Onde o dinheiro está investido: Brasil, exterior (EUA, BDRs, ETFs de fora) ou cripto. */
export function exposure(symbol: string, assetType: string): Exposure {
  if (assetType === 'CRYPTO' || CRYPTO_B3_FUNDS.has(symbol)) return 'Cripto'
  if (assetType.startsWith('AMERICAN_')) return 'Exterior'
  if (FOREIGN_B3_FUNDS.has(symbol) || BDR.test(symbol)) return 'Exterior'
  return 'Brasil'
}
