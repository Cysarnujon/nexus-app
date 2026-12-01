/**
 * Tipos-base para a futura sincronização do Nexus.
 *
 * Esta etapa apenas define contratos de identidade e estado.
 * Não realiza chamadas de rede, não envia dados e não altera o SQLite.
 */
export interface SyncAccountIdentity {
  /** ID estável do usuário fornecido pelo Supabase Auth. */
  userId: string;
  /** Provedor de autenticação associado à sessão. */
  provider: string;
  email: string | null;
}

export type SyncStatus =
  | 'local-only'
  | 'ready'
  | 'syncing'
  | 'error';

export interface SyncReadiness {
  status: SyncStatus;
  account: SyncAccountIdentity | null;
  lastSuccessfulSyncAt: number | null;
}

/**
 * Metadados opcionais para entidades que venham a ser sincronizadas.
 * Não adicionar estes campos às tabelas locais até existir uma fase
 * de sincronização aprovada e uma estratégia de migração/backup.
 */
export interface SyncEntityMetadata {
  ownerUserId: string;
  updatedAt: number;
}
