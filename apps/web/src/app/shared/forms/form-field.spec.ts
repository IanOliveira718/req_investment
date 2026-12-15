import { Component, signal } from '@angular/core';
import { form, FormField, validateStandardSchema } from '@angular/forms/signals';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';
import { applyContractLimits } from './contract-limits';
import { FormFieldShell } from './form-field';
import { MaskedInput } from './masked-input';
import { CPF_CNPJ_MASK } from './masks';
import { isValidCpfOrCnpj } from '@reqinv/br-utils';

const NAME_MAX = 10;
const schema = z.strictObject({
  name: z.string().trim().min(1, { error: 'Informe o nome' }).max(NAME_MAX, { error: `Máximo de ${NAME_MAX} caracteres` }),
  justification: z.string().trim().min(5, { error: 'Justifique' }).max(200),
  document: z.string().refine((value) => value === '' || isValidCpfOrCnpj(value), { error: 'CNPJ ou CPF inválido' }),
});

@Component({
  imports: [FormField, FormFieldShell, MaskedInput],
  template: `
    <app-form-field label="Nome" required hint="Como no documento.">
      <input id="name" type="text" [formField]="demoForm.name" />
    </app-form-field>
    <app-form-field label="Justificativa">
      <textarea id="justification" [formField]="demoForm.justification"></textarea>
    </app-form-field>
    <app-form-field label="CNPJ/CPF" confirmValid>
      <app-masked-input inputId="document" [mask]="mask" [formField]="demoForm.document" />
    </app-form-field>
    <output data-testid="document">{{ model().document }}</output>
  `,
})
class HostComponent {
  protected readonly mask = CPF_CNPJ_MASK;
  readonly model = signal({ name: '', justification: '', document: '' });
  readonly demoForm = form(this.model, (path) => {
    validateStandardSchema(path, schema);
    applyContractLimits(path, schema);
  });
}

describe('FormFieldShell', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('deve ligar rótulo, dica e obrigatoriedade ao campo', async () => {
    // Arrange / Act
    await render(HostComponent);
    const input = screen.getByLabelText(/Nome/);

    // Assert
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('name-hint');
    expect(screen.getByText('Como no documento.').id).toBe('name-hint');
  });

  it('deve aplicar o limite do contrato como maxlength nativo', async () => {
    await render(HostComponent);

    expect(screen.getByLabelText(/Nome/).getAttribute('maxlength')).toBe(String(NAME_MAX));
  });

  it('não deve acusar campo obrigatório antes de o usuário sair do campo', async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await render(HostComponent);
    const input = screen.getByLabelText(/Nome/);

    // Act
    await user.click(input);

    // Assert
    expect(screen.queryByText('Informe o nome')).toBeNull();

    // Act: sai do campo vazio
    await user.tab();

    // Assert
    expect(screen.getByText('Informe o nome')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain('name-error');
  });

  it('deve mostrar erro de formato durante a digitação, após uma pausa', async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await render(HostComponent);
    const input = screen.getByLabelText('CNPJ/CPF');

    // Act
    await user.type(input, '1234');
    await vi.advanceTimersByTimeAsync(700);

    // Assert
    expect(await screen.findByText('CNPJ ou CPF inválido')).toBeTruthy();
  });

  it('deve exibir CNPJ com máscara e gravar o valor sem máscara', async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await render(HostComponent);
    const input = screen.getByLabelText('CNPJ/CPF') as HTMLInputElement;

    // Act
    await user.type(input, '11222333000181');
    await vi.advanceTimersByTimeAsync(700);

    // Assert
    expect(input.value).toBe('11.222.333/0001-81');
    expect(screen.getByTestId('document').textContent).toBe('11222333000181');
    expect(screen.queryByText('CNPJ ou CPF inválido')).toBeNull();
    expect(input.closest('app-form-field')?.classList).toContain('field--valid');
  });

  it('deve orientar quantos caracteres faltam para o mínimo', async () => {
    // Arrange
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await render(HostComponent);

    // Act
    await user.type(screen.getByLabelText('Justificativa'), 'abc');

    // Assert
    expect(screen.getByText('Mínimo de 5 caracteres — faltam 2.')).toBeTruthy();
  });
});
