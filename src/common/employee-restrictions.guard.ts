import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestWithUser } from '../types/request-with-user.js';
import { RESTRICT_EMPLOYEE_KEY } from './restrict-employee.decorator.js';
import { PermissionProfilesService } from '../permission-profiles/permission-profiles.service.js';

/**
 * Trava de permissão de funcionário na API — espelho da matriz da UI.
 *
 * O guard só age quando o handler está marcado com `@RestrictEmployee(...)`;
 * rotas sem a metadata passam livremente (leitura de listas, baixa de
 * contagem, movimentações etc.). Funcionário restrito = `employeeId`
 * presente e papel diferente de 'admin'; dono e funcionário ADM não são
 * afetados. O `AuthGuard('jwt')` roda antes (aplicado na mesma
 * `@UseGuards`), então `req.user` sempre existe aqui.
 *
 * Quando o decorator carrega uma chave de permissão (ex. `'cadastros'`),
 * o guard consulta a matriz de permissões POR PERFIL do dono
 * (`PermissionProfilesService`): chave `true` libera, qualquer outro caso
 * nega (default-deny). Sem chave, o handler permanece sempre restrito —
 * a matriz histórica (padrões de `EMPLOYEE_DEFAULTS`) é reproduzida pelos
 * próprios controllers.
 */
@Injectable()
export class EmployeeRestrictionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private permissionProfiles: PermissionProfilesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<string | boolean | undefined>(
      RESTRICT_EMPLOYEE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!permission) return true;

    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (user?.employeeId && user?.role !== 'admin') {
      // Sem chave explícita: sempre restrito (comportamento histórico).
      if (permission === true) {
        throw new ForbiddenException('Acesso restrito para funcionário');
      }
      const allowed = await this.permissionProfiles.isAllowed(user.userId, permission);
      if (!allowed) {
        throw new ForbiddenException('Acesso restrito para funcionário');
      }
    }
    return true;
  }
}
