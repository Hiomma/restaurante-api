import { IsString, IsNotEmpty, IsOptional, IsNumber, IsDateString, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class PortioningOutputDto {
  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsString()
  @IsNotEmpty()
  productName: string;

  @IsNumber()
  portionsCount: number;

  @IsNumber()
  @IsOptional()
  portionWeightGrams?: number;
}

export class CreatePortioningDto {
  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsString()
  @IsNotEmpty()
  productName: string;

  /**
   * Matéria-prima real usada no porcionamento. O frontend envia o produto
   * do item escaneado; `productId/productName` acima podem conter o produto
   * de saída (legado), o que fazia o relatório rejeitar o registro.
   */
  @IsString()
  @IsOptional()
  rawProductId?: string;

  @IsString()
  @IsOptional()
  rawProductName?: string;

  @IsNumber()
  rawWeightGrams: number;

  @IsNumber()
  cleanWeightGrams: number;

  @IsNumber()
  lossGrams: number;

  @IsNumber()
  @IsOptional()
  lossPercentage?: number;

  @IsNumber()
  @IsOptional()
  gainGrams?: number;

  @IsString()
  @IsOptional()
  supplier?: string;

  @IsNumber()
  @IsOptional()
  portionsCount?: number;

  @IsNumber()
  @IsOptional()
  portionWeightGrams?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @ArrayMinSize(0)
  @Type(() => PortioningOutputDto)
  outputs?: PortioningOutputDto[];

  @IsDateString()
  date: string;

  @IsString()
  @IsOptional()
  lote?: string;

  /** Lote de origem da matéria-prima (informado na entrada/recebimento). */
  @IsString()
  @IsOptional()
  rawLote?: string;

  /**
   * Código do lote interno do porcionamento (`BATCH-PORT-...`) — o mesmo
   * gravado nas etiquetas criadas, para o relatório ligar o porcionamento
   * às suas etiquetas/estoque.
   */
  @IsString()
  @IsOptional()
  batchId?: string;

  @IsString()
  @IsOptional()
  employeeName?: string;
}

export class UpdatePortioningDto {
  @IsNumber()
  @IsOptional()
  rawWeightGrams?: number;

  @IsNumber()
  @IsOptional()
  cleanWeightGrams?: number;

  @IsNumber()
  @IsOptional()
  lossGrams?: number;

  @IsNumber()
  @IsOptional()
  lossPercentage?: number;

  @IsNumber()
  @IsOptional()
  gainGrams?: number;

  @IsString()
  @IsOptional()
  supplier?: string;

  @IsNumber()
  @IsOptional()
  portionsCount?: number;

  @IsNumber()
  @IsOptional()
  portionWeightGrams?: number;

  @IsString()
  @IsOptional()
  lote?: string;

  @IsString()
  @IsOptional()
  rawLote?: string;

  @IsString()
  @IsOptional()
  employeeName?: string;
}
