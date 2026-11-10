import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { EmployeesService } from './employees.service.js';
import { CreateEmployeeDto, UpdateEmployeeDto } from '../dto/employee.dto.js';
import { RequestWithUser } from '../types/request-with-user.js';
import { scopeOf } from '../types/scope.js';
import { EmployeeRestrictionsGuard } from '../common/employee-restrictions.guard.js';
import { RestrictEmployee } from '../common/restrict-employee.decorator.js';

@UseGuards(AuthGuard('jwt'), EmployeeRestrictionsGuard)
@Controller('employees')
export class EmployeesController {
  constructor(private employeesService: EmployeesService) {}

  /**
   * Funcionário com a permissão `funcionarios` na matriz pode gerenciar a
   * equipe, MAS nunca promover alguém a Admin — a promoção é exclusiva do
   * dono/ADM (evita escalada de privilégio a partir da própria matriz).
   */
  private restrictRole<T extends { role?: string }>(dto: T, req: RequestWithUser): T {
    if (req.user.employeeId && req.user.role !== 'admin' && dto.role) {
      return { ...dto, role: 'employee' };
    }
    return dto;
  }

  @Post()
  @RestrictEmployee('funcionarios')
  create(@Body() dto: CreateEmployeeDto, @Req() req: RequestWithUser) {
    return this.employeesService.create(this.restrictRole(dto, req), req.user.userId);
  }

  @Get()
  @RestrictEmployee('funcionarios')
  findAll(@Req() req: RequestWithUser) {
    return this.employeesService.findAll(scopeOf(req.user));
  }

  @Get(':id')
  @RestrictEmployee('funcionarios')
  findOne(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.employeesService.findById(id, scopeOf(req.user));
  }

  @Put(':id')
  @RestrictEmployee('funcionarios')
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto, @Req() req: RequestWithUser) {
    return this.employeesService.update(id, this.restrictRole(dto, req), scopeOf(req.user));
  }

  @Delete(':id')
  @RestrictEmployee('funcionarios')
  remove(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.employeesService.remove(id, scopeOf(req.user));
  }
}
