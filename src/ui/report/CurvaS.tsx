import { folgaPublicada, type LinhaDia, type PontoBase } from '../../dominio/avanco'
import { diaMes, pctBR, plural } from '../formatos'

/** Largura do desenho e margens; a altura é da tela (260) ou do papel (150, mais baixo para caber na folha). */
const W = 640, E = 56, D = 12, T = 16, B = 28
const ALTURA = { tela: 260, papel: 150 }
const DIA_MS = 86_400_000
const tempo = (iso: string) => Date.parse(iso) / DIA_MS

interface Props { dias: LinhaDia[]; hoje: string; base: PontoBase[]; total: number; feitas: number }

/**
 * Real contra a linha de base (o cronograma publicado recalculado com o previsto digitado), num eixo
 * de datas. A distância horizontal entre o real de hoje e a linha de base é o adiantamento (ou
 * atraso) em dias.
 */
export function CurvaS(props: Props) {
  return (
    <section>
      <h2>Curva S <small>% acumulado</small></h2>
      <Grafico {...props} formato="tela" />
      <Grafico {...props} formato="papel" />
      <p className="legenda"><span><i className="traco previsto" />Previsto (linha de base)</span><span><i className="traco real" />Real</span><span><i className="traco linha-hoje" />Hoje</span></p>
    </section>
  )
}

function Grafico({ dias, hoje, base, total, feitas, formato }: Props & { formato: keyof typeof ALTURA }) {
  const H = ALTURA[formato]
  const datas = [...dias.map(d => d.dia), ...base.map(p => p.dia)].sort()
  const t0 = tempo(datas[0]), t1 = Math.max(tempo(datas.at(-1)!), tempo(hoje)), vao = Math.max(1, t1 - t0)
  const x = (dia: string) => E + ((tempo(dia) - t0) / vao) * (W - E - D)
  const y = (p: number) => T + (H - T - B) * (1 - p / 100)
  const traco = (pts: { dia: string; pct: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.dia)},${y(p.pct)}`).join('')

  const publicado = base.map(p => ({ dia: p.dia, pct: total ? Math.min(100, (p.chapas / total) * 100) : 0 }))
  const real = dias.flatMap(d => (d.realPct === null ? [] : [{ dia: d.dia, pct: d.realPct }]))
  const atual = real.findLast(p => p.dia <= hoje)
  const folga = folgaPublicada(base, feitas, hoje)

  const passo = [1, 2, 7, 14].find(p => vao / p <= 8) ?? 14
  const marcas = Array.from({ length: Math.floor(vao / passo) + 1 }, (_, i) => new Date((t0 + i * passo) * DIA_MS).toISOString().slice(0, 10))
  const direita = !folga || folga.dias >= 0
  const texto = folga && folga.dias !== 0 ? `${plural(Math.abs(folga.dias), 'dia', 'dias')} ${folga.dias > 0 ? 'adiantado' : 'atrasado'}` : folga ? 'no prazo' : ''
  const yAtual = atual ? y(atual.pct) : 0

  return (
      <svg className={'curva ' + formato} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Curva S: previsto e real acumulados">
        {[0, 25, 50, 75, 100].map(p => (
          <g key={p}>
            <line className="grade" x1={E} x2={W - D} y1={y(p)} y2={y(p)} />
            <text x={E - 8} y={y(p) + 4} textAnchor="end">{p}%</text>
          </g>
        ))}
        {marcas.map(d => <text key={d} x={x(d)} y={H - 6} textAnchor={x(d) > W - 30 ? 'end' : 'middle'}>{diaMes(d)}</text>)}
        {hoje >= datas[0] && <line className="linha-hoje" x1={x(hoje)} x2={x(hoje)} y1={T} y2={H - B} />}
        <path className="previsto" d={traco(publicado)} />
        <path className="real" d={traco(real)} />
        {atual && (
          <>
            {folga && folga.dias !== 0 && (
              <>
                <line className="folga" x1={x(atual.dia)} x2={x(folga.dia)} y1={yAtual} y2={yAtual} />
                <circle className="ponto-base" cx={x(folga.dia)} cy={yAtual} r="4" />
              </>
            )}
            <circle className="ponto" cx={x(atual.dia)} cy={yAtual} r="4" />
            <text className="valor" x={x(atual.dia) + (direita ? 8 : -8)} y={yAtual - 10} textAnchor={direita ? 'start' : 'end'}>
              {pctBR(atual.pct)}{texto && <tspan className="folga-texto"> · {texto}</tspan>}
            </text>
          </>
        )}
      </svg>
  )
}
