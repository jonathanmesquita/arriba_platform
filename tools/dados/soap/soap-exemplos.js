/* Exemplos do "Mensagens SOAP": tudo FICTÍCIO (nome de serviço, contrato, valor, token). O host usa o domínio
 * reservado `.invalid`, que nunca resolve — então nem por engano um exemplo chega a um servidor de verdade.
 * As respostas de exemplo vêm do próprio serviço simulado (soap-logica.js), não de texto copiado de lugar nenhum. */
import { NS_SERVICO, TOKEN_EXEMPLO, URL_SERVICO, acaoEfetiva, montarEnvelope, responder } from "./soap-logica.js";

/** Formulário preenchido: consulta das parcelas do contrato fictício CT-1001. */
export function configExemplo(versao = "1.1") {
  return {
    url: URL_SERVICO,
    versao,
    operacao: "ConsultarParcelas",
    espaco: NS_SERVICO,
    acao: "",
    parametros: [
      { nome: "codigoContrato", tipo: "string", valor: "CT-1001" },
      { nome: "situacao", tipo: "string", valor: "aberta" }
    ],
    cabecalho: { usar: false, nome: "Autenticacao", itens: [{ nome: "Token", valor: TOKEN_EXEMPLO }] }
  };
}

/** Roda a configuração no serviço simulado, como a tela faz ao clicar em "Enviar". */
export function enviarAoSimulado(config, corpo = montarEnvelope(config)) {
  return responder({
    contentType: config.versao === "1.2" ? "application/soap+xml; charset=utf-8" : "text/xml; charset=utf-8",
    soapAction: acaoEfetiva(config),
    corpo
  });
}

export const respostaDeSucesso = (versao = "1.1") => enviarAoSimulado(configExemplo(versao)).corpo;

export function respostaDeFalha(versao = "1.1") {
  const config = configExemplo(versao);
  config.parametros[0].valor = "CT-9999"; // contrato que não existe
  return enviarAoSimulado(config).corpo;
}

/** Um envelope de outro "serviço" (também fictício), para mostrar atributos, CDATA, entidades e xsi:nil. */
export const respostaComAtributos = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <soap:Header>
    <Sessao xmlns="http://exemplo.arriba.invalid/sessao" soap:mustUnderstand="0">
      <Id>sessao-0001</Id>
    </Sessao>
  </soap:Header>
  <soap:Body>
    <ObterResumoResponse xmlns="http://exemplo.arriba.invalid/resumo">
      <ObterResumoResult>
        <Titulo>Resumo &amp; observações</Titulo>
        <Observacao><![CDATA[Texto com <marcas> e & soltos, sem escapar.]]></Observacao>
        <Responsavel xsi:nil="true" />
        <Itens>
          <Item codigo="A1"><Descricao>Primeiro item</Descricao><Quantidade>2</Quantidade></Item>
          <Item codigo="B7"><Descricao>Segundo item</Descricao><Quantidade>5</Quantidade></Item>
        </Itens>
      </ObterResumoResult>
    </ObterResumoResponse>
  </soap:Body>
</soap:Envelope>`;
