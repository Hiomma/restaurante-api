import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class StockMovementProductSnapshot {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true })
  productName: string;
}

export const StockMovementProductSnapshotSchema = SchemaFactory.createForClass(StockMovementProductSnapshot);

@Schema({ timestamps: true })
export class StockMovement {
  @Prop({ type: StockMovementProductSnapshotSchema, required: true })
  product: StockMovementProductSnapshot;

  @Prop({ required: true, enum: ['entry', 'exit', 'move'] })
  movementType: string;

  @Prop({ required: true })
  quantity: number;

  @Prop()
  weightGrams: number;

  @Prop({ enum: ['raw', 'portioned'] })
  itemType: string;

  @Prop()
  reason: string;

  /** Destino da movimentação (Mover/Baixar/Contagem), quando houver. */
  @Prop()
  destination: string;

  /**
   * Lote da etiqueta envolvida (lote do porcionamento, da entrada ou da
   * etiqueta avulsa). Permite filtrar movimentações por lote nas telas de
   * Histórico/Relatórios; registros antigos podem não ter o campo.
   */
  @Prop()
  lote: string;

  /** Usuário que realizou a movimentação (nome de exibição). */
  @Prop()
  userName: string;

  @Prop({ required: true })
  date: Date;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  owner: Types.ObjectId;
}

export type StockMovementDocument = HydratedDocument<StockMovement>;
export const StockMovementSchema = SchemaFactory.createForClass(StockMovement);
