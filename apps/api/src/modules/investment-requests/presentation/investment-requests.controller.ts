import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApprovalInboxItemDto,
  CancelRequest,
  cancelRequestSchema,
  CursorPage,
  DecideStepRequest,
  decideStepRequestSchema,
  InvestmentRequestDto,
  InvestmentRequestHistoryEntryDto,
  InvestmentRequestPayload,
  investmentRequestPayloadSchema,
  InvestmentRequestSummaryDto,
  ListApprovalsQuery,
  listApprovalsQuerySchema,
  ListInvestmentRequestsQuery,
  listInvestmentRequestsQuerySchema,
} from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { CurrentUser } from '../../../shared/presentation/decorators';
import { IdempotencyInterceptor } from '../../../shared/presentation/idempotency.interceptor';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { CancelInvestmentRequestUseCase } from '../application/cancel-investment-request.use-case';
import { DecideApprovalStepUseCase } from '../application/decide-approval-step.use-case';
import {
  GetInvestmentRequestHistoryUseCase,
  GetInvestmentRequestUseCase,
} from '../application/get-investment-request.use-case';
import {
  ListApprovalInboxUseCase,
  ListInvestmentRequestsUseCase,
} from '../application/list-investment-requests.use-case';
import { SubmitInvestmentRequestUseCase } from '../application/submit-investment-request.use-case';
import { UpdateInvestmentRequestUseCase } from '../application/update-investment-request.use-case';

@Controller('investment-requests')
export class InvestmentRequestsController {
  constructor(
    private readonly submitUseCase: SubmitInvestmentRequestUseCase,
    private readonly updateUseCase: UpdateInvestmentRequestUseCase,
    private readonly decideUseCase: DecideApprovalStepUseCase,
    private readonly cancelUseCase: CancelInvestmentRequestUseCase,
    private readonly getUseCase: GetInvestmentRequestUseCase,
    private readonly historyUseCase: GetInvestmentRequestHistoryUseCase,
    private readonly listUseCase: ListInvestmentRequestsUseCase,
  ) {}

  @Post()
  @UseInterceptors(IdempotencyInterceptor)
  submit(
    @Body(new ZodValidationPipe(investmentRequestPayloadSchema)) body: InvestmentRequestPayload,
    @CurrentUser() user: AuthUser,
  ): Promise<{ id: string; code: string }> {
    return this.submitUseCase.execute(body, user);
  }

  @Get()
  list(
    @Query(new ZodValidationPipe(listInvestmentRequestsQuerySchema)) query: ListInvestmentRequestsQuery,
    @CurrentUser() user: AuthUser,
  ): Promise<CursorPage<InvestmentRequestSummaryDto>> {
    return this.listUseCase.execute(query, user);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser): Promise<InvestmentRequestDto> {
    return this.getUseCase.execute(id, user);
  }

  @Get(':id/history')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<InvestmentRequestHistoryEntryDto[]> {
    return this.historyUseCase.execute(id, user);
  }

  @Put(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(investmentRequestPayloadSchema)) body: InvestmentRequestPayload,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.updateUseCase.execute(id, body, user);
  }

  @Post(':id/decisions')
  @HttpCode(HttpStatus.NO_CONTENT)
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(decideStepRequestSchema)) body: DecideStepRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.decideUseCase.execute(id, body, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(cancelRequestSchema)) body: CancelRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.cancelUseCase.execute(id, body.comment, user);
  }
}

@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly inboxUseCase: ListApprovalInboxUseCase) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listApprovalsQuerySchema)) query: ListApprovalsQuery,
    @CurrentUser() user: AuthUser,
  ): Promise<CursorPage<ApprovalInboxItemDto>> {
    return this.inboxUseCase.execute(query, user);
  }

  @Get('pending-count')
  pendingCount(@CurrentUser() user: AuthUser): Promise<{ count: number }> {
    return this.inboxUseCase.pendingCount(user);
  }
}

/** BFF da tela de detalhe: solicitação + histórico em uma chamada (apenas orquestra use cases). */
@Controller('bff/investment-request-detail')
export class InvestmentRequestDetailBffController {
  constructor(
    private readonly getUseCase: GetInvestmentRequestUseCase,
    private readonly historyUseCase: GetInvestmentRequestHistoryUseCase,
  ) {}

  @Get(':id')
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ request: InvestmentRequestDto; history: InvestmentRequestHistoryEntryDto[] }> {
    const request = await this.getUseCase.execute(id, user);
    const history = await this.historyUseCase.execute(id, user);
    return { request, history };
  }
}
