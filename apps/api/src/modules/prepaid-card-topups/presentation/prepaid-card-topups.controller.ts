import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseInterceptors } from '@nestjs/common';
import {
  AccountingConclusionRequest,
  accountingConclusionSchema,
  CancelTopupRequest,
  cancelTopupSchema,
  CursorPage,
  DuplicateCheckRequest,
  duplicateCheckRequestSchema,
  DuplicateMatchDto,
  FiscalConclusionRequest,
  fiscalConclusionSchema,
  ListTopupsQuery,
  listTopupsQuerySchema,
  ReturnTopupRequest,
  returnTopupSchema,
  ScheduledMessageRequest,
  scheduledMessageSchema,
  TopupDetailResponse,
  TopupDto,
  TopupHistoryEntryDto,
  TopupPayload,
  topupPayloadSchema,
  TopupRegistrationRequest,
  topupRegistrationSchema,
  TopupSummaryDto,
} from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { CurrentUser } from '../../../shared/presentation/decorators';
import { IdempotencyInterceptor } from '../../../shared/presentation/idempotency.interceptor';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { CancelTopupUseCase } from '../application/cancel-topup.use-case';
import { ConcludeAccountingUseCase } from '../application/conclude-accounting.use-case';
import { ConcludeFiscalUseCase } from '../application/conclude-fiscal.use-case';
import { CreateTopupDraftUseCase } from '../application/create-topup-draft.use-case';
import { GetTopupUseCase } from '../application/get-topup.use-case';
import { CheckDuplicateNotesUseCase, ListTopupsUseCase } from '../application/list-topups.use-case';
import { ManageTopupMessageUseCase } from '../application/manage-topup-message.use-case';
import { RegisterTopupUseCase } from '../application/register-topup.use-case';
import { ReturnTopupUseCase } from '../application/return-topup.use-case';
import { SubmitTopupUseCase } from '../application/submit-topup.use-case';
import { UpdateTopupDraftUseCase } from '../application/update-topup-draft.use-case';

@Controller('prepaid-card-topups')
export class PrepaidCardTopupsController {
  constructor(
    private readonly createUseCase: CreateTopupDraftUseCase,
    private readonly updateUseCase: UpdateTopupDraftUseCase,
    private readonly submitUseCase: SubmitTopupUseCase,
    private readonly cancelUseCase: CancelTopupUseCase,
    private readonly accountingUseCase: ConcludeAccountingUseCase,
    private readonly returnUseCase: ReturnTopupUseCase,
    private readonly fiscalUseCase: ConcludeFiscalUseCase,
    private readonly registerUseCase: RegisterTopupUseCase,
    private readonly messageUseCase: ManageTopupMessageUseCase,
    private readonly getUseCase: GetTopupUseCase,
    private readonly listUseCase: ListTopupsUseCase,
    private readonly duplicatesUseCase: CheckDuplicateNotesUseCase,
  ) {}

  @Post()
  @UseInterceptors(IdempotencyInterceptor)
  create(
    @Body(new ZodValidationPipe(topupPayloadSchema)) body: TopupPayload,
    @CurrentUser() user: AuthUser,
  ): Promise<{ id: string; code: string }> {
    return this.createUseCase.execute(body, user);
  }

  @Get()
  list(
    @Query(new ZodValidationPipe(listTopupsQuerySchema)) query: ListTopupsQuery,
    @CurrentUser() user: AuthUser,
  ): Promise<CursorPage<TopupSummaryDto>> {
    return this.listUseCase.execute(query, user);
  }

  @Get('queue-count')
  queueCount(@CurrentUser() user: AuthUser): Promise<{ count: number }> {
    return this.listUseCase.queueCount(user);
  }

  @Post('duplicate-check')
  @HttpCode(HttpStatus.OK)
  duplicates(@Body(new ZodValidationPipe(duplicateCheckRequestSchema)) body: DuplicateCheckRequest): Promise<DuplicateMatchDto[]> {
    return this.duplicatesUseCase.execute(body);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<TopupDto> {
    return this.getUseCase.execute(id, user);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<TopupHistoryEntryDto[]> {
    return this.getUseCase.history(id, user);
  }

  @Put(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(topupPayloadSchema)) body: TopupPayload,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.updateUseCase.execute(id, body, user);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.NO_CONTENT)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(topupPayloadSchema)) body: TopupPayload,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.submitUseCase.execute(id, body, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(cancelTopupSchema)) body: CancelTopupRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.cancelUseCase.execute(id, body.comment, user);
  }

  @Post(':id/accounting')
  @HttpCode(HttpStatus.NO_CONTENT)
  concludeAccounting(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(accountingConclusionSchema)) body: AccountingConclusionRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.accountingUseCase.execute(id, body, user);
  }

  @Post(':id/return')
  @HttpCode(HttpStatus.NO_CONTENT)
  returnToRequester(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(returnTopupSchema)) body: ReturnTopupRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.returnUseCase.execute(id, body.reason, user);
  }

  @Post(':id/fiscal')
  @HttpCode(HttpStatus.NO_CONTENT)
  concludeFiscal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(fiscalConclusionSchema)) body: FiscalConclusionRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.fiscalUseCase.execute(id, body, user);
  }

  @Post(':id/topup')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseInterceptors(IdempotencyInterceptor)
  registerTopup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(topupRegistrationSchema)) body: TopupRegistrationRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.registerUseCase.execute(id, body, user);
  }

  @Put(':id/message')
  @HttpCode(HttpStatus.NO_CONTENT)
  updateMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(scheduledMessageSchema)) body: ScheduledMessageRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.messageUseCase.update(id, body, user);
  }

  @Post(':id/message/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelMessage(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<void> {
    return this.messageUseCase.cancel(id, user);
  }
}

/** BFF da tela de detalhe: solicitação + histórico (LOG) em uma chamada (apenas orquestra use cases). */
@Controller('bff/prepaid-card-topup-detail')
export class PrepaidCardTopupDetailBffController {
  constructor(private readonly getUseCase: GetTopupUseCase) {}

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<TopupDetailResponse> {
    const topup = await this.getUseCase.execute(id, user);
    const history = await this.getUseCase.history(id, user);
    return { topup, history };
  }
}
