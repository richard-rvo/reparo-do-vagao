import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CHAPA_POR_ID, SECAO_DE, useApp, useMarcas } from '../app/store'
import type { Marcas } from '../dominio/avanco'
import { registro } from '../dominio/estado'
import type { Secao } from '../dominio/tipos'
import { criarMateriais, criarMateriaisFora, todos } from './materiais'
import { foraDoReport } from '../dados/secoes'
import { layoutSecao, limites, type CelulaLayout } from '../dados/layout'

const JUNTA = 0.035
const ESPESSURA = 0.05

/** Centro da seção no sistema local. */
export function centroLocal(s: Secao): THREE.Vector3 {
  const b = limites(s)
  return new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0)
}

const semRaycast = () => null

const PARAFUSO = new THREE.CylinderGeometry(0.03, 0.03, 0.025, 10).rotateX(Math.PI / 2)
// Parafusos em aço polido, com leve brilho: marcam as fixações refeitas sem usar cor de status.
const MAT_PARAFUSO = new THREE.MeshStandardMaterial({ color: '#e6ebef', emissive: '#c9d4de', emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.22 })
const MAX_PARAFUSOS = 4 * 220
const tmp = new THREE.Object3D()

/** Fixações refeitas nas chapas reparadas do fundo (diferencia reparo de substituição). */
function Fixacoes({ celulas }: { celulas: CelulaLayout[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    let i = 0
    for (const c of celulas)
      for (const [dx, dy] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        tmp.position.set(c.pos[0] + dx * c.larg, c.pos[1] + dy * c.alt, c.pos[2] + ESPESSURA / 2 + 0.012)
        tmp.updateMatrix()
        im.setMatrixAt(i++, tmp.matrix)
      }
    im.count = i
    im.instanceMatrix.needsUpdate = true
  }, [celulas])
  return <instancedMesh ref={ref} args={[PARAFUSO, MAT_PARAFUSO, MAX_PARAFUSOS]} raycast={semRaycast} />
}

const geos = new Map<string, THREE.BufferGeometry>()
function geometria(c: CelulaLayout): THREE.BufferGeometry {
  const k = c.contorno ? c.contorno.map(p => p.map(n => n.toFixed(4)).join(',')).join(';') : `${c.larg.toFixed(4)}x${c.alt.toFixed(4)}`
  let g = geos.get(k)
  if (!g) {
    g = c.contorno ? chapaRecortada(c.contorno) : new THREE.BoxGeometry(c.larg - JUNTA, c.alt - JUNTA, ESPESSURA)
    geos.set(k, g)
  }
  return g
}

/** Chapa com contorno qualquer (convexo), recuada meia junta e com a espessura das outras. */
function chapaRecortada(contorno: [number, number][]): THREE.BufferGeometry {
  const cx = contorno.reduce((s, p) => s + p[0], 0) / contorno.length
  const cy = contorno.reduce((s, p) => s + p[1], 0) / contorno.length
  const recuo = JUNTA / 2
  const pts = contorno.map(([x, y], i) => {
    // desloca cada vértice para dentro pela bissetriz das arestas vizinhas
    const [px, py] = contorno[(i + contorno.length - 1) % contorno.length]
    const [nx, ny] = contorno[(i + 1) % contorno.length]
    const n1 = normalInterna(px, py, x, y, cx, cy)
    const n2 = normalInterna(x, y, nx, ny, cx, cy)
    const bx = n1[0] + n2[0], by = n1[1] + n2[1]
    const cos = (bx * n1[0] + by * n1[1]) / Math.hypot(bx, by)
    const k = recuo / Math.max(cos, 0.3) / Math.hypot(bx, by)
    return new THREE.Vector2(x + bx * k, y + by * k)
  })
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: ESPESSURA, bevelEnabled: false })
  g.translate(0, 0, -ESPESSURA / 2)
  return g
}
function normalInterna(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): [number, number] {
  const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy)
  let nx = -dy / n, ny = dx / n
  if ((cx - ax) * nx + (cy - ay) * ny < 0) { nx = -nx; ny = -ny }
  return [nx, ny]
}

/**
 * `rastreada = false`: seção fora do escopo do vagão — só forma, sem clique, sem status.
 * `marcas`: vagão ao lado (não é o aberto) — mostra as cores dele, sem nomes nem
 * destaque (os nomes ficam com o vagão aberto, que a câmera e os efeitos procuram pelo nome).
 */
export function SecaoMalha({ secao, rastreada = true, marcas: marcasFixas }: { secao: Secao; rastreada?: boolean; marcas?: Marcas }) {
  const passiva = marcasFixas !== undefined
  const layout = useMemo(() => layoutSecao(secao), [secao])
  const mats = useMemo(() => (rastreada ? criarMateriais(secao.acao) : criarMateriaisFora()), [secao.acao, rastreada])
  useEffect(() => () => todos(mats).forEach(m => m.dispose()), [mats])
  // Fileira sob a comporta: fora do escopo do report, no tom da estrutura e sem clique.
  const matsFora = useMemo(() => criarMateriaisFora(), [])
  useEffect(() => () => todos(matsFora).forEach(m => m.dispose()), [matsFora])
  const marcasAbertas = useMarcas()
  const marcas = marcasFixas ?? marcasAbertas
  const hover = useApp(s => s.hover)
  const selecionada = useApp(s => s.selecionada)
  const nav = useApp(s => s.nav)
  const secaoInteira = !passiva && nav.nivel === 'carro' && hover !== null && SECAO_DE[hover]?.id === secao.id
  const ativa = passiva || (rastreada && (nav.nivel !== 'secao' || nav.secaoId === secao.id))
  const raycast = ativa ? THREE.Mesh.prototype.raycast : semRaycast
  const reparadas = useMemo(() => rastreada && secao.acao === 'reparo'
    ? layout.filter(c => !foraDoReport(CHAPA_POR_ID[c.id]) && registro(marcas, c.id).status === 'concluida') : [], [rastreada, secao.acao, layout, marcas])

  return (
    <group name={passiva ? undefined : secao.id} position={secao.transform.pos} rotation={secao.transform.rot}
      userData={passiva ? {} : { secaoId: secao.id, mats }}>
      {layout.map(c => {
        const fora = foraDoReport(CHAPA_POR_ID[c.id])
        const st = rastreada && !fora ? registro(marcas, c.id).status : 'pendente'
        const destaque = !passiva && !fora && (rastreada && secaoInteira || (nav.nivel === 'secao' && (hover === c.id || selecionada === c.id)))
        return (
          <mesh key={c.id} name={passiva ? undefined : c.id} position={c.pos} geometry={geometria(c)}
            material={fora ? matsFora.pendente.normal : destaque ? mats[st].destaque : mats[st].normal}
            castShadow receiveShadow raycast={fora ? semRaycast : raycast} userData={passiva ? {} : { chapaId: c.id, secaoId: secao.id }} />
        )
      })}
      {secao.acao === 'reparo' && <Fixacoes celulas={reparadas} />}
    </group>
  )
}
