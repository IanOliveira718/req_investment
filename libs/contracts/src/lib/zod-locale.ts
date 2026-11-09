import { z } from 'zod';

// Mensagens padrão do Zod em PT-BR (front e back), para erros sem mensagem customizada.
z.config(z.locales.ptBR());
