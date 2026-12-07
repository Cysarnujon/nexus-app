# Nexus Flow — implementação de recursos avançados

> **For implementation:** execute tarefa por tarefa, com testes primeiro, commits pequenos e verificação do GitHub Actions após cada ciclo.

**Goal:** acrescentar capacidades de edição avançada ao Nexus Flow sem substituir seu motor SVG/WebView ou quebrar documentos existentes.

**Architecture:** operações de documento ficam em módulos JavaScript puros e testáveis; a WebView fornece interação SVG; o wrapper Expo continua responsável por persistência, importação e compartilhamento. O estado de seleção fica separado do documento salvo, exceto operações geométricas e estruturais.

**Tech Stack:** React Native 0.88 / Expo 58, TypeScript, JavaScript puro, SVG, WebView, Node test runner.

**Spec:** docs/superpowers/specs/2026-12-06-nexus-flow-advanced-editor-design.md

## Global Constraints
- Preservar o schema atual versionado como 1.
- Preservar undo/redo, autosave, importação JSON, exportação SVG/PDF/PNG/JPG.
- Não adicionar dependência de runtime sem análise de peso e compatibilidade Android.
- Trabalhar em `feature/nexus-flowchart-v2`; manter PR #16 como draft.
- Não fazer merge nem publicar release.
- Considerar toque, mouse, zoom e telas pequenas.

## Review Focus
- Arrastar seleção múltipla mantém a distância relativa e grava somente um checkpoint.
- Copiar/colar remapeia IDs e conexões internas, sem conectar cópias ao original.
- Excluir seleção remove apenas arestas ligadas aos nós excluídos.
- Atalhos não disparam quando foco está em input, textarea ou select.
- Seleção por área não intercepta pan/pinch de duas mãos nem modo de conexão.

---

### Task 1: Operações puras de seleção e geometria

**Files:**
- Create: `src/flow/flowDiagramOperations.js`
- Create: `src/flow/flowDiagramOperations.d.ts`
- Modify: `tests/flowDiagramModel.test.cjs`

**Interfaces:**
- `alignNodes(nodes, ids, mode)` → array de nós com posições alinhadas.
- `distributeNodes(nodes, ids, axis)` → array de nós com espaçamento uniforme.
- `translateNodes(nodes, ids, dx, dy)` → array de nós movidos em conjunto.
- `cloneSelection(document, ids, offset, idFactory)` → documento com nós e arestas internas duplicados e IDs remapeados.

- [ ] Testar alinhamento nas seis direções.
- [ ] Testar distribuição horizontal/vertical com limites preservados.
- [ ] Testar movimento sem alterar nós não selecionados.
- [ ] Testar cópia com IDs novos e remapeamento das arestas internas.
- [ ] Testar seleção com IDs ausentes e conjunto vazio.
- [ ] Executar `npm run test:flow` e observar RED antes da implementação.
- [ ] Implementar operações mínimas e executar GREEN.
- [ ] Commitar operações puras e testes.

### Task 2: Interação multi-seleção na WebView

**Files:**
- Modify: `src/components/FlowDiagramDocument.ts`
- Modify: `src/components/FlowDiagramDocument.ts` (CSS e handlers SVG)

- [ ] Injetar as operações puras na WebView pelo padrão já usado em `createHistory.toString()`.
- [ ] Suportar Shift+toque/clique para alternar itens na seleção.
- [ ] Suportar seleção retangular por arraste no fundo do quadro, sem quebrar gesto de pan/pinch.
- [ ] Renderizar contorno de seleção e alças no elemento primário.
- [ ] Mover todos os nós selecionados preservando deslocamentos relativos.
- [ ] Garantir um único checkpoint por gesto.
- [ ] Atualizar inspetor para editar texto do item primário e excluir toda a seleção.
- [ ] Adicionar testes de regressão de handlers/estado e executar `npm run test:flow`.
- [ ] Commitar interação multi-seleção.

### Task 3: Alinhamento, distribuição e duplicação

**Files:**
- Modify: `src/components/FlowDiagramDocument.ts`
- Modify: `tests/flowDiagramModel.test.cjs`

- [ ] Acrescentar ações de alinhamento: esquerda, centro horizontal, direita, topo, centro vertical, base.
- [ ] Acrescentar distribuição horizontal e vertical para três ou mais itens.
- [ ] Acrescentar duplicar seleção com conexões internas remapeadas.
- [ ] Acrescentar copiar/colar local e botões acessíveis para telas touch.
- [ ] Fazer cada ação em lote criar somente um checkpoint.
- [ ] Executar testes completos do módulo e corrigir regressões.
- [ ] Commitar operações da barra de ferramentas.

### Task 4: Atalhos e acessibilidade

**Files:**
- Modify: `src/components/FlowDiagramDocument.ts`
- Modify: `tests/flowDiagramModel.test.cjs`

- [ ] Implementar Ctrl/Cmd+A, C, X, V, D, Z, Shift+Z, Delete/Backspace e setas.
- [ ] Ignorar atalhos quando o foco estiver em campos editáveis.
- [ ] Permitir Escape para limpar seleção/modos.
- [ ] Incluir dica de atalhos e foco visível.
- [ ] Testar filtros de teclado e limites de movimento.
- [ ] Commitar atalhos.

### Task 5: Verificação e entrega do ciclo

- [ ] Rodar `npm run test:flow`.
- [ ] Rodar o typecheck isolado usado pelo workflow.
- [ ] Verificar diff e compatibilidade do documento.
- [ ] Atualizar a PR #16 com resumo e critérios.
- [ ] Acompanhar Actions: testes, Expo Prebuild, bundle e Gradle.
- [ ] Se falhar, ler logs, corrigir causa e aguardar novo build.
- [ ] Extrair e verificar o APK quando o artefato for gerado.
- [ ] Manter PR draft e não fazer merge/release.
