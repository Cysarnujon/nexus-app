# Auditoria inicial do HTML — Editor Unificado

Fonte de referência: repositório `Cysarnujon/teste`, arquivo `teste` (HTML original), obtido em 2026-12-02.

## Medidas estáticas iniciais
- Tamanho do HTML: 99.736 caracteres.
- Foram encontrados 219 nomes distintos em declarações de funções/constantes com padrão de função na varredura estática.
- Foram encontrados 37 elementos `<button>` literais no HTML. Esse número não representa o total de controles: há controles criados dinamicamente por JavaScript e elementos clicáveis de outros tipos.
- Esses números são inventário inicial por busca textual, não uma auditoria dinâmica de todos os caminhos de execução.

## Áreas funcionais identificadas
As sete áreas declaradas para o editor são Texto, Blocos, Inserir, Conexões, Página, Referências e Revisão. A reconstrução nativa deve mapear o conteúdo real de cada faixa funcional e seus estados, não apenas renderizar sete abas vazias.

## Capacidades identificadas na varredura de funções
- Cofre de múltiplas notas: inicialização, gravação, criação, exclusão, navegação e lista de notas.
- Edição: seleção/restauração de seleção, comandos de edição, inserção de HTML/texto, formatação e transformação de seleção.
- Interface contextual: barra contextual, atualização de posição da toolbar, subpainéis e abas funcionais.
- Fontes e aparência: fontes locais, galeria de fontes, tamanho exato, zoom, tema, marca d'água e layouts.
- Conteúdo rico: imagens, áudio/gravação, fórmulas LaTeX, diagramas Mermaid, Kanban, tabelas, colunas, gráficos simples, vídeo e desenhos.
- Conexões e conhecimento: wikilinks, tags, backlinks, incorporação de notas, Dataview, grafo e referências.
- Documento e página: exportação, navegação por títulos, informações do documento, sumário, notas de rodapé, mala direta, bloqueio de página e layout.
- Revisão e produtividade: localizar/substituir, controle de alterações, leitura em voz alta, modo fonte, comando/pesquisa e nota diária/Zettelkasten.
- Ferramentas auxiliares: copiar/recortar/colar, pincel de formatação, marcas de parágrafo e busca de comandos.

## Riscos técnicos a validar antes da paridade
- A edição original usa DOM contenteditable e comandos baseados em seleção/range; não há equivalência direta simples em React Native.
- Alguns recursos usam APIs do navegador, permissões de mídia, FileReader, downloads ou elementos HTML/SVG; precisam de substitutos nativos ou uma decisão explícita de escopo.
- KaTeX, Mermaid e famílias de fontes são carregados por CDN no HTML original; a versão nativa precisa definir renderização e disponibilidade offline.
- O formato de documento precisa preservar HTML rico e metadados sem perda durante importação/exportação.
- A implementação nativa deve ter testes específicos para Android e teclado virtual, seleção de texto, gestos, rolagem e persistência.

## Próximo passo técnico
Construir uma matriz recurso a recurso: controle original -> comportamento esperado -> componente nativo -> formato persistido -> teste de aceitação. Não marcar um recurso como concluído apenas porque sua aba ou botão foi desenhado.
