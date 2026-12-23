<p align="center">
  <img src="public/favicon.svg" width="88" alt="" />
</p>

<h1 align="center">Reparo do Vagão</h1>

<p align="center">
  Acompanhamento do reparo das chapas de desgaste de dois vagões: report, modelo 3D e timeline.
</p>

> [!IMPORTANT]
> **Projeto educativo e de teste.** Nomes, quantidades, datas, planos e resultados são
> **ilustrativos e não verificados**. O projeto não representa dados oficiais e não tem vínculo
> com nenhuma empresa. O modelo 3D é aproximado e **não serve para fabricação nem para
> decisões de manutenção**.

## Páginas

| Página | Endereço | O que mostra |
|---|---|---|
| **Report** (inicial) | `#/vagao-02/report` | Situação, avanço por fase, curva S, mapa de chapas e evolução diária com desvios |
| **3D** | `#/vagao-02/modelo` | Os vagões em 3D: escolha no topo, abra uma seção e marque as chapas |
| **Timeline** | `#/timeline` | Fase 01 (contingência) e marcos de cada vagão, só para leitura |

No Report, o PDF (A4 paisagem) e o CSV ficam na barra à esquerda.

## Como o report calcula

- O **real** vem da data de conclusão de cada chapa.
- O **previsto** sai do cronograma ([`src/dados/cronograma.ts`](src/dados/cronograma.ts)): cada fase
  divide as suas chapas pelos dias úteis (sem sábado, domingo, 24, 25 e 31/12 e 01/01). O número de
  um dia pode ser digitado na tabela (em qualquer data): ele sai do total e o que sobra é repartido
  nos demais dias do cronograma, que continua terminando no mesmo dia. O card "Previsto", o desvio e
  a linha de base da curva S usam esse mesmo previsto.
- Chapas concluídas antes do início contam como partida no previsto e no real.
- A fileira do fundo que fica sob a comporta está fora do escopo.

## Meta, inversão das máquinas e registro

O cronograma publicado é a linha de base; só o previsto digitado na tabela o redistribui. A meta é de 12 chapas por dia útil no vagão
que está em reparo; o realizado e a projeção de cada pacote saem das chapas marcadas. Quando as
máquinas se invertem, acrescente uma linha em `TURNOS`, em `src/dados/cronograma.ts` (e, para mudar
a meta, `META`).

A página **Chapas por dia** lista, para os dois vagões, as chapas reparadas em cada dia e o que
houve (emergências etc.). Quem atualiza no dia seguinte escolhe **Ontem** (ou outro dia) no seletor
"Chapas marcadas entram em", e as chapas marcadas no 3D recebem essa data. Na tabela, "Mudar a
data" move todas as chapas de uma linha de uma vez.

## Dados

Os dados ficam numa planilha Google; a instalação está em [`planilha/README.md`](planilha/README.md).
**A escrita é aberta, sem login:** quem tem o endereço altera os dados (a planilha guarda o
histórico de versões). O navegador mantém uma cópia e reenvia o que ficou pendente sem rede. O
endereço da planilha está em `src/app/planilha.ts`; para trabalhar sem gravar nela, crie um
`.env.local` com `VITE_SHEETS_URL=` (vazio).

## Rodando

Requer **Node 20.19+ ou 22.12+**.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Comando | O que faz |
|---|---|
| `npm test` | Testes (Vitest) |
| `npm run lint` | Lint (oxlint) |
| `npm run build` | Checagem de tipos e build em `dist/` |

A cada push na `main`, [o workflow](.github/workflows/pages.yml) testa e publica no GitHub Pages.

## Organização

```
src/
├── app/        estado (Zustand) e cliente da planilha
├── dominio/    regras puras: avanço, dados e fila, chapas, progresso
├── dados/      cronograma, seções, layout das chapas e estrutura do vagão
├── cena/       cena 3D
└── ui/         report, timeline, barra lateral e ficha da chapa
planilha/       script do Google Sheets
```

Cada seção do vagão é uma matriz de modelos de chapa. O ID segue
`<SEÇÃO>[-<SUB>]-L<linha>-C<coluna>`, por exemplo `FUNDO-02-L4-C11`.

## Licença e uso

Material para fins educativos. Os dados são ilustrativos e não verificados. Não use este projeto
como fonte para decisões reais de engenharia, manutenção ou segurança.
