# Matriz de Paridade — Editor Unificado Nativo

Fonte funcional: HTML original `Cysarnujon/teste:teste`. A matriz descreve o comportamento a reconstruir, não declara que já esteja implementado.

## Regras de status
- **Pendente:** ainda não implementado ou não testado.
- **Em implementação:** existe código, mas falta comprovar todos os comportamentos.
- **Validado:** passou por teste funcional no Android e comparação com o original.
- **Parcial:** apenas parte do comportamento foi entregue; deve permanecer explícito.

No início deste trabalho, todos os itens abaixo estão **PENDENTES** para a versão nativa.

## 1. Texto

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Área de Transferência | Copiar, recortar, colar, selecionar tudo, pincel de formatação | Seleção e operações funcionam com teclado Android |
| Fonte (65+) | Catálogo de fontes, fontes locais/importadas, galeria visual | Famílias, fallback e estilos são consistentes; fontes importadas persistem |
| Tamanho | Aumentar/diminuir e tamanhos exatos em pt | Tamanho aplicado à seleção e a texto novo |
| Texto+ | Sobrescrito, subscrito, caixa alta/baixa/capitalização/inverter, destaque, sombra, brilho, contorno, gradiente, limpar formatação | Estilos preservados ao salvar/reabrir e exportar |
| Cores | Cor de texto, fundo de bloco e marca-texto | Paleta equivalente e remoção de cor funcional |
| Parágrafo | Alinhamento, recuo, espaçamento 1.0/1.15/1.5/2.0, marcas, bordas | Aplicação por parágrafo e persistência |
| Estilos | Normal, H1-H4, citações, código inline e blocos por linguagem | Estrutura semântica preservada |
| Listas & Tarefas | Listas ordenadas, marcadores, multinível, checkbox e estados textuais | Itens podem ser editados e estados persistem |
| Assistente | Localizar/substituir e transformações inteligentes (tom profissional, resumo, lista e demais ações definidas no HTML) | Ações disponíveis e comportamento real documentado; não simular IA real sem provedor |

## 2. Blocos

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Blocos Dobráveis & Layout | Toggles/detalhes, colunas e estruturas de layout | Abrir/fechar, editar conteúdo e preservar ordem |
| Blocos Dinâmicos | Blocos interativos e elementos acionáveis | Ações funcionam após salvar e reabrir |
| Callouts (13) | Treze variações de caixas de destaque | Catálogo completo e estilos comparáveis |
| Databases | Kanban, tabela, calendário, timeline, galeria e lista | Criar/editar itens; operações de card e estrutura persistem |
| Props DB | Propriedades e metadados de database | Campos, valores e apresentação preservados |
| Embeds | Incorporação de conteúdo e mídia | Visualização, fallback offline e tratamento de links |

## 3. Inserir

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Tabelas | Criar tabela por dimensões; adicionar/remover linha e coluna; mesclar à direita; sombrear; excluir tabela | Edição celular funcional, inclusive seleção de célula |
| Mídia & Desenho | Imagem por galeria/URL, áudio via microfone, desenho/canvas | Permissões, anexos, reprodução e persistência testados |
| Ilustrações | Gráficos simples, WordArt/texto artístico e formas | Elementos editáveis e exportáveis |
| Páginas | Quebras/elementos de estrutura de página | Ordem e paginação coerentes |
| Eq & LaTeX | Inserção e edição de fórmulas renderizadas | Renderização local/offline e edição da expressão |
| Diagramas SVG | Mermaid/diagramas renderizados | Validar sintaxe, renderização, edição e fallback |
| Símbolos | Inserção de símbolos especiais | Inserção no cursor e persistência |

## 4. Conexões

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Conexões Entre Notas | Criar links internos `[[nota]]`, abrir/criar notas, incorporar nota | Resolução correta, inclusive título com aliases |
| Links Externos & Menções | Hiperlinks e menções | Abrir/editar/remover com segurança |
| Inteligência do Cofre | Backlinks, busca/consulta Dataview, grafo global | Resultados refletem o cofre; tocar nó abre nota correta |
| Metadados | Propriedades YAML e tags | Ler, editar e preservar metadados |
| Templates Rápidos | Modelos e notas rápidas/diárias/Zettelkasten | Geração consistente sem sobrescrever documentos |

## 5. Página

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Gerenciar | Exportação de documento e ações de gestão disponíveis no HTML | Arquivo válido, compartilhável e com conteúdo preservado |
| Temas | Temas claro/escuro e opções visuais | Aplicação consistente sem alterar conteúdo |
| Plano de Fundo & Bordas | Marca d'água, plano de fundo, bordas e modos de visualização | Aparência equivalente e persistência das preferências |
| Margens & Orientação | Margens, orientação retrato/paisagem e layouts | Dimensões e pré-visualização coerentes |
| Colunas da Página | Uma ou múltiplas colunas | Fluxo e edição estáveis |

## 6. Referências

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Estrutura Acadêmica | Sumário dinâmico, navegação por títulos, notas de rodapé | Âncoras corretas e atualização após edição |
| Referências | Inserção/gestão de citações e referências disponíveis no HTML | Dados e formatação persistem |
| Campos de Mesclagem | Campos dinâmicos de mala direta | Substituição por dados de teste |
| Prévia & Envelope | Pré-visualização e recursos de mala direta associados | Prévia fiel e exportação testada |

## 7. Revisão

| Grupo original | Comportamentos que a versão nativa deve oferecer | Aceite |
|---|---|---|
| Controle & Fala | Controle de alterações, aceitar/rejeitar alterações, leitura em voz alta | Histórico de alterações e voz testados em Android |
| Modos & Guias | Modo de leitura, modo fonte/código, régua, marcas e guias presentes no HTML | Alternância sem perda de conteúdo |
| Zoom | Zoom do documento e comportamento de visualização | Escala sem quebrar edição ou layout |

## 8. Recursos transversais obrigatórios

- Cofre de múltiplas notas: criar, renomear, abrir, excluir, alternar e manter nota ativa.
- Salvamento: título, conteúdo rico, estado de checkboxes e data de atualização.
- Busca de ferramentas: pesquisar ações por nome, grupo e aba.
- Barra contextual: responder à seleção de texto, tabela e imagem.
- Toolbar: modo de caixas/selects e modo de botões, com faixa mestre e abas.
- Teclado: rolagem, reposicionamento da barra e fechamento do teclado sem cobrir o cursor.
- Seleção: selecionar texto, preservar cursor e aplicar comandos no trecho correto.
- Undo/redo e modo de código/fonte.
- Estatísticas do documento.
- Navegação por títulos.
- Exportação e compartilhamento.

## 9. Modelo de dados e compatibilidade

O HTML atual armazena um array de notas com pelo menos:
- `id`: string
- `title`: string
- `content`: string (HTML rico ou texto no modo fonte)
- `updatedAt`: timestamp numérico

A versão nativa deverá preservar campos desconhecidos e o conteúdo HTML original durante importação/exportação. Não converter silenciosamente HTML para texto simples. Definir versão de esquema, sanitização, anexos binários e estratégia para imagens em data URI antes de migração real.

## 10. Testes de paridade obrigatórios

1. Criar, editar, renomear, alternar e excluir notas.
2. Digitar com teclado Android; selecionar texto no início/meio/fim e aplicar cada tipo de formatação.
3. Testar tabelas: linha, coluna, mesclagem, sombreamento e exclusão.
4. Inserir imagem local e URL; fechar/reabrir e verificar mídia.
5. Inserir/editar fórmulas, diagramas, áudio, desenho e vídeo.
6. Testar links internos, backlinks, tags, consultas e grafo.
7. Testar Kanban: adicionar, mover e excluir cards.
8. Testar modo fonte, desfazer/refazer, localizar/substituir e controle de alterações.
9. Exportar e reimportar documento sem perda.
10. Fechar o editor e o APK, reabrir e verificar persistência.
11. Repetir em dimensões de tela do Redmi Note 9S, com teclado aberto e fechado.
12. Executar TypeScript, testes automatizados e build Android.

## 11. Critério para substituir a WebView

A versão nativa só poderá ser considerada candidata à substituição após:
- todos os recursos aplicáveis com status Validado;
- nenhum item essencial removido ou reduzido;
- comparação visual das sete abas e dos painéis;
- teste de regressão do Nexus;
- backup e migração de ida/volta aprovados;
- aprovação explícita do usuário.

Até lá, a WebView permanece preservada como versão funcional de referência.
