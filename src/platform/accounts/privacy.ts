/**
 * Seus dados (E33, LGPD art. 18): baixar tudo o que guardamos da pessoa e excluir a conta.
 * Excluir apaga o que identifica a pessoa; o extrato fica, anônimo, para a conta das mesas fechar.
 */

export const ERASE_CONFIRM = 'EXCLUIR';
export const ERASED_NICKNAME = 'Conta excluída';

/** O arquivo "baixar meus dados". Cada parte vem da porta que a guarda. */
export interface PersonalData {
  geradoEm: string;
  conta: { id: string; email: string; apelido: string; avatar: string; criadaEm: string };
  aparelhos: { aparelho: string; enderecoDeInternet: string; entrou: string; ultimoUso: string }[];
  /** Entradas dos últimos 90 dias (painel de suspeitas, E26). */
  entradas: { enderecoDeInternet: string; em: string }[];
  extrato: unknown[];
  partidas: unknown[];
  pontos: unknown;
  temporadas: unknown[];
  limites: unknown;
  avisosDeFila: { aparelhos: number };
  /** Dados de jogos que guardam algo fora das mesas (ex.: a roça do Sertão Fértil), por jogo. */
  jogos?: Record<string, unknown>;
}

export interface PrivacyStore {
  /** Apaga ou anonimiza tudo o que identifica a conta, numa transação. */
  eraseAccount(accountId: string, at: number): void;
}

export interface PrivacyDeps {
  store: PrivacyStore;
  now: () => number;
  /** Monta o arquivo com as partes que cada serviço guarda. */
  collect: (accountId: string, at: number) => PersonalData;
  /** Conta numa fila ou mesa. */
  busy: (accountId: string) => boolean;
}

export class PrivacyError extends Error {}

export class PrivacyService {
  constructor(private deps: PrivacyDeps) {}

  exportData(accountId: string): PersonalData {
    return this.deps.collect(accountId, this.deps.now());
  }

  erase(accountId: string, confirm: string): void {
    if (confirm.trim().toUpperCase() !== ERASE_CONFIRM) throw new PrivacyError(`Digite ${ERASE_CONFIRM} para confirmar.`);
    if (this.deps.busy(accountId)) throw new PrivacyError('Saia da fila ou termine a mesa antes de excluir a conta.');
    this.deps.store.eraseAccount(accountId, this.deps.now());
  }
}
