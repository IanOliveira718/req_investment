/** Partes do `FieldState` (Signal Forms) usadas para decidir quando mostrar o erro de um campo. */
export interface FeedbackState {
  invalid(): boolean;
  touched(): boolean;
  dirty(): boolean;
  value(): unknown;
}

export function hasContent(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return value !== null && value !== undefined && String(value).trim() !== '';
}

/**
 * Regra única de exibição de erros (todos os formulários):
 * - depois que o usuário sai do campo (ou tenta enviar), sempre;
 * - durante o preenchimento, só erros de formato/tamanho — o "campo obrigatório" de um campo
 *   ainda vazio não aparece enquanto o usuário não sair dele.
 * `isTyping` adia o erro de formato até o usuário fazer uma pausa na digitação.
 */
export function shouldShowError(state: FeedbackState, isTyping = false): boolean {
  if (!state.invalid()) {
    return false;
  }
  if (state.touched()) {
    return true;
  }
  return state.dirty() && hasContent(state.value()) && !isTyping;
}
