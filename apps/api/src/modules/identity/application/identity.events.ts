/** Tipos de evento do outbox emitidos pelo contexto de identidade (consumidos pelo worker). */
export const IdentityEvents = {
  PasswordSetupRequested: 'identity.password-setup-requested',
} as const;

export const USER_ENTITY = 'USER';
