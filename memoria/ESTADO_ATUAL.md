# Estado Atual — Nexus App

- Repositório: Cysarnujon/nexus-app
- Branch principal: main
- Último SHA observado: 817f6a3cd552e298e4fc405b9343992a83c12658
- Último CI observado: Build Nexus APK, run 47717192339 — FAILURE
- Atualização: 2026-12-08

## Objetivo
Aplicativo Nexus modular, com navegação e ferramentas integradas. O módulo Ferramentas Flow deve ser independente dentro do app, com fluxograma visual inspirado em Flowdia/Lucidchart, sem remover funcionalidades existentes.

## Estado confirmado no repositório
- Aplicação Expo/React Native com App.tsx e componentes em src/components.
- Banco local em src/database/db.ts, editor em src/editor e módulos nativos para mídia/Jellyfin.
- App.tsx exibe referência textual a Ferramentas Flow no menu.
- A árvore atual de main não contém src/flow, FlowDiagramDocument.ts nem testes de Flow, embora o workflow tente executá-los.
- package.json não declara script test:flow.
- CI run 47717192339 falhou na etapa npm run test:flow com “Missing script: test:flow”. A etapa TypeScript seguinte também referencia arquivos ausentes.
- Não foi validada a existência de um módulo de fluxograma funcional no commit observado.

## Restrições
- Preservar login, persistência, banco, backups, navegação, módulos existentes e integração de mídia.
- Não trocar serviços pagos nem introduzir credenciais sem autorização.
- Não declarar Flow funcional só porque o item aparece no menu.

## Última validação
| SHA | Resultado |
|---|---|
| 817f6a3cd552e298e4fc405b9343992a83c12658 | Build Nexus APK run 47717192339 falhou: script test:flow ausente |

## Próxima ação
Corrigir o workflow para validar o código que realmente existe sem mascarar a ausência do módulo Flow; depois implementar o módulo Flow real com testes próprios, mantendo a navegação e dados atuais.
