import { IsObject, IsOptional } from 'class-validator';

export class UpdatePermissionProfileDto {
  /**
   * Toggles do perfil "Funcionário" (chave de permissão → boolean).
   * Chaves desconhecidas e valores não boolean são descartados no serviço.
   */
  @IsObject()
  @IsOptional()
  employee?: Record<string, boolean>;
}
