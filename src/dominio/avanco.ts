import { feita } from './estado'
import type { RegistroChapa } from './tipos'

export type Marcas = Record<string, RegistroChapa>
/** O que a planilha guarda por dia: previsto ajustado à mão (ou null) e o texto dos desvios. */
export interface LinhaDiario { planejado: number | null; desvio: string }
/**
 * Meta de reparo de um vagão: `meta` chapas em cada um dos `dias` em que ele está parado.
 * `inicio` é quando a meta passou a valer: o que veio antes é histórico, sem previsto.
 */
export interface Plano { ids: string[]; inicio: string; dias: string[]; meta: number }
/** Pacote do cronograma publicado. */
export interface Pacote { ids: string[]; inicio: string; fim: string }
/**
 * Execução de um pacote: o realizado (de `inicio` a `realAte`) e, para o que falta, a projeção na
 * meta (de `projDe` a `fim`). Sem nada a projetar, `fim` é o último dia realizado.
 */
export interface Projecao {
  inicio: string | null
  realAte: string | null
  projDe: string | null
  fim: string | null
  /** dias corridos que começou antes do publicado (negativo = depois) */
  antes: number | null
}

export interface LinhaDia {
  dia: string
  previsto: number | null
  real: number | null
  desvio: number | null
  texto: string
  /** % acumulado */
  previstoPct: number
  realPct: number | null
}

export interface Avanco {
  total: number
  feitas: number
  realPct: number
  previstoPct: number
  desvioChapas: number
  /** real − previsto, em pontos percentuais do total */
  desvioPct: number
  situacao: 'a iniciar' | 'adiantado' | 'no prazo' | 'atrasado'
  inicio: string
  fim: string
  dias: LinhaDia[]
  /** linha de base em chapas acumuladas (o publicado com o previsto digitado): a mesma do card e da curva S */
  base: PontoBase[]
}

/** Feriados fora do plano (MM-DD). */
const FERIADOS = ['12-24', '12-25', '12-31', '01-01']

const somarDia = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10)
}
const diaUtil = (iso: string) => {
  const semana = new Date(iso + 'T00:00:00Z').getUTCDay()
  return semana !== 0 && semana !== 6 && !FERIADOS.includes(iso.slice(5))
}

/** Último dia útil antes de `dia`. */
export function diaUtilAnterior(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  for (let i = 1; ; i++) {
    const anterior = new Date(Date.UTC(a, m - 1, d - i)).toISOString().slice(0, 10)
    if (diaUtil(anterior)) return anterior
  }
}

/** Dias úteis de `inicio` a `fim`, inclusive. */
export function diasUteis(inicio: string, fim: string): string[] {
  const out: string[] = []
  for (let d = inicio; d <= fim; d = somarDia(d)) if (diaUtil(d)) out.push(d)
  return out
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 1000) / 10 : 0)
const somar = (mapa: Record<string, number>, ate: string) =>
  Object.entries(mapa).reduce((n, [dia, v]) => (dia <= ate ? n + v : n), 0)

/**
 * Previsto de cada dia: o cronograma publicado recalculado com o que foi digitado no diário. O dia
 * digitado (em qualquer data, até fora do publicado) vale o que foi digitado e sai do total; o que
 * sobra é repartido nos demais dias do publicado, na proporção de cada um. O total e o fim do
 * publicado não mudam (se o digitado passar do total, os demais dias ficam com zero).
 */
export function cotasPrevistas(pacotes: Pacote[], diario: Record<string, LinhaDiario>, total: number): Record<string, number> {
  const publicado = linhaPublicada(pacotes)
  const digitado: Record<string, number> = {}
  for (const [dia, l] of Object.entries(diario)) if (l.planejado !== null) digitado[dia] = l.planejado
  const livres = publicado.slice(1).map((p, i) => ({ dia: p.dia, peso: p.chapas - publicado[i].chapas })).filter(p => !(p.dia in digitado))
  const peso = livres.reduce((n, p) => n + p.peso, 0)
  const resto = Math.max(0, total - Object.values(digitado).reduce((n, v) => n + v, 0))
  const cota: Record<string, number> = { ...digitado }
  let acum = 0
  for (const p of livres) {
    const antes = peso ? Math.round((resto * acum) / peso) : 0
    acum += p.peso
    cota[p.dia] = (peso ? Math.round((resto * acum) / peso) : 0) - antes
  }
  return cota
}

/** Linha de base acumulada a partir das cotas do dia, com um ponto zerado no dia útil anterior. */
function linhaDasCotas(cota: Record<string, number>, total: number): PontoBase[] {
  const dias = Object.keys(cota).sort()
  if (!dias.length) return []
  let n = 0
  return [{ dia: diaUtilAnterior(dias[0]), chapas: 0 }, ...dias.map(dia => ({ dia, chapas: Math.min(total, (n += cota[dia])) }))]
}

/**
 * Previsto × real. O previsto é o cronograma publicado (cada pacote reparte as chapas por igual nos
 * dias úteis dele), recalculado com o que foi digitado no diário (`cotasPrevistas`). Chapa feita
 * antes do publicado é avanço. Concluída sem data conta hoje. O desvio é o real menos o previsto,
 * em pontos percentuais do total.
 */
export function montarAvanco({ ids, inicio: desde }: Plano, pacotes: Pacote[], marcas: Marcas, diario: Record<string, LinhaDiario>, hoje: string): Avanco {
  const total = ids.length
  const realDia: Record<string, number> = {}
  let feitas = 0
  for (const id of ids) {
    const r = marcas[id]
    if (!r || !feita(r.status)) continue
    const dia = r.data ?? hoje
    realDia[dia] = (realDia[dia] ?? 0) + 1
    feitas++
  }

  const cota = cotasPrevistas(pacotes, diario, total)
  const base = linhaDasCotas(cota, total)

  const comMeta = Object.keys(cota).sort()
  const inicio = comMeta[0] ?? hoje
  const fim = comMeta.at(-1) ?? hoje
  const previstoAte = (dia: string) => Math.min(total, somar(cota, dia))

  const dias = [...new Set([...comMeta, ...Object.keys(realDia), ...Object.keys(diario), ...diasUteis(desde, hoje)])].sort()
  const linhas: LinhaDia[] = dias.map(dia => {
    const previsto = cota[dia] ?? null
    const real = dia > hoje ? null : realDia[dia] ?? 0
    return {
      dia, previsto, real,
      desvio: previsto === null || real === null ? null : real - previsto,
      texto: diario[dia]?.desvio ?? '',
      previstoPct: pct(previstoAte(dia), total),
      realPct: dia > hoje ? null : pct(somar(realDia, dia), total),
    }
  })

  const previsto = previstoAte(hoje)
  const desvioChapas = feitas - previsto
  const realPct = pct(feitas, total)
  const previstoPct = pct(previsto, total)
  return {
    total, feitas, desvioChapas, inicio, fim, dias: linhas, base, realPct, previstoPct,
    desvioPct: Math.round((realPct - previstoPct) * 10) / 10,
    situacao: hoje < inicio && !feitas ? 'a iniciar' : desvioChapas > 0 ? 'adiantado' : desvioChapas < 0 ? 'atrasado' : 'no prazo',
  }
}

const DIA_MS = 86_400_000
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA_MS)

/** Ponto da linha de base: chapas acumuladas ao fim do dia. */
export interface PontoBase { dia: string; chapas: number }

/**
 * Cronograma publicado em chapas acumuladas: cada pacote reparte as suas por igual nos dias úteis
 * dele. Abre com um ponto zerado no dia útil anterior ao primeiro pacote.
 */
export function linhaPublicada(pacotes: Pacote[]): PontoBase[] {
  const ordem = [...pacotes].sort((a, b) => a.inicio.localeCompare(b.inicio))
  if (!ordem.length) return []
  const pontos: PontoBase[] = [{ dia: diaUtilAnterior(ordem[0].inicio), chapas: 0 }]
  let antes = 0
  for (const p of ordem) {
    const dias = diasUteis(p.inicio, p.fim)
    dias.forEach((dia, i) => pontos.push({ dia, chapas: antes + Math.round((p.ids.length * (i + 1)) / dias.length) }))
    antes += p.ids.length
  }
  return pontos
}

/**
 * Quantos dias corridos o real está à frente (+) ou atrás (−) do cronograma publicado: de hoje até o
 * dia em que o publicado chegaria ao que já foi feito. Sem nada feito, não há o que comparar.
 */
export function folgaPublicada(base: PontoBase[], feitas: number, hoje: string): { dias: number; dia: string } | null {
  const ponto = feitas > 0 ? base.find(p => p.chapas >= feitas) : undefined
  return ponto ? { dias: diasEntre(hoje, ponto.dia), dia: ponto.dia } : null
}

/**
 * Quando cada pacote começou e termina. O começo é a primeira chapa marcada (mesmo fora de hora);
 * o que falta entra em fila, na ordem dos pacotes, `meta` por dia a partir de hoje.
 */
export function projetar(pacotes: Pacote[], { ids, dias, meta }: Plano, marcas: Marcas, hoje: string): Projecao[] {
  const feitasHoje = ids.filter(id => marcas[id] && feita(marcas[id].status) && (marcas[id].data ?? hoje) === hoje).length
  const fila = dias.filter(d => d >= hoje)
  let i = 0
  let vaga = fila[0] === hoje ? Math.max(0, meta - feitasHoje) : meta
  const proximo = () => {
    while (i < fila.length && vaga === 0) { i++; vaga = meta }
    vaga--
    return fila[i] ?? null
  }

  return pacotes.map(p => {
    const datas = p.ids.flatMap(id => {
      const r = marcas[id]
      return r && r.status !== 'pendente' ? [r.data ?? hoje] : []
    }).sort()
    const faltam = p.ids.filter(id => !marcas[id] || !feita(marcas[id].status)).length
    const vagas = Array.from({ length: faltam }, proximo)
    const realAte = datas.at(-1) ?? null
    const inicio = datas[0] ?? vagas[0] ?? null
    return {
      inicio, realAte, projDe: vagas[0] ?? null, fim: faltam ? vagas.at(-1)! : realAte,
      antes: inicio ? Math.round((Date.parse(p.inicio) - Date.parse(inicio)) / DIA_MS) : null,
    }
  })
}
