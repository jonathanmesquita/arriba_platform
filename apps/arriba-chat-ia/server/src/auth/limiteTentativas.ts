/* =====================================================================
   Limite de tentativas de login

   O piso de tempo de routes.ts só impede distinguir "e-mail existe" de
   "não existe" pelo relógio. Não impede alguém de tentar mil senhas.
   Isto impede: depois de N falhas seguidas numa janela, o login recusa
   com 429 e `Retry-After`, sem nem consultar o banco nem pagar o scrypt.

   Duas chaves, as duas só contam FALHA (acerto zera a da conta):

   - IP + e-mail: poucas tentativas (5). Barra o chute de senha numa
     conta. A chave leva o IP de propósito: com o e-mail sozinho, qualquer
     pessoa derrubaria o login de outra só errando a senha dela de
     propósito (bloqueio por conta é uma arma contra o dono da conta).
   - IP: mais folgada (20). Barra quem roda uma lista de e-mails de um
     lugar só.

   Honestidade sobre o alcance: o estado é MEMÓRIA do processo. Reiniciar
   zera; com mais de uma instância, cada uma conta a sua; e um ataque
   distribuído por muitos IPs passa pelas duas chaves. Para uma instância
   só, que é o caso deste app, cobre o chute de senha comum; se um dia
   houver várias instâncias, o contador precisa ir para um armazenamento
   compartilhado.

   A resposta de bloqueio não depende de o e-mail existir (a chave é o
   texto digitado), então não vira um jeito de descobrir quem tem conta.
   ===================================================================== */

import type { Request, RequestHandler } from "express";
import { AppError } from "../http/errors.js";

export interface OpcoesLimite {
  /** Falhas permitidas na janela; a de número `max` já bloqueia. */
  max: number;
  janelaMs: number;
  /** Relógio injetável, para testar sem esperar. */
  agora?: () => number;
  /** Teto de chaves em memória: sem ele, quem varia o e-mail a cada
   *  tentativa enche a memória do processo. */
  maxChaves?: number;
}

interface Registro {
  falhas: number;
  inicio: number;
}

export class LimiteTentativas {
  private readonly registros = new Map<string, Registro>();
  private readonly max: number;
  private readonly janelaMs: number;
  private readonly agora: () => number;
  private readonly maxChaves: number;

  constructor(opcoes: OpcoesLimite) {
    this.max = opcoes.max;
    this.janelaMs = opcoes.janelaMs;
    this.agora = opcoes.agora ?? Date.now;
    this.maxChaves = opcoes.maxChaves ?? 10_000;
  }

  /** Segundos até a chave poder tentar de novo; 0 se já pode. */
  segundosParaLiberar(chave: string): number {
    const registro = this.vigente(chave);
    if (!registro || registro.falhas < this.max) return 0;
    return Math.max(1, Math.ceil((registro.inicio + this.janelaMs - this.agora()) / 1000));
  }

  /** Conta uma falha e devolve quantas há na janela. A janela começa na
   *  primeira falha e não se estende com as seguintes: quem espera o
   *  tempo indicado volta a poder tentar. */
  registrarFalha(chave: string): number {
    let registro = this.vigente(chave);
    if (!registro) {
      registro = { falhas: 0, inicio: this.agora() };
      this.registros.set(chave, registro);
      this.podar();
    }
    registro.falhas += 1;
    return registro.falhas;
  }

  zerar(chave: string): void {
    this.registros.delete(chave);
  }

  get tamanho(): number {
    return this.registros.size;
  }

  private vigente(chave: string): Registro | undefined {
    const registro = this.registros.get(chave);
    if (registro && this.agora() - registro.inicio >= this.janelaMs) {
      this.registros.delete(chave);
      return undefined;
    }
    return registro;
  }

  private podar(): void {
    if (this.registros.size <= this.maxChaves) return;
    const agora = this.agora();
    for (const [chave, registro] of this.registros) {
      if (agora - registro.inicio >= this.janelaMs) this.registros.delete(chave);
    }
    // Ainda acima do teto: sai o mais antigo (o Map guarda a ordem de inserção).
    while (this.registros.size > this.maxChaves) {
      const maisAntiga = this.registros.keys().next().value;
      if (maisAntiga === undefined) break;
      this.registros.delete(maisAntiga);
    }
  }
}

export interface OpcoesGuarda {
  maxPorConta?: number;
  maxPorIp?: number;
  janelaMs?: number;
  agora?: () => number;
}

const JANELA_PADRAO_MS = 15 * 60_000;
const TAMANHO_MAXIMO_EMAIL = 254;

function ipDe(req: Request): string | null {
  return req.ip ?? req.socket?.remoteAddress ?? null;
}

/** E-mail digitado, normalizado como o esquema do login faz. Corpo
 *  inválido (sem e-mail, e-mail que não é texto) devolve null: quem
 *  rejeita é a validação da rota, não o limite. */
function emailDe(req: Request): string | null {
  const bruto = (req.body as { email?: unknown } | undefined)?.email;
  if (typeof bruto !== "string") return null;
  const email = bruto.trim().toLowerCase().slice(0, TAMANHO_MAXIMO_EMAIL);
  return email || null;
}

function frase(segundos: number): string {
  const minutos = Math.ceil(segundos / 60);
  return `Muitas tentativas de login. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

export function criarGuardaDeLogin(opcoes: OpcoesGuarda = {}) {
  const janelaMs = opcoes.janelaMs ?? JANELA_PADRAO_MS;
  const maxConta = opcoes.maxPorConta ?? 5;
  const maxIp = opcoes.maxPorIp ?? 20;
  const porConta = new LimiteTentativas({ max: maxConta, janelaMs, agora: opcoes.agora });
  const porIp = new LimiteTentativas({ max: maxIp, janelaMs, agora: opcoes.agora });

  const chaves = (req: Request) => {
    const ip = ipDe(req);
    const email = emailDe(req);
    return {
      ip: ip ? `ip:${ip}` : null,
      conta: email ? `conta:${ip ?? "?"}|${email}` : null
    };
  };

  /** Vem ANTES do handler de login: bloqueado não consulta banco nem paga scrypt. */
  const verificar: RequestHandler = (req, res, next) => {
    const { ip, conta } = chaves(req);
    const espera = Math.max(
      ip ? porIp.segundosParaLiberar(ip) : 0,
      conta ? porConta.segundosParaLiberar(conta) : 0
    );
    if (espera > 0) {
      res.setHeader("Retry-After", String(espera));
      throw new AppError(429, "MUITAS_TENTATIVAS", frase(espera));
    }
    next();
  };

  return {
    verificar,
    /** Chamar a cada login que falhou. `bloqueouAgora` é true só na falha que
     *  fecha a porta, para a auditoria registrar UMA linha e não uma por
     *  tentativa recusada (senão o atacante enche a tabela de log). */
    falhou(req: Request): { bloqueouAgora: boolean } {
      const { ip, conta } = chaves(req);
      const naConta = conta ? porConta.registrarFalha(conta) : 0;
      const noIp = ip ? porIp.registrarFalha(ip) : 0;
      return { bloqueouAgora: naConta === maxConta || noIp === maxIp };
    },
    /** Chamar quando o login deu certo: zera a conta (o IP continua contando as falhas dele). */
    deuCerto(req: Request): void {
      const { conta } = chaves(req);
      if (conta) porConta.zerar(conta);
    }
  };
}
