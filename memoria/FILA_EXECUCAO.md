# Fila de Execução — Nexus App

## NA-001 — Corrigir CI quebrado sem mascarar lacunas
- Estado: PENDENTE
- Evidência: Actions run 47717192339 falhou porque package.json não possui test:flow; workflow referencia src/components/FlowDiagramDocument.ts e src/flow/flowDiagramModel.d.ts, ausentes na árvore main.
- Critério: workflow executa validações reais dos arquivos existentes, sem testes fictícios; build APK passa.
- Não remover silenciosamente a necessidade do módulo Flow.

## NA-002 — Implementar Ferramentas Flow funcional
- Estado: PENDENTE
- Requisito: módulo independente dentro de Ferramentas Flow; editor de fluxogramas com nós, conexões, edição, movimentação, zoom, salvamento e reabertura.
- Comparar soluções e bibliotecas existentes, validar licenças e compatibilidade Expo/React Native.
- Critério: criar, editar, salvar e reabrir fluxogramas no app; testes do modelo e build APK aprovados.

## NA-003 — Auditoria de regressão
- Estado: PENDENTE
- Verificar login, sessão, banco, backup/restauração, navegação e módulos principais.
- Critério: testes automatizados e build; registrar limitações que exigem teste no Android real.

## Regra
Atualizar esta fila após cada marco; não marcar concluído sem evidência de testes e Actions do SHA exato.
