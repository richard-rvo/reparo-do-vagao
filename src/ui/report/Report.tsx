import { useMemo } from 'react'
import { useApp, useMarcas, useVagao } from '../../app/store'
import { META, pacotes, plano } from '../../dados/cronograma'
import { montarAvanco, type LinhaDiario } from '../../dominio/avanco'
import { hojeISO } from '../../dominio/estado'
import logo from '../../assets/arcelormittal.png'
import { dataBR, pctBR, sinal } from '../formatos'
import { ToggleVagao } from '../ToggleVagao'
import { CurvaS } from './CurvaS'
import { Diario } from './Diario'
import { Mapa } from './Mapa'
import { TimelineAvanco } from './TimelineAvanco'
import './report.css'

const SEM_DIARIO: Record<string, LinhaDiario> = {}

/** Fase 01 de um vagão: situação, avanço por fase, curva S, mapa de chapas e diário. */
export function Report({ vagaoId }: { vagaoId?: string }) {
  const vagao = useVagao(vagaoId)
  const marcas = useMarcas(vagao.id)
  const diario = useApp(s => s.dados.diario[vagao.id]) ?? SEM_DIARIO
  const hoje = hojeISO()
  const a = useMemo(() => montarAvanco(plano(vagao.id), pacotes(vagao.id), marcas, diario, hoje), [vagao.id, marcas, diario, hoje])
  return (
    <main className="report" data-vagao={vagao.id}>
      <header>
        <div>
          <h1>Contingência – {vagao.nome}</h1>
          <p className="mu">Meta de {META} chapas por dia útil · reparo de {dataBR(a.inicio)} a {dataBR(a.fim)} · realizado até {dataBR(hoje)}</p>
        </div>
        <ToggleVagao />
        <img className="logo" src={logo} alt="ArcelorMittal" />
      </header>

      <dl className="resumo">
        <div className={'situacao ' + a.situacao.replaceAll(' ', '-')}><dt>Situação</dt><dd>{a.situacao}</dd></div>
        <div><dt>Avanço</dt><dd>{pctBR(a.realPct)}<small>{a.feitas} de {a.total} chapas</small></dd></div>
        <div><dt>Previsto</dt><dd>{pctBR(a.previstoPct)}<small>até hoje</small></dd></div>
        <div><dt>Desvio</dt><dd className={a.desvioPct < 0 ? 'negativo' : ''}>{a.desvioPct > 0 ? '+' : a.desvioPct < 0 ? '−' : ''}{pctBR(Math.abs(a.desvioPct))}<small>{sinal(a.desvioChapas)} chapas</small></dd></div>
      </dl>

      <TimelineAvanco vagaoId={vagao.id} hoje={hoje} />

      <div className="colunas">
        <div>
          <CurvaS dias={a.dias} hoje={hoje} base={a.base} total={a.total} feitas={a.feitas} />
          <Mapa vagaoId={vagao.id} />
        </div>
        <Diario key={vagao.id} vagaoId={vagao.id} dias={a.dias} hoje={hoje} />
      </div>
    </main>
  )
}
