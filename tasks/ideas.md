# 💡 Ideias

Sem compromisso e sem formato rígido. Promover para `backlog.md` quando virar trabalho.

- Modo "comparar bancos" no validador CNAB: ler dois arquivos e mostrar as diferenças campo
  a campo, em vez de validar um por vez.
- Exportar a conferência do validador de CSV como relatório `.md` para anexar em chamado.
- Reaproveitar o motor de arquivo posicional para outros layouts de retorno bancário.
- Trilha de aprendizado de JavaScript no mesmo molde da trilha de SQL (mesmo motor de
  gamificação, sandbox no `iframe` do editor web).
- Medir, no app de chat, quanto a base de conhecimento muda a resposta: rodar as mesmas
  perguntas com e sem contexto e comparar lado a lado.
- Bot de WhatsApp com resposta automática integrada ao dashboard. Atenção: o Baileys não é
  oficial (imita o WhatsApp Web), vai contra os termos do WhatsApp e o número pode ser
  banido. Para resposta automática, o caminho oficial é a API do WhatsApp Business.
- Microsserviço com a gem BRCobranca (Ruby) para CNAB 240 e boleto em PDF. O CNAB 400 já
  existe em JavaScript; Ruby só se pagaria no que o motor atual não cobre.
- Mascote com 9 estados emocionais. O sapo pixelado atual é laranja e já tem estados; o
  pedido original fala em sapo verde — conferir com a paleta antes.
- Hero em pixel art com personagem correndo pela tela.
- Layout de arquivo: **importar a planilha `.xlsx`** do modelo para criar o projeto (hoje só `.json`) — exige o leitor do
  SheetJS, que é a parte da biblioteca com aviso público (ver o item do SheetJS no backlog).
- Layout de arquivo: conferir **header e trailer** de verdade (contagem de registros e soma de valores do rodapé contra
  o arquivo), em vez de só poder ignorá-los.
- Layout de arquivo: conferir **relacionamento entre arquivos** (todo `ID_CONTRATO` de Títulos existe em Contratos) lendo
  dois arquivos de uma vez.
- Mensagens SOAP: **importar um WSDL colado** (operações, parâmetros e tipos) para montar a requisição sem digitar, e aceitar parâmetros
  **complexos** (elementos aninhados e listas), que hoje só existem como parâmetro simples de tipo XSD.
- Mensagens SOAP: exportar a requisição montada como `curl` e como coleção para cliente de API, para quem vai testar um serviço de verdade com dado de teste.
