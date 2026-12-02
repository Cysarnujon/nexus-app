# Editor Unificado Nativo — plano de paridade

## Objetivo
Construir uma implementação React Native nativa do Editor Unificado em paralelo à versão HTML/WebView. A versão atual não será removida, substituída nem terá seus dados migrados/destruídos durante esta etapa.

## Referência obrigatória
A implementação deve seguir o HTML original empacotado em `src/editor/UnifiedEditorHtml.ts`, preservando a organização visual, os nomes e a ordem das sete áreas:
1. Texto
2. Blocos
3. Inserir
4. Conexões
5. Página
6. Referências
7. Revisão

A auditoria de paridade deve consultar também os controles e ações reais do HTML, não apenas os nomes das abas.

## Arquitetura proposta
- React Native para navegação, painéis, barras, menus, gestos e controles.
- Modelo de documento independente da interface, com serialização versionada.
- SQLite do Nexus como persistência primária, usando tabela isolada do editor.
- Renderização nativa de texto rico e blocos; não usar WebView como fallback oculto para declarar a versão nativa concluída.
- Recursos externos (fórmulas, diagramas, imagens e anexos) devem ter implementação nativa ou componente compatível documentado, com paridade verificada.
- A versão WebView permanece disponível para comparação e recuperação.

## Regras de preservação
- Não editar nem remover a versão WebView nesta branch.
- Não alterar o editor nativo existente do Nexus.
- Não modificar a branch main.
- Não fazer merge automaticamente.
- Não sobrescrever dados; importação/migração só após backup e teste de ida/volta.
- Recursos não implementados devem ser listados como pendentes, nunca apresentados como concluídos.

## Critérios de aceite
- Inventário de cada botão, menu, painel, ação e estado do HTML original.
- Matriz de paridade com status: implementado, parcial, pendente e não aplicável.
- Comparação visual das sete abas em dimensões Android.
- Testes funcionais para edição, seleção, formatação, blocos, tabelas, imagens, código, fórmulas, diagramas, links, tags, referências, revisão e navegação.
- Testes de persistência após fechar/reabrir editor e aplicativo.
- Teste de exportação/importação e compatibilidade do formato.
- TypeScript, testes automatizados e build Android aprovados.
- Nenhuma regressão nos demais módulos do Nexus.

## Etapas
1. Auditar e inventariar o HTML original e seu modelo de dados.
2. Definir o modelo de documento nativo e o mapeamento de cada recurso.
3. Implementar a estrutura visual e navegação nativas.
4. Implementar os recursos por grupos, com testes de paridade.
5. Integrar e validar SQLite, preservando snapshots e dados atuais.
6. Executar auditoria visual, funcional e build Android.
7. Entregar APK de teste sem substituir a versão estável.

## Estado inicial
Planejamento registrado nesta branch. Nenhum recurso da versão atual foi removido ou substituído. A implementação nativa ainda não está concluída.
