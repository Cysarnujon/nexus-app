# Projeto: Editor de Fluxogramas do Nexus Flow

Data: 2026-12-06

## Intenção
Transformar a ferramenta hoje chamada “Fluxograma / Tartaruga” em um editor gráfico de fluxogramas Android, integrado ao Ferramentas Flow. O editor deve combinar a facilidade de montagem por toque do Flowdia com a organização, biblioteca de formas e recursos de documentação do Lucidchart, sem copiar marcas, interfaces ou código proprietário.

## Estado atual auditado
- A branch-base escolhida é `codex/nexus-google-login-phase1`, que deriva de `main` e contém o Build #379 validado (Actions run 46602619194, commit 3f48b5b25841cc3719b709042c7d3574b2b4a74e, artefato Nexus-APK-debug).
- Em `src/data/productivityCatalog.ts`, “fluxograma” está registrado como `kind: 'framework'` e oferece apenas quatro campos de texto.
- `src/components/ProductivityTools.tsx` renderiza esse tipo através de `FrameworkStudioTool`, não de uma superfície de desenho.
- A branch antiga `integrar-ferramentas-flow` tem uma implementação WebView/HTML extensa, mas está divergente e atrasada em relação à base atual. Não será mesclada nem copiada sem revisão. Seu código será tratado apenas como referência de auditoria.
- O app já utiliza React Native/Expo, `react-native-webview`, SQLite via `getAppMeta/setAppMeta`, `expo-print` e `expo-sharing`.

## Objetivos
1. Editor mobile-first, em português e com tema claro do Nexus (fundo branco, texto preto, superfícies cinza-claro e bordas discretas).
2. Canvas vetorial escalável com pan e zoom por gestos, sem rasterizar as formas.
3. Formas de fluxograma: início/fim, processo, decisão, entrada/saída, documento, banco de dados, conector e anotação.
4. Criar, selecionar, mover, redimensionar, renomear e excluir formas.
5. Conectar formas por pontos de conexão, com setas e rótulos editáveis (ex.: Sim/Não).
6. Ferramentas de desfazer/refazer, grade/alinhamento, ajuste automático simples e modelos iniciais.
7. Salvamento automático local integrado ao banco de metadados do Nexus, com restauração após fechar/reabrir o app.
8. Exportar o diagrama em SVG e PDF; compartilhar por fluxo nativo Android.
9. Preservar os demais módulos, ferramentas e fluxos de navegação do Nexus.

## Fora do primeiro corte
- Colaboração em tempo real e sincronização multiusuário.
- Geração por IA e dependência de chave/API externa.
- Importação/exportação completa de Visio/BPMN.
- Bibliotecas avançadas de rede/UML, raias e documentos com múltiplas páginas.
Esses itens poderão ser fases futuras depois que o núcleo estiver estável.

## Abordagens consideradas
1. WebView local com SVG e ponte nativa: mantém o app Expo, permite gestos/canvas vetorial e integra persistência/compartilhamento nativos. **Escolhida** por menor risco de dependências e compatibilidade com a arquitetura atual.
2. Canvas inteiramente em React Native: integração nativa direta, mas exige implementar manualmente renderização, hit-testing, gestos e exportação; maior risco e esforço.
3. Incorporar a implementação da branch antiga: reaproveitamento aparente, mas a branch está 170 commits atrás de main e divergente; possui código monolítico HTML/JS, tema escuro e persistência/localização de estado que precisam de auditoria. Rejeitada como integração direta.

## Arquitetura proposta
- `FlowDiagramEditor.tsx`: componente React Native, WebView local e ponte de mensagens.
- `FlowDiagramDocument.ts`: documento HTML/CSS/JS estático, sem carregamento de scripts remotos, com SVG como superfície vetorial.
- `flowDiagramModel.js` + declaração TypeScript: validação, normalização, serialização e operações puras sobre nós/conexões.
- Chave SQLite `flow_diagrams_v1` através de `getAppMeta/setAppMeta`; dados versionados por documento, com migração defensiva.
- Mensagens da WebView: `ready`, `load`, `save`, `exportSvg`, `exportPdf`, `error`. O componente nativo valida mensagens e persiste antes de confirmar o salvamento.
- Exportação: SVG gerado pelo canvas; PDF criado pelo `expo-print` e compartilhado pelo `expo-sharing`.

## Critérios de aceitação
- A entrada “Fluxograma” abre o editor gráfico, não o formulário de quatro campos.
- Criar, editar, mover, redimensionar, conectar e excluir nós atualiza o modelo corretamente.
- Rótulos de saída Sim/Não permanecem associados às conexões.
- Undo/redo restaura o estado anterior sem corromper conexões.
- O salvamento persiste após desmontar e reabrir o componente.
- SVG e PDF são gerados sem depender de rede.
- O editor respeita a área segura Android e funciona em telas estreitas.
- TypeScript e build Android passam; as funcionalidades existentes permanecem intactas.
- Nenhum segredo de API é armazenado ou solicitado para funções essenciais.

## Decisões de implementação
- Trabalhar em branch isolada criada a partir do Build #379.
- Não fazer merge em `main` nem publicar release automaticamente.
- Commits pequenos por camada; acompanhar Actions após cada etapa de integração.
- Não declarar fase concluída sem logs/resultado de teste e build verificáveis.
