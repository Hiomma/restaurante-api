import { Controller, Get, Put, Body, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionProfilesService } from './permission-profiles.service.js';
import { UpdatePermissionProfileDto } from '../dto/permission-profile.dto.js';
import { RequestWithUser } from '../types/request-with-user.js';
import { EmployeeRestrictionsGuard } from '../common/employee-restrictions.guard.js';
import { RestrictEmployee } from '../common/restrict-employee.decorator.js';

/**
 * Matriz de permissões por perfil.
 *
 * - GET: qualquer usuário autenticado (o funcionário precisa ler a própria
 *   matriz para montar a navegação/ interface).
 * - PUT: restrito ao perfil com a permissão `funcionarios` (dono/ADM por
 *   padrão) — um funcionário não pode alterar as próprias permissões.
 */
@UseGuards(AuthGuard('jwt'), EmployeeRestrictionsGuard)
@Controller('permission-profiles')
export class PermissionProfilesController {
  constructor(private permissionProfilesService: PermissionProfilesService) {}

  @Get()
  get(@Req() req: RequestWithUser) {
    return this.permissionProfilesService.getForOwner(req.user.userId);
  }

  @Put()
  @RestrictEmployee('funcionarios')
  update(@Body() dto: UpdatePermissionProfileDto, @Req() req: RequestWithUser) {
    return this.permissionProfilesService.update(req.user.userId, dto);
  }
}
