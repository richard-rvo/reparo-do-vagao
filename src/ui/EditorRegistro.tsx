import { foraDoReport } from '../dados/secoes'
import { useMemo, useState } from 'react'
import { useApp } from '../app/store'
import { VAGAO_POR_ID, VAGOES } from '../dados/vagoes'
import { feita, hojeISO } from '../dominio/estado'
import type { Marcas } from '../dominio/avanco'
import type { LinhaRegistro } from '../dominio/registro'
import { dataBR } from './formatos'

const curto = (id: string) => id.replace(/^FUNDO-/, '')
const MAX_SUGESTOES = 24
const SEM_MARCAS: Marcas = {}

/** Cria (`inicial` null), edita ou apaga o registro de um dia: vagão, dia, chapas e o que houve. */
export function EditorRegistro({ inicial, onFechar }: { inicial: LinhaRegistro | null; onFechar(): void }) {
  const hoje = hojeISO()
  const dados = useApp(s => s.dados)
  const diaPadrao = useApp(s => s.diaRegistro)
  const [dia, setDia] = useState(inicial?.dia ?? diaPadrao)
  const [vagaoId, setVagaoId] = useState(inicial?.vagaoId ?? VAGOES[1].id)
  const [chapas, setChapas] = useState(inicial?.chapas ?? [])
  const [texto, setTexto] = useState(inicial?.texto ?? '')
  const [busca, setBusca] = useState('')
  const [apagando, setApagando] = useState(false)

  const marcas = dados.chapas[vagaoId] ?? SEM_MARCAS
  const todas = useMemo(() => VAGAO_POR_ID[vagaoId].chapas.filter(c => !foraDoReport(c)).map(c => c.id), [vagaoId])
  const sugestoes = useMemo(() => {
    const q = busca.trim().toUpperCase()
    return todas
      .filter(id => !chapas.includes(id) && (!q || curto(id).includes(q)))
      .sort((a, b) => Number(feita(marcas[a]?.status ?? 'pendente')) - Number(feita(marcas[b]?.status ?? 'pendente')))
      .slice(0, MAX_SUGESTOES)
  }, [busca, chapas, todas, marcas])

  const trocarVagao = (id: string) => { if (id !== vagaoId) { setVagaoId(id); setChapas([]); setBusca('') } }
  const adicionar = (ids: string[]) => setChapas(atual => [...new Set([...atual, ...ids])].sort())
  /** vários ids de uma vez (colados com espaço, vírgula ou linha); o que não existe fica no campo */
  const digitar = (valor: string) => {
    if (!/[\s,;]/.test(valor.trim())) { setBusca(valor); return }
    const partes = valor.split(/[\s,;]+/).filter(Boolean)
    const achadas = partes.map(t => todas.find(id => id === t.toUpperCase() || curto(id) === t.toUpperCase()))
    adicionar(achadas.filter(id => id !== undefined))
    setBusca(partes.filter((_, i) => !achadas[i]).join(' '))
  }

  const diaOk = dia >= '2026-01-01' && dia <= hoje
  const vazio = chapas.length === 0 && !texto.trim()
  const salvar = () => {
    if (useApp.getState().salvarRegistro(inicial, { dia, vagaoId, chapas, texto })) onFechar()
  }
  const apagar = () => { if (useApp.getState().salvarRegistro(inicial, null)) onFechar() }

  return (
    <div className="modal" onMouseDown={e => { if (e.target === e.currentTarget) onFechar() }} onKeyDown={e => { if (e.key === 'Escape') onFechar() }}>
      <div className="editor" role="dialog" aria-modal="true" aria-label={inicial ? 'Editar registro' : 'Novo registro'}>
        <h2>{inicial ? 'Editar registro' : 'Novo registro'}</h2>
        <div className="campos">
          <label>Dia
            <input type="date" autoFocus min="2026-01-01" max={hoje} value={dia} onChange={e => setDia(e.target.value)} />
          </label>
          <div className="campo">Vagão
            <div className="toggle" role="group" aria-label="Vagão">
              {VAGOES.map(v => <button key={v.id} data-vagao={v.id} aria-pressed={v.id === vagaoId} onClick={() => trocarVagao(v.id)}>{v.nome}</button>)}
            </div>
          </div>
        </div>
        <div className="campo">Chapas reparadas ({chapas.length})
          <div className="ids">
            {chapas.map(id => <button key={id} title="Tirar" onClick={() => setChapas(chapas.filter(c => c !== id))}>{curto(id)} ×</button>)}
            {chapas.length === 0 && <small>Nenhuma</small>}
          </div>
          <input value={busca} placeholder="Digite ou cole as chapas (ex.: 01-L4-C07 01-L4-C08)" aria-label="Buscar chapa"
            onChange={e => digitar(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && sugestoes[0]) { e.preventDefault(); adicionar([sugestoes[0]]); setBusca('') } }} />
          <div className="ids sugestoes">
            {sugestoes.map(id => {
              const r = marcas[id]
              return <button key={id} onClick={() => adicionar([id])} title={r && feita(r.status) ? `Já feita em ${dataBR(r.data)}: muda para este dia` : 'Pendente'}>
                {curto(id)}{r && feita(r.status) && <small> {dataBR(r.data).slice(0, 5)}</small>}
              </button>
            })}
          </div>
        </div>
        <label>O que houve
          <textarea rows={3} maxLength={500} value={texto} placeholder="Emergência, parada, comentário…" onChange={e => setTexto(e.target.value)} />
        </label>
        {apagando ? (
          <p className="alerta">Apagar este registro? As {inicial!.chapas.length} chapas voltam a pendente e a anotação é apagada.</p>
        ) : null}
        <div className="botoes">
          {inicial && !apagando && (inicial.chapas.length > 0 || inicial.texto) && <button className="btn perigo" onClick={() => setApagando(true)}>Apagar</button>}
          {apagando && <button className="btn perigo" onClick={apagar}>Sim, apagar</button>}
          <span />
          <button className="btn" onClick={apagando ? () => setApagando(false) : onFechar}>{apagando ? 'Voltar' : 'Cancelar'}</button>
          {!apagando && <button className="btn primario" disabled={!diaOk || (vazio && !inicial)} onClick={salvar}>Salvar</button>}
        </div>
      </div>
    </div>
  )
}
