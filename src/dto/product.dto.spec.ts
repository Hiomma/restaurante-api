/**
 * Coverage for the optional `portionWeightGrams` field of the product
 * registration (Peso da porção, em gramas):
 *   - optional: absent or null is valid (campo opcional/nullable);
 *   - integer grams >= 0 (used ONLY in the production forecast, never in
 *     portioning calculations).
 * Pure class-validator/mongoose assertions — no database needed.
 */
import 'reflect-metadata';
import { validate } from 'class-validator';
import { model } from 'mongoose';
import { CreateProductDto, UpdateProductDto } from './product.dto';
import { ProductSchema } from '../schemas/product.schema';

const baseCreate = {
  name: 'Frango Porcionado',
  group: 'Aves',
  storageMethod: 'Refrigerado',
  shelfLifeDays: 7,
};

const baseUpdate = { name: 'Frango Porcionado' };

const validateCreate = (fields: Record<string, unknown>) =>
  validate(Object.assign(new CreateProductDto(), baseCreate, fields));

const validateUpdate = (fields: Record<string, unknown>) =>
  validate(Object.assign(new UpdateProductDto(), baseUpdate, fields));

describe('CreateProductDto — portionWeightGrams', () => {
  it('accepts a product without portionWeightGrams (campo opcional)', async () => {
    expect(await validateCreate({})).toHaveLength(0);
  });

  it('accepts a null portionWeightGrams (nullable)', async () => {
    expect(await validateCreate({ portionWeightGrams: null })).toHaveLength(0);
  });

  it('accepts an integer >= 0', async () => {
    expect(await validateCreate({ portionWeightGrams: 150 })).toHaveLength(0);
    expect(await validateCreate({ portionWeightGrams: 0 })).toHaveLength(0);
  });

  it('rejects a negative value', async () => {
    const errors = await validateCreate({ portionWeightGrams: -10 });
    expect(errors.map((e) => e.property)).toContain('portionWeightGrams');
  });

  it('rejects a non-integer value', async () => {
    const errors = await validateCreate({ portionWeightGrams: 12.5 });
    expect(errors.map((e) => e.property)).toContain('portionWeightGrams');
  });
});

describe('UpdateProductDto — portionWeightGrams', () => {
  it('accepts an update without the field', async () => {
    expect(await validateUpdate({})).toHaveLength(0);
  });

  it('rejects a negative value', async () => {
    const errors = await validateUpdate({ portionWeightGrams: -1 });
    expect(errors.map((e) => e.property)).toContain('portionWeightGrams');
  });
});

describe('product schema — portionWeightGrams', () => {
  it('declares an optional number field defaulting to null', () => {
    const path = ProductSchema.path('portionWeightGrams');
    expect(path).toBeDefined();
    expect(path.instance).toBe('Number');
    expect(path.options.required).toBeFalsy();
  });

  it('defaults the field to null on a new product document', () => {
    const ProductModel = model('Product', ProductSchema);
    const doc = new ProductModel({
      name: 'Frango Porcionado',
      group: 'Aves',
      storageMethod: 'Refrigerado',
      shelfLifeDays: 7,
    });
    expect(doc.portionWeightGrams).toBeNull();
  });
});
