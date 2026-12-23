import { expect, test } from 'vitest'
import { FASES, chapasDaFase, pacotes, plano } from '../dados/cronograma'
import { SEQUENCIA_FUNDO } from '../dados/sequencia'
import { cotasPrevistas, diaUtilAnterior, diasUteis, folgaPublicada, linhaPublicada, montarAvanco, projetar, type Marcas, type Plano } from './avanco'

/** O realizado de 07 a 11/12: 9 no dia 07, 14 no dia 09 e 9 no dia 10. */
const trintaEDuas: Marcas = Object.fromEntries(SEQUENCIA_FUNDO.flat().slice(0, 32).map((id, i) =>
  [id, { status: 'substituida', data: i < 9 ? '2026-12-07' : i < 23 ? '2026-12-09' : '2026-12-10', obs: '' }]))
const feita = (data: string | null) => ({ status: 'concluida', data, obs: '' }) as const

/** Vagão 01 inteiro a 12 por dia a partir de 16/12, sem interrupção. */
const v01 = plano('vagao-01')
const corrido: Plano = { ...v01, dias: diasUteis('2026-12-16', '2028-12-31') }
const v02 = plano('vagao-02')

const p01 = pacotes('vagao-01')
const p02 = pacotes('vagao-02')

test('previsto segue o cronograma publicado: Vagão 01 só começa em janeiro', () => {
  const marcas = Object.fromEntries(v01.ids.slice(0, 36).map(id => [id, feita('2026-12-16')]))
  const r = montarAvanco(v01, p01, marcas, {}, '2026-12-18')
  expect(r).toMatchObject({ total: 323, feitas: 36, previstoPct: 0, realPct: 11.1, desvioPct: 11.1, desvioChapas: 36, situacao: 'adiantado', inicio: '2027-01-08', fim: '2027-02-05' })
  expect(r.dias.at(-1)!.previstoPct).toBe(100)
  expect(r.dias.find(d => d.dia === '2026-12-16')).toMatchObject({ previsto: null, real: 36 })
})

test('Vagão 02: previsto do P0 até hoje e desvio em pontos percentuais', () => {
  const r = montarAvanco(v02, p02, trintaEDuas, {}, '2026-12-17')
  const base = linhaPublicada(p02).find(p => p.dia === '2026-12-17')!.chapas
  expect(r.previstoPct).toBe(Math.round((base / 176) * 1000) / 10)
  expect(r.desvioPct).toBe(Math.round((18.2 - r.previstoPct) * 10) / 10)
  expect(r.dias.at(-1)!.previstoPct).toBe(100)
})

test('planejado do diário substitui o do dia e o texto aparece', () => {
  const r = montarAvanco(v01, p01, {}, { '2027-01-08': { planejado: 0, desvio: 'Chuva' } }, '2027-01-08')
  expect(r.previstoPct).toBe(0)
  expect(r.dias.find(d => d.dia === '2027-01-08')).toMatchObject({ previsto: 0, texto: 'Chuva' })
})

test('previsto digitado sai do total e o resto do publicado se reorganiza, sem mudar o fim', () => {
  const diario = { '2026-12-09': { planejado: 9, desvio: '' }, '2026-12-10': { planejado: 9, desvio: '' }, '2026-12-11': { planejado: 12, desvio: '' } }
  const cota = cotasPrevistas(p02, diario, 176)
  expect(Object.values(cota).reduce((n, v) => n + v, 0)).toBe(176)
  expect(cota['2026-12-09']).toBe(9)
  expect(Object.keys(cota).sort().at(-1)).toBe('2027-01-07')
  const r = montarAvanco(v02, p02, {}, diario, '2026-12-23')
  const semDigitar = montarAvanco(v02, p02, {}, {}, '2026-12-23')
  expect(r.previstoPct).toBeGreaterThan(semDigitar.previstoPct)
  expect(r.previstoPct).toBeLessThan(Math.round(((30 + semDigitar.previstoPct * 1.76) / 176) * 1000) / 10)
  expect(r.dias.at(-1)!.previstoPct).toBe(100)
})

test('curva S e card usam a mesma linha de base', () => {
  const diario = { '2026-12-11': { planejado: 12, desvio: '' }, '2026-12-18': { planejado: 4, desvio: '' } }
  const r = montarAvanco(v02, p02, trintaEDuas, diario, '2026-12-23')
  const hoje = r.base.findLast(p => p.dia <= '2026-12-23')!.chapas
  expect(r.previstoPct).toBe(Math.round((hoje / 176) * 1000) / 10)
  expect(r.base[0]).toEqual({ dia: '2026-12-10', chapas: 0 })
  expect(r.base.at(-1)).toEqual({ dia: '2027-01-07', chapas: 176 })
  for (const d of r.dias) expect(d.previstoPct).toBe(Math.round(((r.base.findLast(p => p.dia <= d.dia)?.chapas ?? 0) / 176) * 1000) / 10)
})

test('digitado acima do total: os demais dias ficam com zero e o previsto para em 100%', () => {
  const r = montarAvanco(v02, p02, {}, { '2026-12-14': { planejado: 200, desvio: '' } }, '2026-12-14')
  expect(r.previstoPct).toBe(100)
  expect(r.dias.find(d => d.dia === '2026-12-15')!.previsto).toBe(0)
})

test('antes do publicado e sem nada feito: a iniciar', () => {
  expect(montarAvanco(v01, p01, {}, {}, '2026-12-18')).toMatchObject({ situacao: 'a iniciar', previstoPct: 0, desvioPct: 0 })
})

test('concluída sem data conta hoje', () => {
  const r = montarAvanco(v01, p01, { [v01.ids[0]]: feita(null) }, {}, '2026-12-16')
  expect(r.feitas).toBe(1)
  expect(r.dias.find(d => d.dia === '2026-12-16')!.real).toBe(1)
})

test('projeção: pacotes em sequência a 12 por dia, da linha de base ao realizado', () => {
  const p = (inicio: string, fim: string, antes: number) => ({ inicio, realAte: null, projDe: inicio, fim, antes })
  expect(projetar(pacotes('vagao-01'), corrido, {}, '2026-12-16')).toEqual([
    p('2026-12-16', '2027-01-11', 23), p('2027-01-11', '2027-01-12', 18), p('2027-01-12', '2027-01-20', 21), p('2027-01-20', '2027-01-27', 15),
  ])
})

test('Vagão 02: realizado de 07 a 10/12 e projeção a partir de hoje até o fim publicado', () => {
  expect(projetar(pacotes('vagao-02'), v02, trintaEDuas, '2026-12-17'))
    .toEqual([{ inicio: '2026-12-07', realAte: '2026-12-10', projDe: '2026-12-17', fim: '2027-01-07', antes: 7 }])
})

test('Vagão 01 parado: só o realizado, sem projeção', () => {
  const marcas = Object.fromEntries(v01.ids.slice(0, 16).map(id => [id, feita('2026-12-16')]))
  expect(projetar(pacotes('vagao-01'), v01, marcas, '2026-12-17')[0])
    .toEqual({ inicio: '2026-12-16', realAte: '2026-12-16', projDe: null, fim: null, antes: 23 })
})

test('chapa de outro pacote feita antes da hora marca o início dele', () => {
  const comporta = chapasDaFase(FASES[2])[0].id
  const [, p2] = projetar(pacotes('vagao-01'), corrido, { [comporta]: feita('2026-12-17') }, '2026-12-17')
  expect(p2.inicio).toBe('2026-12-17')
})

test('dia útil anterior pula fim de semana e feriado', () => {
  expect(diaUtilAnterior('2026-12-17')).toBe('2026-12-16')
  expect(diaUtilAnterior('2026-12-14')).toBe('2026-12-11')
  expect(diaUtilAnterior('2026-12-28')).toBe('2026-12-23')
})

test('linha publicada: cada pacote reparte as chapas nos dias úteis dele e fecha no total', () => {
  const base = linhaPublicada(pacotes('vagao-01'))
  expect(base[0]).toEqual({ dia: '2027-01-07', chapas: 0 })
  expect(base.find(p => p.dia === '2027-01-08')!.chapas).toBeGreaterThan(0)
  expect(base.at(-1)).toEqual({ dia: '2027-02-05', chapas: v01.ids.length })
})

test('folga: o real de hoje só estava previsto para o dia em que o publicado chega nele', () => {
  const base = linhaPublicada(pacotes('vagao-01'))
  const dia = base.find(p => p.chapas >= 16)!.dia
  expect(folgaPublicada(base, 16, '2026-12-17')).toEqual({ dias: Math.round((Date.parse(dia) - Date.parse('2026-12-17')) / 86_400_000), dia })
  expect(folgaPublicada(base, 16, '2026-12-17')!.dias).toBeGreaterThan(20)
  expect(folgaPublicada(base, 0, '2026-12-17')).toBeNull()
  expect(folgaPublicada(base, 16, '2027-02-20')!.dias).toBeLessThan(0)
})
