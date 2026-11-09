import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  AreaDto,
  CostCenterDto,
  DirectorateDto,
  FormOptionsResponse,
  LookupOptionDto,
  UpsertAreaRequest,
  upsertAreaRequestSchema,
  UpsertCostCenterRequest,
  upsertCostCenterRequestSchema,
  UpsertDirectorateRequest,
  upsertDirectorateRequestSchema,
  UpsertLookupOptionRequest,
  upsertLookupOptionRequestSchema,
} from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { AdminAccess, CurrentUser } from '../../../shared/presentation/decorators';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { OrganizationQueries } from '../application/organization.queries';
import { SaveAreaUseCase } from '../application/save-area.use-case';
import { SaveCostCenterUseCase } from '../application/save-cost-center.use-case';
import { SaveDirectorateUseCase } from '../application/save-directorate.use-case';
import { SaveLookupOptionUseCase } from '../application/save-lookup-option.use-case';

@Controller()
export class OrganizationController {
  constructor(
    private readonly queries: OrganizationQueries,
    private readonly saveArea: SaveAreaUseCase,
    private readonly saveDirectorate: SaveDirectorateUseCase,
    private readonly saveCostCenter: SaveCostCenterUseCase,
    private readonly saveLookupOption: SaveLookupOptionUseCase,
  ) {}

  /** Opções do formulário de solicitação: disponível para qualquer usuário autenticado. */
  @Get('form-options')
  formOptions(): Promise<FormOptionsResponse> {
    return this.queries.getFormOptions();
  }

  @Get('areas')
  @AdminAccess('read')
  listAreas(): Promise<AreaDto[]> {
    return this.queries.listAreas();
  }

  @Post('areas')
  @AdminAccess('write')
  createArea(
    @Body(new ZodValidationPipe(upsertAreaRequestSchema)) body: UpsertAreaRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveArea.execute(null, body, actor.userId);
  }

  @Put('areas/:id')
  @AdminAccess('write')
  updateArea(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(upsertAreaRequestSchema)) body: UpsertAreaRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveArea.execute(id, body, actor.userId);
  }

  @Get('directorates')
  @AdminAccess('read')
  listDirectorates(): Promise<DirectorateDto[]> {
    return this.queries.listDirectorates();
  }

  @Post('directorates')
  @AdminAccess('write')
  createDirectorate(
    @Body(new ZodValidationPipe(upsertDirectorateRequestSchema)) body: UpsertDirectorateRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveDirectorate.execute(null, body, actor.userId);
  }

  @Put('directorates/:id')
  @AdminAccess('write')
  updateDirectorate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(upsertDirectorateRequestSchema)) body: UpsertDirectorateRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveDirectorate.execute(id, body, actor.userId);
  }

  @Get('cost-centers')
  @AdminAccess('read')
  listCostCenters(): Promise<CostCenterDto[]> {
    return this.queries.listCostCenters();
  }

  @Post('cost-centers')
  @AdminAccess('write')
  createCostCenter(
    @Body(new ZodValidationPipe(upsertCostCenterRequestSchema)) body: UpsertCostCenterRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveCostCenter.execute(null, body, actor.userId);
  }

  @Put('cost-centers/:id')
  @AdminAccess('write')
  updateCostCenter(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(upsertCostCenterRequestSchema)) body: UpsertCostCenterRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveCostCenter.execute(id, body, actor.userId);
  }

  @Get('lookup-options')
  @AdminAccess('read')
  listLookupOptions(): Promise<LookupOptionDto[]> {
    return this.queries.listLookupOptions();
  }

  @Post('lookup-options')
  @AdminAccess('write')
  createLookupOption(
    @Body(new ZodValidationPipe(upsertLookupOptionRequestSchema)) body: UpsertLookupOptionRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveLookupOption.execute(null, body, actor.userId);
  }

  @Put('lookup-options/:id')
  @AdminAccess('write')
  updateLookupOption(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(upsertLookupOptionRequestSchema)) body: UpsertLookupOptionRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.saveLookupOption.execute(id, body, actor.userId);
  }
}
