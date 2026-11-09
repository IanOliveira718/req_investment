import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export interface ValidationProblem {
  field: string;
  message: string;
}

export class RequestValidationException extends BadRequestException {
  constructor(readonly problems: ValidationProblem[]) {
    super('Dados inválidos');
  }
}

/** Valida body/query com o schema Zod de `libs/contracts` (fonte única de validação). */
@Injectable()
export class ZodValidationPipe<TSchema extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new RequestValidationException(
        result.error.issues.map((issue) => ({
          field: issue.path.join('.') || '(body)',
          message: issue.message,
        })),
      );
    }
    return result.data;
  }
}
