import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ timestamps: true })
export class Product {
  @Prop({ required: true })
  name: string;

  /**
   * Nome do grupo — os grupos são cadastrados livremente (Cadastros →
   * Grupos). O `enum` fixo antigo rejeitava qualquer grupo customizado.
   */
  @Prop({ required: true })
  group: string;

  @Prop({ default: 'Materia Prima', enum: ['Materia Prima', 'Porcionado'] })
  category: string;

  @Prop({ required: true, enum: ['Refrigerado', 'Congelado', 'Temperatura Ambiente', 'Camara Fria'] })
  storageMethod: string;

  @Prop({ required: true })
  shelfLifeDays: number;

  @Prop({ default: 0 })
  minQuantity: number;

  /** Unidade da quantidade mínima e de medição do produto. */
  @Prop({ default: 'kg', enum: ['kg', 'l'] })
  unit: 'kg' | 'l';

  @Prop({ default: 0 })
  minPortionedQuantity: number;

  @Prop({ default: 0 })
  consumeAfterOpeningDays: number;

  @Prop({ type: Types.ObjectId, ref: 'Group' })
  groupId?: Types.ObjectId;

  /** Permite gerar etiqueta avulsa para este produto (impressão fora da produção). */
  @Prop({ default: false })
  allowLooseLabel: boolean;

  /**
   * Peso da porção final em gramas — usado APENAS na previsão de produção,
   * nunca nos cálculos de porcionamento. Opcional (null quando não informado).
   */
  @Prop({ type: Number, required: false, default: null })
  portionWeightGrams?: number | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  owner: Types.ObjectId;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
