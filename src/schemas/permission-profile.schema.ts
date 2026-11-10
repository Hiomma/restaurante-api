import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/**
 * Matriz de permissões POR PERFIL (espelhada na aba "Permissões" do
 * cadastro de Funcionários).
 *
 * Cada documento guarda os toggles do perfil "Funcionário" (`employee`):
 * chave de permissão → liberada (true) ou negada (false). O perfil
 * "Admin" é sempre acesso total e não é armazenado.
 *
 * Um documento por dono (tenant): `owner` único. Quando não existe
 * documento, valem os padrões de `EMPLOYEE_DEFAULTS` no serviço — que
 * reproduzem exatamente a matriz histórica da API.
 */
@Schema({ timestamps: true, collection: 'permissionprofiles' })
export class PermissionProfile {
  /** Toggles do perfil "Funcionário": chave de permissão → boolean. */
  @Prop({ type: Object, default: {} })
  employee: Record<string, boolean>;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  owner: Types.ObjectId;
}

export type PermissionProfileDocument = HydratedDocument<PermissionProfile>;
export const PermissionProfileSchema = SchemaFactory.createForClass(PermissionProfile);
