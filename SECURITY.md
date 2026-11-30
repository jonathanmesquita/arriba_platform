# Política de segurança

> **In short (EN):** this is a study project. To report a vulnerability, use GitHub's private
> reporting (Security tab → *Report a vulnerability*) and **do not** put details in a public
> issue. There is no bounty. I answer within a few days; only the `main` branch is supported.

## O que é este repositório, para saber o que está no escopo

**Arriba Platform** é um protótipo de estudos. O que está no ar é um **site estático** (Vercel):
as ferramentas rodam no navegador e processam arquivos na máquina de quem usa, sem enviá-los a
servidor. Por isso a superfície é pequena — mas há pontos que merecem relato:

- **No escopo**
  - Script injetado nas páginas do site (XSS), inclusive por dado de terceiro que a tela exibe
    (resposta de DNS, de API pública, conteúdo de arquivo).
  - A moldura isolada do **Editor Web** (`sandbox` sem `allow-same-origin`): qualquer jeito de o
    código de quem usa o editor alcançar a página, o `localStorage` ou outra origem.
  - Segredo, chave ou dado real que tenha entrado no repositório ou no histórico.
  - Falha nos cabeçalhos de segurança de `vercel.json` ou na verificação de integridade (SRI) das
    bibliotecas de CDN.
  - Vulnerabilidade nos dois apps de `apps/` (`arriba-chat-ia` e `comunicados`), **mesmo não
    estando implantados**: o código está público.
- **Fora do escopo**
  - A **Arriba API**, que mora em outro repositório, é privada e fica no Render. Se achar algo nela
    pelo site, relate aqui do mesmo jeito; eu encaminho.
  - Ataques de negação de serviço, varredura automatizada em volume, engenharia social e problemas
    em serviços de terceiros (Vercel, Cloudflare, CDNs, provedores de IA).
  - Achados que dependem de acesso físico, de navegador desatualizado ou de extensão maliciosa.

## Como relatar

1. Abra a aba **Security** do repositório e use **Report a vulnerability** (relato privado do
   GitHub). Descreva o que viu, como reproduzir e o impacto que você imagina.
2. Se o botão não aparecer, abra uma *issue* pedindo um contato privado — **sem detalhes técnicos
   nela** — e eu respondo por outro canal.

Não teste em dados de terceiros nem tente acessar a API privada além do necessário para
demonstrar o problema. Não há recompensa financeira; o crédito, se você quiser, vai no registro da
correção.

## O que esperar

| Etapa | Prazo-alvo |
|---|---|
| Confirmo o recebimento | até 5 dias |
| Aviso se é um problema real e o tamanho dele | até 15 dias |
| Corrijo, ou explico por que não | conforme a gravidade; o que expõe segredo ou executa código vem primeiro |

É um projeto pessoal de estudos, então são prazos de boa-fé, não de contrato.

## Versões cobertas

Só a **`main`**, que é o que a Vercel publica. Não há versões antigas mantidas.

## O que já está feito (e o que não está)

- Cabeçalhos de segurança em `vercel.json`: `nosniff`, `Referrer-Policy`, `Permissions-Policy`,
  HSTS, `X-Frame-Options` e uma CSP **mínima** (`base-uri`, `frame-ancestors`).
- **Ainda não há CSP que barre script injetado** (`script-src`): 25 páginas têm `<script>` dentro
  do HTML, e a moldura do Editor Web herda a CSP da página. O plano está em `tasks/backlog.md`.
- Toda biblioteca de CDN tem versão exata e hash SRI. O Dependabot **não** cobre CDN: essas
  atualizações são manuais.
- Resposta de DNS e de API entra na tela por `textContent`, nunca `innerHTML`.
- Nenhum segredo no repositório: chaves de IA digitadas por quem usa ficam no navegador dela, e as
  da API ficam no servidor. Os apps guardam credencial cifrada (AES-256-GCM).
- Os dois apps **limitam as tentativas de login**: 5 falhas seguidas na mesma conta (por IP + e-mail) ou 20
  falhas de um mesmo IP, em 15 minutos, e o login passa a responder 429 com `Retry-After`. O contador é
  **memória do processo**: vale para uma instância só, e um ataque distribuído por muitos IPs passa por ele.
- Dependências de `scripts/` e de `apps/` e as ações do CI são acompanhadas pelo Dependabot
  (`.github/dependabot.yml`).
