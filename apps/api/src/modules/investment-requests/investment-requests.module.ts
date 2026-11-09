import { Module } from '@nestjs/common';
import { CancelInvestmentRequestUseCase } from './application/cancel-investment-request.use-case';
import { DecideApprovalStepUseCase } from './application/decide-approval-step.use-case';
import {
  GetInvestmentRequestHistoryUseCase,
  GetInvestmentRequestUseCase,
} from './application/get-investment-request.use-case';
import { InvestmentRequestQueries } from './application/investment-request.queries';
import {
  ListApprovalInboxUseCase,
  ListInvestmentRequestsUseCase,
} from './application/list-investment-requests.use-case';
import { ReferenceValidator } from './application/reference-validator';
import { RequestEventPublisher } from './application/request-event-publisher';
import { SubmitInvestmentRequestUseCase } from './application/submit-investment-request.use-case';
import { UpdateInvestmentRequestUseCase } from './application/update-investment-request.use-case';
import { InvestmentRequestRepository, ReferenceData } from './domain/investment-request.ports';
import { PrismaInvestmentRequestQueries } from './infrastructure/prisma-investment-request.queries';
import {
  PrismaInvestmentRequestRepository,
  PrismaReferenceData,
} from './infrastructure/prisma-investment-request.repository';
import {
  ApprovalsController,
  InvestmentRequestDetailBffController,
  InvestmentRequestsController,
} from './presentation/investment-requests.controller';

@Module({
  controllers: [InvestmentRequestsController, ApprovalsController, InvestmentRequestDetailBffController],
  providers: [
    SubmitInvestmentRequestUseCase,
    UpdateInvestmentRequestUseCase,
    DecideApprovalStepUseCase,
    CancelInvestmentRequestUseCase,
    GetInvestmentRequestUseCase,
    GetInvestmentRequestHistoryUseCase,
    ListInvestmentRequestsUseCase,
    ListApprovalInboxUseCase,
    ReferenceValidator,
    RequestEventPublisher,
    { provide: InvestmentRequestRepository, useClass: PrismaInvestmentRequestRepository },
    { provide: ReferenceData, useClass: PrismaReferenceData },
    { provide: InvestmentRequestQueries, useClass: PrismaInvestmentRequestQueries },
  ],
})
export class InvestmentRequestsModule {}
