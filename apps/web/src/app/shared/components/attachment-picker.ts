import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { ATTACHMENT_ACCEPT, ATTACHMENT_MAX_MB, type AttachmentDto, type AttachmentKind } from '@reqinv/contracts';
import { problemMessage } from '../../core/http/problem';
import { AttachmentsApi } from '../data-access/attachments.api';

const BYTES_PER_MB = 1024 * 1024;

/**
 * Campo de anexo: envia o arquivo na hora e devolve o anexo (id) ao formulário.
 * Lista os arquivos com link de download; em modo somente leitura, só lista.
 */
@Component({
  selector: 'app-attachment-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="picker" [class.picker--compact]="compact()">
      @if (attachments().length > 0) {
        <ul class="picker__list">
          @for (attachment of attachments(); track attachment.id) {
            <li>
              <a [href]="api.contentUrl(attachment.id)" download>{{ attachment.fileName }}</a>
              @if (!readonly()) {
                <button type="button" class="btn btn--link btn--small" (click)="removed.emit(attachment.id)"
                  [attr.aria-label]="'Remover ' + attachment.fileName">Remover</button>
              }
            </li>
          }
        </ul>
      } @else if (readonly()) {
        <span class="text-muted">Nenhum arquivo</span>
      }
      @if (!readonly() && (multiple() || attachments().length === 0)) {
        <label class="btn btn--secondary btn--small picker__button" [class.is-disabled]="isUploading()">
          {{ isUploading() ? 'Enviando…' : buttonLabel() }}
          <input type="file" class="visually-hidden" [accept]="accept" [multiple]="multiple()" [attr.id]="inputId()"
            [attr.aria-describedby]="describedBy() || null" [disabled]="isUploading()" (change)="onFiles($event)" />
        </label>
      }
      @if (errorMessage()) {
        <p class="field-error" role="alert">{{ errorMessage() }}</p>
      }
    </div>
  `,
  styles: `
    .picker { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .picker__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .picker__list li { display: flex; gap: 8px; align-items: center; word-break: break-all; }
    .picker__button { cursor: pointer; position: relative; }
    .picker__button:focus-within { box-shadow: var(--focus-ring); }
    .is-disabled { opacity: 0.6; pointer-events: none; }
    .picker--compact .picker__list { font-size: 0.85rem; }
  `,
})
export class AttachmentPicker {
  protected readonly api = inject(AttachmentsApi);
  readonly kind = input.required<AttachmentKind>();
  readonly attachments = input.required<AttachmentDto[]>();
  readonly multiple = input(false);
  readonly readonly = input(false);
  readonly compact = input(false);
  readonly inputId = input<string>('');
  readonly describedBy = input<string>('');
  readonly buttonLabel = input('Anexar arquivo');
  readonly added = output<AttachmentDto>();
  readonly removed = output<string>();

  protected readonly accept = ATTACHMENT_ACCEPT;
  protected readonly isUploading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected async onFiles(event: Event): Promise<void> {
    const element = event.target as HTMLInputElement;
    const files = [...(element.files ?? [])];
    element.value = '';
    this.errorMessage.set(null);
    const tooLarge = files.find((file) => file.size > ATTACHMENT_MAX_MB * BYTES_PER_MB);
    if (tooLarge) {
      this.errorMessage.set(`${tooLarge.name} excede o limite de ${ATTACHMENT_MAX_MB} MB`);
      return;
    }
    this.isUploading.set(true);
    try {
      for (const file of files) {
        this.added.emit(await this.api.upload(this.kind(), file));
      }
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
    } finally {
      this.isUploading.set(false);
    }
  }
}
