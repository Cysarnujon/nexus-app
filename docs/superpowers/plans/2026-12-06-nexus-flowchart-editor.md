# Plano de implementação — Nexus Flowchart Editor

Data: 2026-12-06
Base: `codex/nexus-google-login-phase1`
Branch de trabalho: `feature/nexus-flowchart-editor`

## Interfaces
- Modelo persistido: `{ schemaVersion: 1, documents: FlowDocument[] }`.
- `FlowDocument`: `id`, `title`, `updatedAt`, `nodes`, `edges`.
- `FlowNode`: `id`, `type`, `x`, `y`, `width`, `height`, `text`, `style?`.
- `FlowEdge`: `id`, `from`, `to`, `fromPort`, `toPort`, `label?`.
- Mensagens WebView: objetos JSON com `type` e `payload`; ignorar payload inválido e mensagens desconhecidas.
- Persistência nativa: chave `flow_diagrams_v1` usando `getAppMeta/setAppMeta`.

## Fase 1 — Modelo e testes
1. Criar `src/flow/flowDiagramModel.js` com `createEmptyDocument`, `normalizeDocument`, `addNode`, `updateNode`, `removeNode`, `addEdge`, `removeEdge`, `serializeDocument`.
2. Criar `src/flow/flowDiagramModel.d.ts` com os tipos exportados para TypeScript.
3. Criar testes Node nativos em `tests/flowDiagramModel.test.cjs` para: documento vazio, normalização de dados corrompidos, criação/edição/exclusão de nós, exclusão em cascata de conexões e rejeição de conexões inválidas.
4. Adicionar script `test:flow` ao package.json com `node --test tests/flowDiagramModel.test.cjs`.
5. Executar testes antes e depois da implementação; corrigir até todos passarem.

## Fase 2 — Editor visual local
1. Criar `src/components/FlowDiagramDocument.ts` com HTML/CSS/JS local e sem recursos remotos.
2. Renderizar o canvas como SVG; implementar biblioteca lateral/menus compactos de formas e barra superior adequada a celular.
3. Implementar criação e seleção de nós; edição de texto; movimento por toque; redimensionamento com alças.
4. Implementar modo conectar com portas, setas e rótulos nas arestas.
5. Implementar zoom/pan, grade opcional, seleção visual, desfazer/refazer e layout vertical simples.
6. Implementar modelos de atendimento, rotina e decisão de problema.
7. Implementar estado inicial vazio e mostrar instrução útil quando não houver formas.

## Fase 3 — Integração Nexus
1. Criar `src/components/FlowDiagramEditor.tsx` como wrapper React Native/WebView.
2. Carregar e salvar documentos pela chave SQLite `flow_diagrams_v1`.
3. Validar mensagens da WebView; salvar alterações com debounce e confirmação de persistência.
4. Tratar carregamento, erro, restauração e retorno do Android sem perder alterações.
5. Adicionar o tipo `flow_editor` ao catálogo e registrar “Fluxograma” com esse tipo.
6. Renderizar `FlowDiagramEditor` no `ProductivityToolRunner`, mantendo todas as outras rotas existentes.

## Fase 4 — Exportação e compartilhamento
1. Gerar SVG autônomo com dimensões calculadas pelo conteúdo e textos escapados.
2. Enviar SVG validado ao wrapper nativo.
3. Gerar PDF com `expo-print`, salvar temporariamente e compartilhar com `expo-sharing`.
4. Implementar exportação/backup JSON do documento para recuperação futura.
5. Cobrir caracteres especiais, canvas vazio e nomes de arquivo inválidos.

## Fase 5 — Verificação
1. Executar `npm run test:flow`.
2. Executar `npx tsc --noEmit` e corrigir erros.
3. Conferir diff contra a branch-base e confirmar que nenhuma outra ferramenta foi removida.
4. Atualizar o workflow para também executar em push da branch de trabalho, sem alterar o comportamento de main/master.
5. Acompanhar GitHub Actions; inspecionar jobs, logs e artefato APK.
6. Corrigir falhas e repetir testes/build até sucesso.
7. Realizar revisão final de segurança, persistência, gestos, exportação e regressões.
8. Manter o trabalho em branch; não mesclar nem publicar sem autorização específica.

## Revisão de riscos
- Gestos WebView: separar toque em forma de pan do canvas e evitar scroll da página ao arrastar.
- Estado e perda de dados: persistência no lado nativo, versão do schema, debounce e flush no ciclo de saída.
- SVG/XSS: escapar todo texto do usuário e não executar HTML vindo do documento.
- Performance: renderizar apenas nós/conexões do documento ativo; limitar histórico de undo.
- Android: respeitar safe areas, teclado e navegação por botão voltar.
