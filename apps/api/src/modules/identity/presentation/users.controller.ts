import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ChangePasswordRequest,
  changePasswordRequestSchema,
  CreateUserRequest,
  createUserRequestSchema,
  CursorPage,
  ListUsersQuery,
  listUsersQuerySchema,
  UpdateProfileRequest,
  updateProfileRequestSchema,
  UpdateUserRequest,
  updateUserRequestSchema,
  UserDto,
  UserOptionDto,
} from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { AdminAccess, CurrentUser } from '../../../shared/presentation/decorators';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { ChangePasswordUseCase } from '../application/change-password.use-case';
import { CreateUserUseCase } from '../application/create-user.use-case';
import { IdentityQueries } from '../application/identity.queries';
import { ResendInviteUseCase } from '../application/resend-invite.use-case';
import { UpdateProfileUseCase } from '../application/update-profile.use-case';
import { UpdateUserUseCase } from '../application/update-user.use-case';

@Controller('users')
export class UsersController {
  constructor(
    private readonly queries: IdentityQueries,
    private readonly createUser: CreateUserUseCase,
    private readonly updateUser: UpdateUserUseCase,
    private readonly resendInvite: ResendInviteUseCase,
  ) {}

  @Get()
  @AdminAccess('read')
  list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery): Promise<CursorPage<UserDto>> {
    return this.queries.listUsers(query);
  }

  @Get('options')
  @AdminAccess('read')
  options(): Promise<UserOptionDto[]> {
    return this.queries.listUserOptions();
  }

  @Get(':id')
  @AdminAccess('read')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<UserDto> {
    const user = await this.queries.getUser(id);
    if (!user) {
      throw new ResourceNotFoundError('Usuário');
    }
    return user;
  }

  @Post()
  @AdminAccess('write')
  create(
    @Body(new ZodValidationPipe(createUserRequestSchema)) body: CreateUserRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ id: string }> {
    return this.createUser.execute(body, actor.userId);
  }

  @Put(':id')
  @AdminAccess('write')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserRequestSchema)) body: UpdateUserRequest,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    return this.updateUser.execute(id, body, actor.userId);
  }

  @Post(':id/invite')
  @AdminAccess('write')
  @HttpCode(HttpStatus.ACCEPTED)
  invite(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.resendInvite.execute(id, actor.userId);
  }
}

@Controller('profile')
export class ProfileController {
  constructor(
    private readonly updateProfile: UpdateProfileUseCase,
    private readonly changePassword: ChangePasswordUseCase,
  ) {}

  @Patch()
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: UpdateProfileRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.updateProfile.execute(user.userId, body);
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  password(
    @Body(new ZodValidationPipe(changePasswordRequestSchema)) body: ChangePasswordRequest,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    return this.changePassword.execute({
      userId: user.userId,
      sessionId: user.sessionId,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
  }
}
