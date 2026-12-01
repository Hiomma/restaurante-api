import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { connect } from 'mongoose';
import { getConnectionToken } from '@nestjs/mongoose';
import { AppModule } from '../app.module.js';

/**
 * Portioning snapshots: a loss report shows the RAW input material, so every
 * portioning stores two snapshots:
 *   - `rawProduct` — the input matière-prima (dto.productId/productName)
 *   - `product`    — the final product (first entry of `outputs` when there
 *                    are outputs, the input product otherwise)
 *
 * Runs against the local MongoDB used in development; skipped gracefully
 * when it is unreachable.
 */
jest.setTimeout(30000);

const dbUri = `mongodb://${process.env.DATABASE_USER || 'admin'}:${
  process.env.DATABASE_PASSWORD || 'secret123'
}@${process.env.DATABASE_HOST || 'localhost'}:${
  process.env.DATABASE_PORT || '27017'
}/${process.env.DATABASE_NAME || 'restaurante'}?authSource=admin`;

const stamp = Date.now();
const username = `spec-portion-${stamp}`;

describe('Portioning raw product snapshot API', () => {
  let app: INestApplication;
  let http: any;
  let accessToken: string;
  let mongoUp = true;

  beforeAll(async () => {
    try {
      const probe = await connect(dbUri, { serverSelectionTimeoutMS: 2000 });
      await probe.disconnect();
    } catch {
      mongoUp = false;
      // eslint-disable-next-line no-console
      console.warn('MongoDB unreachable — skipping portioning rawProduct tests.');
      return;
    }

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    // Mirror main.ts so validation behaves exactly like production.
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = app.getHttpServer();

    const register = await request(http)
      .post('/auth/register')
      .send({ name: 'Spec Porcionamento', username, password: 'senha1234' })
      .expect(201);
    accessToken = register.body.access_token;
  });

  afterAll(async () => {
    if (!mongoUp || !app) return;
    const connection = app.get(getConnectionToken());
    await connection.collection('portionings').deleteMany({
      'rawProduct.productName': {
        $in: ['Matéria Prima Spec', 'Matéria Prima Simples Spec', 'Bruta Cascata Spec'],
      },
    });
    await connection.collection('stockitems').deleteMany({
      'product.productId': { $regex: '-cascata-spec$' },
    });
    await connection.collection('stockitemremovals').deleteMany({
      productId: { $regex: '-cascata-spec$' },
    });
    await connection.collection('stockmovements').deleteMany({
      'product.productId': { $regex: '-cascata-spec$' },
    });
    await connection.collection('users').deleteOne({ username });
    await app.close();
  });

  const itDb = (name: string, fn: () => Promise<void>) =>
    it(name, async () => {
      if (!mongoUp) return;
      await fn();
    });

  const auth = () => ({ Authorization: `Bearer ${accessToken}` });

  itDb('stores the input raw material in rawProduct and the final product in product', async () => {
    const created = await request(http)
      .post('/portionings')
      .set(auth())
      .send({
        productId: 'raw-portion-spec',
        productName: 'Matéria Prima Spec',
        rawWeightGrams: 1000,
        cleanWeightGrams: 900,
        lossGrams: 100,
        date: '2026-10-16',
        outputs: [
          {
            productId: 'final-portion-spec',
            productName: 'Produto Final Spec',
            portionsCount: 4,
          },
        ],
      })
      .expect(201);

    expect(created.body.rawProduct).toBeDefined();
    expect(created.body.rawProduct.productId).toBe('raw-portion-spec');
    expect(created.body.rawProduct.productName).toBe('Matéria Prima Spec');

    expect(created.body.product).toBeDefined();
    expect(created.body.product.productId).toBe('final-portion-spec');
    expect(created.body.product.productName).toBe('Produto Final Spec');

    expect(created.body.outputs).toHaveLength(1);
    expect(created.body.outputs[0].productName).toBe('Produto Final Spec');
  });

  itDb('records rawProduct even for a portioning without outputs', async () => {
    const created = await request(http)
      .post('/portionings')
      .set(auth())
      .send({
        productId: 'raw-portion-simple',
        productName: 'Matéria Prima Simples Spec',
        rawWeightGrams: 500,
        cleanWeightGrams: 450,
        lossGrams: 50,
        date: '2026-10-16',
      })
      .expect(201);

    expect(created.body.rawProduct).toBeDefined();
    expect(created.body.rawProduct.productName).toBe('Matéria Prima Simples Spec');
    expect(created.body.product.productName).toBe('Matéria Prima Simples Spec');
    expect(created.body.outputs).toHaveLength(0);
  });

  /**
   * Reversão em cascata da exclusão (matriz: porcionamentoDelete — só ADM).
   * Apagado o porcionamento, o lote inteiro deixa de existir: etiquetas
   * geradas somem SEM tombstone, a matéria-prima volta ao estoque e as
   * movimentações do lote somem — enquanto dados de OUTRO lote (recebimento)
   * permanecem intocados.
   */
  itDb('deleting a portioning reverts its batch: labels, raw and movements', async () => {
    const batchId = `BATCH-PORT-${stamp}`;
    const recvBatchId = `BATCH-RECV-${stamp}`;

    // Matéria-prima em estoque, como no recebimento (lote do RECEBIMENTO).
    const raw = await request(http)
      .post('/stock-items')
      .set(auth())
      .send({
        productId: 'bruta-cascata-spec',
        productName: 'Bruta Cascata Spec',
        type: 'raw',
        weightGrams: 2000,
        manipulationDate: '2026-11-24',
        expiryDate: '2026-12-01',
        batchId: recvBatchId,
      })
      .expect(201);

    // Porcionamento com lote interno.
    const portioning = await request(http)
      .post('/portionings')
      .set(auth())
      .send({
        productId: 'porcionado-cascata-spec',
        productName: 'Porcionado Cascata Spec',
        rawProductId: 'bruta-cascata-spec',
        rawProductName: 'Bruta Cascata Spec',
        rawWeightGrams: 2000,
        cleanWeightGrams: 1800,
        lossGrams: 200,
        date: '2026-11-24',
        batchId,
        outputs: [
          {
            productId: 'porcionado-cascata-spec',
            productName: 'Porcionado Cascata Spec',
            portionsCount: 6,
            portionWeightGrams: 300,
          },
        ],
      })
      .expect(201);

    // A UI marca a bruta escaneada como usada + lote do PORCIONAMENTO
    // (sobrescreve o lote de recebimento — page.tsx l.515).
    await request(http)
      .put(`/stock-items/${raw.body._id}`)
      .set(auth())
      .send({ status: 'used', batchId })
      .expect(200);

    // Etiqueta gerada A (ativa) e B (baixada antes da exclusão → tombstone).
    const labelA = await request(http)
      .post('/stock-items')
      .set(auth())
      .send({
        productId: 'porcionado-cascata-spec',
        productName: 'Porcionado Cascata Spec',
        type: 'portioned',
        weightGrams: 300,
        manipulationDate: '2026-11-24',
        expiryDate: '2026-12-01',
        batchId,
      })
      .expect(201);

    const labelB = await request(http)
      .post('/stock-items')
      .set(auth())
      .send({
        productId: 'porcionado-cascata-spec',
        productName: 'Porcionado Cascata Spec',
        type: 'portioned',
        weightGrams: 300,
        manipulationDate: '2026-11-24',
        expiryDate: '2026-12-01',
        batchId,
      })
      .expect(201);

    await request(http)
      .delete(`/stock-items/${labelB.body._id}`)
      .set(auth())
      .query({ destination: 'Cozinha' })
      .expect(200);

    // Etiqueta de OUTRO lote que não pode ser atingida pela cascata.
    const foreignLabel = await request(http)
      .post('/stock-items')
      .set(auth())
      .send({
        productId: 'porcionado-cascata-spec',
        productName: 'Porcionado Cascata Spec',
        type: 'portioned',
        weightGrams: 300,
        manipulationDate: '2026-11-24',
        expiryDate: '2026-12-01',
        batchId: `BATCH-PORT-OTHER-${stamp}`,
      })
      .expect(201);

    // Movimentações: entrada e perda DO LOTE + uma do RECEBIMENTO (outro lote).
    await request(http)
      .post('/stock-movements')
      .set(auth())
      .send({
        productId: 'porcionado-cascata-spec',
        productName: 'Porcionado Cascata Spec',
        movementType: 'entry',
        quantity: 6,
        weightGrams: 1800,
        itemType: 'portioned',
        reason: `Porcionamento — Lote L123 — 6 porções de 300g — Spec — ${batchId}`,
        date: '2026-11-24',
      })
      .expect(201);

    await request(http)
      .post('/stock-movements')
      .set(auth())
      .send({
        productId: 'bruta-cascata-spec',
        productName: 'Bruta Cascata Spec',
        movementType: 'exit',
        quantity: 1,
        weightGrams: 2000,
        itemType: 'raw',
        reason: `Porcionamento — Lote L123 — Perda: 200g (10.0%) — Spec — ${batchId}`,
        date: '2026-11-24',
      })
      .expect(201);

    const recvMovement = await request(http)
      .post('/stock-movements')
      .set(auth())
      .send({
        productId: 'bruta-cascata-spec',
        productName: 'Bruta Cascata Spec',
        movementType: 'entry',
        quantity: 1,
        weightGrams: 2000,
        itemType: 'raw',
        reason: `Recebimento — NF 123 — ${recvBatchId}`,
        date: '2026-11-24',
      })
      .expect(201);

    // Exclusão em cascata.
    await request(http)
      .delete(`/portionings/${portioning.body._id}`)
      .set(auth())
      .expect(200);

    // Porcionamento não existe mais.
    await request(http)
      .get(`/portionings/${portioning.body._id}`)
      .set(auth())
      .expect(404);

    // Etiqueta ativa do lote apagada; a de OUTRO lote permanece.
    await request(http)
      .get(`/stock-items/${labelA.body._id}`)
      .set(auth())
      .expect(404);
    const survivor = await request(http)
      .get(`/stock-items/${foreignLabel.body._id}`)
      .set(auth())
      .expect(200);
    expect(survivor.body.batchId).toBe(`BATCH-PORT-OTHER-${stamp}`);

    // A matéria-prima reativa: in_stock e sem o lote do porcionamento.
    const rawAfter = await request(http)
      .get(`/stock-items/${raw.body._id}`)
      .set(auth())
      .expect(200);
    expect(rawAfter.body.status).toBe('in_stock');
    expect(rawAfter.body.batchId).toBeFalsy();

    // O tombstone da etiqueta B (baixada antes da exclusão) também saiu:
    // o QR dela volta a responder 404 em vez de 410 "já usada".
    await request(http).get(`/stock-items/qr/${labelB.body.qrCode}`).set(auth()).expect(404);

    // Movimentações do lote somem; a do RECEBIMENTO (outro lote) sobrevive.
    const movements = await request(http).get('/stock-movements').set(auth()).expect(200);
    const reasons = (movements.body as Array<{ reason?: string }>).map((m) => m.reason);
    expect(reasons.some((r) => r?.includes(batchId))).toBe(false);
    expect(
      (movements.body as Array<{ _id: string }>).some((m) => m._id === recvMovement.body._id),
    ).toBe(true);
  });
});
