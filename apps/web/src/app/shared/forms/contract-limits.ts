import { applyEach, createMetadataKey, MAX_LENGTH, MAX_NUMBER, metadata, MIN_NUMBER, type SchemaPath } from '@angular/forms/signals';

/**
 * Mínimo de caracteres exigido pelo contrato. Usado só para orientar o usuário (contador "faltam N");
 * a validação continua no schema Zod. Não vira atributo `minlength` (que bloquearia o envio pelo navegador).
 */
export const MIN_CHARACTERS = createMetadataKey<number>();

export interface TextLimits {
  min?: number;
  max?: number;
}

/** Estrutura mínima de um schema Zod 4 usada na introspecção (evita depender de tipos internos). */
interface SchemaNode {
  def: {
    type: string;
    in?: unknown;
    innerType?: unknown;
    options?: readonly unknown[];
    element?: unknown;
  };
  shape?: Record<string, unknown>;
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
}

function isSchemaNode(value: unknown): value is SchemaNode {
  return typeof value === 'object' && value !== null && 'def' in value;
}

/** Desembrulha pipe/transform, nullable, optional e default até o schema de base. */
function unwrap(schema: unknown): SchemaNode | null {
  let current = schema;
  while (isSchemaNode(current)) {
    const { def } = current;
    if (def.type === 'pipe') {
      current = def.in;
    } else if (def.type === 'nullable' || def.type === 'optional' || def.type === 'default' || def.type === 'readonly') {
      current = def.innerType;
    } else {
      return current;
    }
  }
  return null;
}

/**
 * Limites de tamanho de um campo texto, lidos do schema do contrato (fonte única de validação).
 * Em uniões (ex.: '' ou e-mail), vale o maior limite entre as opções.
 */
export function textLimits(schema: unknown): TextLimits {
  const node = unwrap(schema);
  if (!node) {
    return {};
  }
  if (node.def.type === 'union') {
    return (node.def.options ?? []).map(textLimits).reduce<TextLimits>(
      (accumulated, option) => ({
        min: option.min !== undefined && (accumulated.min === undefined || option.min < accumulated.min) ? option.min : accumulated.min,
        max: option.max !== undefined && (accumulated.max === undefined || option.max > accumulated.max) ? option.max : accumulated.max,
      }),
      {},
    );
  }
  if (node.def.type !== 'string') {
    return {};
  }
  return {
    ...(node.minLength ? { min: node.minLength } : {}),
    ...(node.maxLength ? { max: node.maxLength } : {}),
  };
}

/** Faixa de valores de um campo numérico (ex.: quantidade), para os atributos nativos min/max. */
export function numberRange(schema: unknown): TextLimits {
  const node = unwrap(schema);
  if (node?.def.type !== 'number') {
    return {};
  }
  return {
    ...(typeof node.minValue === 'number' && Number.isFinite(node.minValue) ? { min: node.minValue } : {}),
    ...(typeof node.maxValue === 'number' && Number.isFinite(node.maxValue) ? { max: node.maxValue } : {}),
  };
}

/**
 * Campos de um schema de objeto do contrato, mesmo com refinamentos ou transformações.
 * Em uniões (ex.: as duas estruturas da Requisição de Investimento), junta os campos de todas as opções.
 */
function objectShape(schema: unknown): Record<string, unknown> | null {
  const node = unwrap(schema);
  if (node?.def.type === 'union') {
    const shapes = (node.def.options ?? []).map(objectShape).filter((shape): shape is Record<string, unknown> => shape !== null);
    return shapes.length > 0 ? Object.assign({}, ...shapes.reverse()) : null;
  }
  return node?.def.type === 'object' && node.shape ? node.shape : null;
}

/**
 * Aplica ao formulário (Signal Forms) os limites de tamanho declarados no contrato:
 * `maxLength` vira o atributo nativo `maxlength` e alimenta o contador do `app-form-field`;
 * o mínimo (quando maior que 1) só orienta o usuário. A validação continua sendo a do Zod.
 * Percorre também objetos aninhados e listas de objetos (ex.: linhas de despesas); em campos
 * numéricos, a faixa do contrato vira os atributos nativos `min`/`max`.
 */
export function applyContractLimits(path: object, schema: unknown): void {
  const shape = objectShape(schema);
  if (!shape) {
    return;
  }
  const children = path as Record<string, unknown>;
  for (const [key, fieldSchema] of Object.entries(shape)) {
    const fieldPath = children[key];
    if (fieldPath) {
      applyFieldLimits(fieldPath, fieldSchema);
    }
  }
}

/** Mesmo que `applyContractLimits`, para um único campo validado por um schema avulso (ex.: nova senha). */
export function applyFieldLimits(fieldPath: unknown, fieldSchema: unknown): void {
  const node = unwrap(fieldSchema);
  if (!node) {
    return;
  }
  if (node.def.type === 'array' && objectShape(node.def.element)) {
    applyEach(fieldPath as SchemaPath<readonly object[]>, (item) => applyContractLimits(item, node.def.element));
    return;
  }
  if (node.def.type === 'object') {
    applyContractLimits(fieldPath as object, node);
    return;
  }
  if (node.def.type === 'number') {
    const range = numberRange(node);
    if (range.min !== undefined) {
      metadata(fieldPath as SchemaPath<number>, MIN_NUMBER, () => range.min);
    }
    if (range.max !== undefined) {
      metadata(fieldPath as SchemaPath<number>, MAX_NUMBER, () => range.max);
    }
    return;
  }
  const { min, max } = textLimits(fieldSchema);
  if (max !== undefined) {
    metadata(fieldPath as SchemaPath<string>, MAX_LENGTH, () => max);
  }
  if (min !== undefined && min > 1) {
    metadata(fieldPath as SchemaPath<string>, MIN_CHARACTERS, () => min);
  }
}

/**
 * Mínimo de caracteres exigido por regra da tela (e não por um schema do contrato),
 * para o `app-form-field` orientar o usuário enquanto digita.
 */
export function minimumCharacters(path: SchemaPath<string>, min: number): void {
  metadata(path, MIN_CHARACTERS, () => min);
}
