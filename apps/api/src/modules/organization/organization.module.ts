import { Module } from '@nestjs/common';
import { OrganizationQueries } from './application/organization.queries';
import { SaveAreaUseCase } from './application/save-area.use-case';
import { SaveCostCenterUseCase } from './application/save-cost-center.use-case';
import { SaveDirectorateUseCase } from './application/save-directorate.use-case';
import { SaveLookupOptionUseCase } from './application/save-lookup-option.use-case';
import { OrganizationRepository } from './domain/organization.ports';
import {
  PrismaOrganizationQueries,
  PrismaOrganizationRepository,
} from './infrastructure/prisma-organization';
import { OrganizationController } from './presentation/organization.controller';

@Module({
  controllers: [OrganizationController],
  providers: [
    SaveAreaUseCase,
    SaveDirectorateUseCase,
    SaveCostCenterUseCase,
    SaveLookupOptionUseCase,
    { provide: OrganizationRepository, useClass: PrismaOrganizationRepository },
    { provide: OrganizationQueries, useClass: PrismaOrganizationQueries },
  ],
})
export class OrganizationModule {}
