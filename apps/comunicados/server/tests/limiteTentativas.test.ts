/* Limite de tentativas de login.

   Duas camadas: o contador (LimiteTentativas, com relógio injetado, sem
   esperar nada) e o guarda de login montado num Express de verdade, para
   provar o que o cliente vê: 429, Retry-After, e que o bloqueio não
   depende de o e-mail existir. O banco não entra: o handler de teste só
   diz se a senha "certa" foi usada. */

import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express, { type Request } from "express";
import { LimiteTentativas, criarGuardaDeLogin, type OpcoesGuarda } from "../src/auth/limiteTentativas.js";
import { middlewareDeErro } from "../src/http/errors.js";

const MINUTO = 60_000;

describe("contador de falhas", () => {
  test("libera até a falha anterior ao máximo e bloqueia na de número `max`", () => {
    const limite = new LimiteTentativas({ max: 3, janelaMs: 15 * MINUTO });
    for (let i = 0; i < 2; i += 1) {
      limite.registrarFalha("a");
      assert.equal(limite.segundosParaLiberar("a"), 0);
    }
    limite.registrarFalha("a");
    assert.ok(limite.segundosParaLiberar("a") > 0);
  });

  test("diz quantos segundos faltam, arredondando para cima e nunca 0 enquanto bloqueado", () => {
    let t = 0;
    const limite = new LimiteTentativas({ max: 1, janelaMs: 15 * MINUTO, agora: () => t });
    limite.registrarFalha("a");
    assert.equal(limite.segundosParaLiberar("a"), 15 * 60);
    t = 15 * MINUTO - 1; // falta 1 ms: ainda bloqueado, e a resposta não é 0
    assert.equal(limite.segundosParaLiberar("a"), 1);
  });

  test("a janela passa e a chave volta a poder tentar; a janela não se estende com as falhas", () => {
    let t = 0;
    const limite = new LimiteTentativas({ max: 2, janelaMs: 10 * MINUTO, agora: () => t });
    limite.registrarFalha("a");
    t = 9 * MINUTO;
    limite.registrarFalha("a"); // bloqueou aos 9 min; a janela continua contando do primeiro erro
    assert.ok(limite.segundosParaLiberar("a") > 0);
    t = 10 * MINUTO;
    assert.equal(limite.segundosParaLiberar("a"), 0);
    assert.equal(limite.registrarFalha("a"), 1, "recomeça a contar do zero");
  });

  test("zerar limpa só a chave pedida", () => {
    const limite = new LimiteTentativas({ max: 1, janelaMs: 15 * MINUTO });
    limite.registrarFalha("a");
    limite.registrarFalha("b");
    limite.zerar("a");
    assert.equal(limite.segundosParaLiberar("a"), 0);
    assert.ok(limite.segundosParaLiberar("b") > 0);
  });

  test("a memória tem teto: quem varia a chave a cada tentativa não enche o processo", () => {
    const limite = new LimiteTentativas({ max: 5, janelaMs: 15 * MINUTO, maxChaves: 3 });
    for (let i = 0; i < 50; i += 1) limite.registrarFalha(`chave${i}`);
    assert.ok(limite.tamanho <= 3, `tamanho ${limite.tamanho}`);
    assert.equal(limite.registrarFalha("chave49"), 2, "a mais recente foi mantida");
    assert.equal(limite.registrarFalha("chave0"), 1, "a mais antiga foi descartada");
  });
});

describe("guarda de login (HTTP)", () => {
  const servidores: Server[] = [];
  after(() => { for (const s of servidores) s.close(); });

  /** Express só com o guarda e um handler que aceita a senha "certa". */
  async function montar(opcoes: OpcoesGuarda = {}) {
    const guarda = criarGuardaDeLogin(opcoes);
    const app = express();
    app.use(express.json());
    app.post("/login", guarda.verificar, (req, res) => {
      if ((req.body as { senha?: string })?.senha === "certa") {
        guarda.deuCerto(req);
        res.json({ ok: true });
        return;
      }
      guarda.falhou(req);
      res.status(401).json({ error: "CREDENCIAIS_INVALIDAS" });
    });
    app.use(middlewareDeErro);
    const servidor = await new Promise<Server>((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
    servidores.push(servidor);
    const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    const tentar = (email: unknown, senha = "errada") =>
      fetch(`${base}/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, senha }) });
    return { tentar, guarda };
  }

  test("5 falhas na mesma conta fecham a porta: a 6ª, até com a senha certa, é 429 com Retry-After", async () => {
    const { tentar } = await montar();
    for (let i = 0; i < 5; i += 1) assert.equal((await tentar("ana@exemplo.com")).status, 401);
    const bloqueada = await tentar("ana@exemplo.com", "certa");
    assert.equal(bloqueada.status, 429);
    assert.equal(Number(bloqueada.headers.get("retry-after")) > 0, true);
    const corpo = (await bloqueada.json()) as { error: string; message: string };
    assert.equal(corpo.error, "MUITAS_TENTATIVAS");
    assert.match(corpo.message, /Tente de novo em \d+ minutos?\./);
  });

  test("o bloqueio não revela se a conta existe: o corpo é o mesmo para qualquer e-mail", async () => {
    const { tentar } = await montar();
    const a = []; const b = [];
    for (let i = 0; i < 5; i += 1) { await tentar("existe@exemplo.com"); await tentar("nao-existe@exemplo.com"); }
    a.push(await (await tentar("existe@exemplo.com")).json());
    b.push(await (await tentar("nao-existe@exemplo.com")).json());
    assert.deepEqual(a, b);
  });

  test("outra conta no mesmo IP continua podendo entrar", async () => {
    const { tentar } = await montar();
    for (let i = 0; i < 5; i += 1) await tentar("ana@exemplo.com");
    assert.equal((await tentar("bia@exemplo.com", "certa")).status, 200);
  });

  test("maiúsculas e espaços no e-mail não dão uma chave nova", async () => {
    const { tentar } = await montar();
    const variantes = ["ana@exemplo.com", " ANA@exemplo.com", "Ana@Exemplo.com ", "ana@exemplo.COM", "  ana@exemplo.com"];
    for (const v of variantes) await tentar(v);
    assert.equal((await tentar("ana@exemplo.com")).status, 429);
  });

  test("um acerto zera a contagem da conta", async () => {
    const { tentar } = await montar();
    for (let i = 0; i < 4; i += 1) await tentar("ana@exemplo.com");
    assert.equal((await tentar("ana@exemplo.com", "certa")).status, 200);
    for (let i = 0; i < 4; i += 1) assert.equal((await tentar("ana@exemplo.com")).status, 401);
  });

  test("o IP que testa muitos e-mails diferentes também é barrado", async () => {
    const { tentar } = await montar({ maxPorIp: 4 });
    for (let i = 0; i < 4; i += 1) assert.equal((await tentar(`pessoa${i}@exemplo.com`)).status, 401);
    assert.equal((await tentar("pessoa99@exemplo.com", "certa")).status, 429);
  });

  test("passada a janela, a conta volta a poder tentar", async () => {
    let t = 0;
    const { tentar } = await montar({ agora: () => t, janelaMs: 10 * MINUTO });
    for (let i = 0; i < 5; i += 1) await tentar("ana@exemplo.com");
    assert.equal((await tentar("ana@exemplo.com")).status, 429);
    t = 10 * MINUTO;
    assert.equal((await tentar("ana@exemplo.com", "certa")).status, 200);
  });

  test("corpo sem e-mail ou com e-mail que não é texto não derruba o guarda", async () => {
    const { tentar } = await montar();
    for (const email of [undefined, null, 42, { a: 1 }, ["x"], ""]) {
      const r = await tentar(email);
      assert.ok(r.status === 401 || r.status === 429, `status ${r.status} para ${JSON.stringify(email)}`);
    }
  });

  test("`bloqueouAgora` é true só na falha que fecha a porta (uma linha de auditoria, não uma por tentativa)", async () => {
    const { guarda } = await montar();
    const req = { ip: "10.0.0.1", socket: {}, body: { email: "ana@exemplo.com" } } as unknown as Request;
    const resultados = Array.from({ length: 5 }, () => guarda.falhou(req).bloqueouAgora);
    assert.deepEqual(resultados, [false, false, false, false, true]);
  });
});
