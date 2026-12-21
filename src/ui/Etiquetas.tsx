import { foraDoReport } from '../dados/secoes'
import { useMemo } from 'react'
import { SECAO_DE, useApp, useMarcas, useVagao } from '../app/store'
import { chapasDoReport } from '../dados/cronograma'
import { VAGOES } from '../dados/vagoes'
import { progresso, progressoPorSecao } from '../dominio/progresso'

/** o % de cada vagão usa o mesmo escopo do report, para os dois números baterem */
const ESCOPO = Object.fromEntries(VAGOES.map(v => [v.id, chapasDoReport(v.id)]))

/**
 * Etiquetas DOM sobre a cena (posição: cena/Efeitos.tsx): no nível "geral", o nome e o % de cada
 * vagão; no nível "carro", o nome e o % de cada seção do vagão aberto.
 */
export function Etiquetas() {
  const vagao = useVagao()
  const marcas = useMarcas()
  const chapas = useApp(s => s.dados.chapas)
  const nivel = useApp(s => s.nav.nivel)
  const hover = useApp(s => s.hover)
  const hoverVagao = useApp(s => s.hoverVagao)
  const p = useMemo(() => progressoPorSecao(vagao.chapas.filter(c => !foraDoReport(c)), marcas), [vagao, marcas])
  const secaoHover = hover ? SECAO_DE[hover]?.id : null
  const vis = nivel === 'carro'
  return (
    <div className="tags" aria-hidden>
      {VAGOES.map(v => (
        <div key={v.id} id={`tag-${v.id}`} className={'tag tag-vagao' + (nivel === 'geral' ? ' vis' : '') + (hoverVagao === v.id ? ' on' : '')}>
          {v.nome}<b>{progresso(ESCOPO[v.id], chapas[v.id] ?? {}).pct}%</b>
        </div>
      ))}
      {vagao.secoes.map((s, i) => (
        <div key={s.id} id={`tag-${s.id}`} className={'tag' + (vis ? ' vis' : '') + (secaoHover === s.id ? ' on' : '')}
          style={{ transitionDelay: vis ? `${i * 40}ms` : '0ms' }}>
          {s.nome}<b>{p[s.id].pct}%</b>
        </div>
      ))}
    </div>
  )
}
