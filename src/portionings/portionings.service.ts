import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Portioning, PortioningDocument } from '../schemas/portioning.schema.js';
import { StockItem, StockItemDocument } from '../schemas/stock-item.schema.js';
import {
  StockItemRemoval,
  StockItemRemovalDocument,
} from '../schemas/stock-item-removal.schema.js';
import { StockMovement, StockMovementDocument } from '../schemas/stock-movement.schema.js';
import { CreatePortioningDto, UpdatePortioningDto } from '../dto/portioning.dto.js';
import { Scope, ownerFilter, idFilter } from '../types/scope.js';

@Injectable()
export class PortioningsService {
  constructor(
    @InjectModel(Portioning.name)
    private portioningModel: Model<PortioningDocument>,
    @InjectModel(StockItem.name)
    private stockItemModel: Model<StockItemDocument>,
    @InjectModel(StockItemRemoval.name)
    private removalModel: Model<StockItemRemovalDocument>,
    @InjectModel(StockMovement.name)
    private movementModel: Model<StockMovementDocument>,
  ) {}

  async create(dto: CreatePortioningDto, ownerId: string): Promise<PortioningDocument> {
    const lossPercentage = dto.rawWeightGrams > 0
      ? (dto.lossGrams / dto.rawWeightGrams) * 100
      : 0;

    const validOutputs = (dto.outputs || []).filter(
      (o) => o.productId && o.portionsCount > 0,
    );

    let portionsCount = dto.portionsCount || 0;
    let portionWeightGrams = portionsCount > 0
      ? Math.round(dto.cleanWeightGrams / portionsCount)
      : 0;
    let outputs: any[] = [];

    if (validOutputs.length > 0) {
      portionsCount = validOutputs.reduce((sum, o) => sum + o.portionsCount, 0);
      portionWeightGrams = portionsCount > 0
        ? Math.round(dto.cleanWeightGrams / portionsCount)
        : 0;
      outputs = validOutputs.map((o) => ({
        productId: o.productId,
        productName: o.productName,
        portionsCount: o.portionsCount,
        portionWeightGrams:
          o.portionWeightGrams && o.portionWeightGrams > 0
            ? Math.round(o.portionWeightGrams)
            : portionWeightGrams,
      }));
    }

    const primaryProduct = outputs.length > 0
      ? { productId: outputs[0].productId, productName: outputs[0].productName }
      : { productId: dto.productId, productName: dto.productName };

    const portioning = new this.portioningModel({
      product: primaryProduct,
      // Matéria-prima de entrada — `rawProductId/rawProductName` quando
      // enviados (produto do item escaneado), com fallback para o legado
      // `dto.productId/productName`, que pode conter o produto de saída.
      rawProduct: {
        productId: dto.rawProductId || dto.productId,
        productName: dto.rawProductName || dto.productName,
      },
      outputs,
      rawWeightGrams: dto.rawWeightGrams,
      cleanWeightGrams: dto.cleanWeightGrams,
      lossGrams: dto.lossGrams,
      lossPercentage,
      portionsCount,
      portionWeightGrams,
      gainGrams: Math.max(0, dto.cleanWeightGrams - dto.rawWeightGrams),
      supplier: dto.supplier,
      date: dto.date,
      lote: dto.lote,
      rawLote: dto.rawLote,
      batchId: dto.batchId,
      employeeName: dto.employeeName,
      owner: new Types.ObjectId(ownerId),
    });
    return portioning.save();
  }

  async findAll(scope: Scope): Promise<PortioningDocument[]> {
    return this.portioningModel
      .find(ownerFilter(scope))
      .sort({ date: -1 })
      .exec();
  }

  async findById(id: string, scope: Scope): Promise<PortioningDocument> {
    const portioning = await this.portioningModel.findOne(idFilter(id, scope)).exec();
    if (!portioning) throw new NotFoundException('Portioning not found');
    return portioning;
  }

  async update(id: string, dto: UpdatePortioningDto, scope: Scope): Promise<PortioningDocument> {
    const portioning = await this.portioningModel
      .findOneAndUpdate(idFilter(id, scope), dto, { new: true })
      .exec();
    if (!portioning) throw new NotFoundException('Portioning not found');
    return portioning;
  }

  /**
   * Exclusão com reversão EM CASCATA do lote gerado pelo porcionamento
   * (matriz de permissões: `porcionamentoDelete` — só ADM/dono; o guard
   * bloqueia o funcionário restrito antes de chegar aqui).
   *
   * Quando o registro tem `batchId` (`BATCH-PORT-...` — o mesmo gravado nas
   * etiquetas e nas movimentações do lote):
   *  1. as etiquetas GERADAS por ele são apagadas com `deleteMany` direto,
   *     SEM tombstone — a reversão não é uma baixa, a etiqueta simplesmente
   *     deixa de existir e o QR volta a responder 404;
   *  2. tombstones de etiquetas do lote já baixadas também saem: senão a aba
   *     "Devolver" recriaria etiqueta de um porcionamento excluído (lote
   *     órfão). Baixas de matéria-prima não são afetadas;
   *  3. as movimentações do lote são apagadas — o schema não tem `batchId`,
   *     o código aparece no `reason` (mesmo código que a tela de Histórico
   *     lê). O match é pelo código EXATO deste lote: recebimentos usam
   *     `BATCH-RECV-...` e nunca são tocados;
   *  4. a matéria-prima escaneada volta ao estoque (`used` + lote →
   *     `in_stock`, vínculo limpo — o porcionamento sobrescreveu o lote de
   *     recebimento na hora de marcar `used`).
   *
   * Sem `batchId` (registros legados) não há como identificar os dados
   * relacionados: apenas o porcionamento é apagado, como antes.
   * Tudo escopado por `owner`.
   */
  async remove(id: string, scope: Scope): Promise<void> {
    const portioning = await this.portioningModel.findOne(idFilter(id, scope)).exec();
    if (!portioning) throw new NotFoundException('Portioning not found');

    const owner = ownerFilter(scope);
    const batchId = portioning.batchId;

    if (batchId) {
      // 1. Etiquetas ativas do lote: apagadas sem passar pela baixa
      //    (um tombstone aqui faria o QR responder "já usada" para uma
      //    etiqueta que a reversão apagou).
      await this.stockItemModel
        .deleteMany({ ...owner, type: 'portioned', batchId })
        .exec();

      // 2. Tombstones do lote já baixados (só etiquetas GERADAS: baixas de
      //    matéria-prima permanecem como histórico próprio).
      await this.removalModel
        .deleteMany({ ...owner, type: 'portioned', batchId })
        .exec();

      // 3. Movimentações cujo `reason` carrega o código do lote. O `(?![0-9])`
      //    evita casar por prefixo com um eventual lote de timestamp maior.
      const escaped = batchId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await this.movementModel
        .deleteMany({ ...owner, reason: new RegExp(`${escaped}(?![0-9])`, 'i') })
        .exec();

      // 4. Matéria-prima reativada: o porcionamento marcou `used` + este lote.
      await this.stockItemModel
        .updateMany(
          { ...owner, type: 'raw', status: 'used', batchId },
          { $set: { status: 'in_stock' }, $unset: { batchId: '' } },
        )
        .exec();
    }

    // 5. Por último o próprio porcionamento: se algo acima falhar, ele
    //    permanece e a exclusão pode ser tentada de novo sem perda parcial
    //    silenciosa do registro-mãe.
    await this.portioningModel.deleteOne({ _id: portioning._id }).exec();
  }
}
