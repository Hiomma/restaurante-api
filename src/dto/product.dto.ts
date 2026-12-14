import { IsString, IsNotEmpty, IsOptional, IsIn, IsNumber, IsBoolean, IsMongoId, IsInt, Min } from 'class-validator';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  /**
   * Nome do grupo — os grupos são cadastrados livremente em Cadastros →
   * Grupos (antes havia um `@IsIn` com 11 valores fixos que rejeitava
   * qualquer grupo customizado com 400, fazendo o cadastro de produto
   * "não salvar").
   */
  @IsString()
  @IsNotEmpty()
  group: string;

  @IsMongoId()
  @IsOptional()
  groupId?: string;

  @IsBoolean()
  @IsOptional()
  allowLooseLabel?: boolean;

  @IsString()
  @IsOptional()
  @IsIn(['Materia Prima', 'Porcionado'])
  category?: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['Refrigerado', 'Congelado', 'Temperatura Ambiente', 'Camara Fria'])
  storageMethod: string;

  @IsNumber()
  shelfLifeDays: number;

  @IsNumber()
  @IsOptional()
  minQuantity?: number;

  @IsString()
  @IsOptional()
  @IsIn(['kg', 'l'])
  unit?: 'kg' | 'l';

  @IsNumber()
  @IsOptional()
  minPortionedQuantity?: number;

  @IsNumber()
  @IsOptional()
  consumeAfterOpeningDays?: number;

  /**
   * Peso da porção final em gramas (inteiro >= 0) — opcional, usado apenas
   * na previsão de produção (nunca nos cálculos de porcionamento).
   */
  @IsInt()
  @Min(0)
  @IsOptional()
  portionWeightGrams?: number;
}

export class UpdateProductDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  group?: string;

  @IsMongoId()
  @IsOptional()
  groupId?: string;

  @IsBoolean()
  @IsOptional()
  allowLooseLabel?: boolean;

  @IsString()
  @IsOptional()
  @IsIn(['Materia Prima', 'Porcionado'])
  category?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Refrigerado', 'Congelado', 'Temperatura Ambiente', 'Camara Fria'])
  storageMethod?: string;

  @IsNumber()
  @IsOptional()
  shelfLifeDays?: number;

  @IsNumber()
  @IsOptional()
  minQuantity?: number;

  @IsString()
  @IsOptional()
  @IsIn(['kg', 'l'])
  unit?: 'kg' | 'l';

  @IsNumber()
  @IsOptional()
  minPortionedQuantity?: number;

  @IsNumber()
  @IsOptional()
  consumeAfterOpeningDays?: number;

  /**
   * Peso da porção final em gramas (inteiro >= 0) — opcional, usado apenas
   * na previsão de produção (nunca nos cálculos de porcionamento).
   */
  @IsInt()
  @Min(0)
  @IsOptional()
  portionWeightGrams?: number;
}
