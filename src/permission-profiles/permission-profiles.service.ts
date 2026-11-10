import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  PermissionProfile,
  PermissionProfileDocument,
} from '../schemas/permission-profile.schema.js';
import { UpdatePermissionProfileDto } from '../dto/permission-profile.dto.js';

/**
 * Chaves de permissão aceitas na matriz — mesmas chaves expostas na UI
 * (`useAccess`). Qualquer outra chave enviada é descartada.
 */
export const PERMISSION_KEYS = [
  'dashboard',
  'recebimento',
  'movimentacoes',
  'historico',
  'porcionamentoCreate',
  'porcionamentoDelete',
  'estoqueView',
  'estoqueExport',
  'estoqueDelete',
  'agendaView',
  'agendaEdit',
  'cadastros',
  'funcionarios',
  'relatorios',
  'changePassword',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

/**
 * Padrões do perfil "Funcionário" — reproduzem EXATAMENTE a matriz
 * histórica da API/guard (documentada em `employee-permissions.spec.ts`):
 * visualização livre, ações restritas negadas. Enquanto o dono não salva
 * uma matriz, o comportamento do sistema não muda.
 */
export const EMPLOYEE_DEFAULTS: Record<PermissionKey, boolean> = {
  dashboard: true,
  recebimento: true,
  movimentacoes: true,
  historico: true,
  porcionamentoCreate: true,
  porcionamentoDelete: false,
  estoqueView: true,
  estoqueExport: false,
  estoqueDelete: false,
  agendaView: true,
  agendaEdit: false,
  cadastros: false,
  funcionarios: false,
  relatorios: false,
  changePassword: false,
};

/** TTL do cache em memória (evita um findOne por request restrito). */
const CACHE_TTL_MS = 10_000;

interface CacheEntry {
  employee: Record<string, boolean>;
  expiresAt: number;
}

@Injectable()
export class PermissionProfilesService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @InjectModel(PermissionProfile.name)
    private permissionProfileModel: Model<PermissionProfileDocument>,
  ) {}

  /** Matriz efetiva do dono: defaults mesclados com o documento salvo. */
  async getEmployeeMatrix(ownerId: string): Promise<Record<string, boolean>> {
    const cached = this.cache.get(ownerId);
    if (cached && cached.expiresAt > Date.now()) return cached.employee;

    const doc = await this.permissionProfileModel
      .findOne({ owner: new Types.ObjectId(ownerId) })
      .exec();
    const employee: Record<string, boolean> = { ...EMPLOYEE_DEFAULTS };
    const saved = (doc?.employee ?? {}) as Record<string, unknown>;
    for (const key of PERMISSION_KEYS) {
      if (typeof saved[key] === 'boolean') employee[key] = saved[key];
    }

    this.cache.set(ownerId, { employee, expiresAt: Date.now() + CACHE_TTL_MS });
    return employee;
  }

  /**
   * Um funcionário restrito só é liberado quando a chave está explicitamente
   * `true` na matriz; chave desconhecida ou ausente → negado (default-deny).
   */
  async isAllowed(ownerId: string, key: string): Promise<boolean> {
    const matrix = await this.getEmployeeMatrix(ownerId);
    return matrix[key] === true;
  }

  /** Lê a matriz para exibição/edição na UI (perfil Admin implícito: total). */
  async getForOwner(ownerId: string): Promise<{ employee: Record<string, boolean> }> {
    return { employee: await this.getEmployeeMatrix(ownerId) };
  }

  async update(
    ownerId: string,
    dto: UpdatePermissionProfileDto,
  ): Promise<{ employee: Record<string, boolean> }> {
    // Whitelist: só chaves conhecidas e valores boolean entram no banco.
    const employee: Record<string, boolean> = {};
    const incoming = (dto.employee ?? {}) as Record<string, unknown>;
    for (const key of PERMISSION_KEYS) {
      if (typeof incoming[key] === 'boolean') employee[key] = incoming[key];
    }

    await this.permissionProfileModel
      .findOneAndUpdate(
        { owner: new Types.ObjectId(ownerId) },
        { $set: { employee } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();

    this.invalidate(ownerId);
    return { employee: await this.getEmployeeMatrix(ownerId) };
  }

  invalidate(ownerId: string): void {
    this.cache.delete(ownerId);
  }
}
