# Nexus Flow — editor avançado (design)

## Intenção
Evoluir o Nexus Flow para um editor de diagramas mais completo, mantendo a experiência leve no Android e preservando os documentos já salvos. A implementação continua baseada no SVG/HTML dentro da WebView e no wrapper React Native nativo.

## Objetivos
- Selecionar uma ou várias formas, inclusive por área de seleção.
- Mover, redimensionar, duplicar, copiar, colar e excluir seleções sem quebrar conexões.
- Alinhar e distribuir formas com resultados previsíveis.
- Oferecer atalhos de teclado sem interferir quando o usuário estiver digitando em campos.
- Evoluir conectores, pontos de ancoragem, grupos, raias e tipos avançados de diagramas em ciclos incrementais.
- Manter importação/exportação, autosave, undo/redo e compatibilidade com schemaVersion 1.

## Não objetivos
- Substituir o editor por React Flow, GoJS ou outro motor externo.
- Exigir internet, login, conta ou serviço remoto para editar diagramas.
- Alterar o formato de backup existente sem migração versionada.
- Fazer merge da PR ou publicar release automaticamente.

## Abordagens consideradas
1. Migrar para React Flow: oferece seleção e conectores prontos, mas exige reescrever o editor, adaptar persistência/exportação e validar dependências nativas; risco alto para os diagramas existentes.
2. Adotar um motor externo de diagramas: reduz trabalho em recursos avançados, porém adiciona dependência, peso e possíveis limitações de licença/integração.
3. Evoluir o motor SVG atual: reutiliza o modelo, WebView e exportação já existentes, permite portar padrões comprovados e tem menor risco de regressão. **Escolhida** por compatibilidade e menor custo de migração.

## Decisões de implementação
- Preservar SVG e WebView.
- Extrair operações puras para módulos JavaScript testáveis em Node.
- Persistir IDs estáveis; cópia/duplicação deve gerar IDs novos e remapear conexões internas.
- Cada ação em lote gera um único checkpoint de undo/redo.
- Seleção múltipla será representada por um conjunto de IDs, com um ID primário para o inspetor e redimensionamento.
- Gestos devem respeitar zoom e funcionar com mouse, toque e caneta quando suportado.
- Recursos grandes (raias/BPMN) entram após seleção múltipla e operações geométricas estarem estáveis.

## Ciclos planejados
1. Seleção múltipla, seleção por área, movimentação conjunta, alinhamento, distribuição, duplicar/copiar/colar e atalhos.
2. Conectores com ancoragens configuráveis, edição de estilo/rota e proteção contra conexões inválidas.
3. Grupos, bloqueio, camadas e raias/swimlanes.
4. Bibliotecas de elementos e modelos para BPMN, UML, arquitetura, dados e processos.
5. Melhorias de navegação, performance, acessibilidade, validação e apresentação.

## Restrições
- Android e WebView, com aparelho de recursos modestos como alvo de desempenho.
- Sem dependências pesadas sem justificativa.
- Preservar funcionalidades e documentos atuais.
- Build Android via GitHub Actions; validar testes antes de cada build.
- A validação física em aparelho permanece necessária antes de declarar experiência móvel totalmente validada.

## Critérios de aceitação
- Todas as operações novas possuem testes unitários.
- Uma ação em lote pode ser desfeita/refeita em um passo.
- Importação e exportação atuais continuam funcionando.
- A suíte do módulo Flow passa.
- Expo Prebuild, bundle e Gradle Android passam no Actions.
- PR permanece draft até revisão/validação; não fazer merge nem release.
