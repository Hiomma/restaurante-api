import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { connect } from 'mongoose';
import { getConnectionToken } from '@nestjs/mongoose';
import { AppModule } from '../app.module.js';

/**
 * Permissões por perfil (aba "Permissões" do cadastro de Funcionários).
 *
 * A matriz salva em `GET/PUT /permission-profiles` vale para o perfil
 * "Funcionário" e é consultada pelo guard em cada rota `@RestrictEmployee
 * (chave)`:
 *
 *   - sem matriz salva → padrões históricos (tudo restrito → 403);
 *   - matriz com a chave `true` → o funcionário passa a acessar a rota;
 *   - matriz revogada (chave `false`) → 403 de volta (cache invalidado);
 *   - um funcionário nunca promove ninguém a Admin (sem escalada);
 *   - o próprio funcionário não edita a matriz (PUT → 403 por padrão).
 *
 * Roda contra o MongoDB local de desenvolvimento; é pulado graciosamente
 * quando inacessível.
 */
jest.setTimeout(60000);

const dbUri = `mongodb://${process.env.DATABASE_USER || 'admin'}:${
  process.env.DATABASE_PASSWORD || 'secret123'
}@${process.env.DATABASE_HOST || 'localhost'}:${
  process.env.DATABASE_PORT || '27017'
}/${process.env.DATABASE_NAME || 'restaurante'}?authSource=admin`;

const stamp = Date.now();
const owner = { username: `spec-prof-owner-${stamp}`, password: 'senha1234', token: '' };
const empCreds = { username: `spec-prof-emp-${stamp}`, password: 'senha1234' };
let empToken = '';

const productDto = {
  name: 'Produto Perfil Spec',
  group: 'Grupo Customizado Perfil Spec',
  storageMethod: 'Refrigerado',
  shelfLifeDays: 7,
};

async function login(http: any, username: string, password: string) {
  const res = await request(http)
    .post('/auth/login')
    .send({ username, password })
    .expect(201);
  return res.body.access_token as string;
}

describe('Permission profiles API (permissões por perfil)', () => {
  let app: INestApplication;
  let http: any;
  let mongoUp = true;

  beforeAll(async () => {
    try {
      const probe = await connect(dbUri, { serverSelectionTimeoutMS: 2000 });
      await probe.disconnect();
    } catch {
      mongoUp = false;
      // eslint-disable-next-line no-console
      console.warn('MongoDB unreachable — skipping permission profile tests.');
      return;
    }

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = app.getHttpServer();

    const register = await request(http)
      .post('/auth/register')
      .send({ name: 'Spec Perfil', username: owner.username, password: owner.password })
      .expect(201);
    owner.token = register.body.access_token;

    await request(http)
      .post('/employees')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Funcionário Perfil Spec',
        username: empCreds.username,
        password: empCreds.password,
        role: 'employee',
      })
      .expect(201);

    empToken = await login(http, empCreds.username, empCreds.password);
  });

  afterAll(async () => {
    if (!mongoUp || !app) return;
    const connection = app.get(getConnectionToken());
    const me = await request(http).get('/users/me').set(authOwner()).expect(200);
    await connection.collection('products').deleteMany({ name: productDto.name });
    await connection.collection('permissionprofiles').deleteMany({ owner: me.body._id });
    await connection.collection('employees').deleteMany({ username: { $regex: '^spec-prof-' } });
    await connection.collection('users').deleteMany({ username: { $regex: '^spec-prof-' } });
    await app.close();
  });

  const itDb = (name: string, fn: () => Promise<void>) =>
    it(name, async () => {
      if (!mongoUp) return;
      await fn();
    });

  const authEmp = () => ({ Authorization: `Bearer ${empToken}` });
  const authOwner = () => ({ Authorization: `Bearer ${owner.token}` });

  itDb('GET returns the historical defaults for the employee profile', async () => {
    const res = await request(http).get('/permission-profiles').set(authOwner()).expect(200);
    expect(res.body.employee.cadastros).toBe(false);
    expect(res.body.employee.relatorios).toBe(false);
    expect(res.body.employee.recebimento).toBe(true);
    expect(res.body.employee.funcionarios).toBe(false);
  });

  itDb('the employee cannot edit the matrix by default (PUT → 403)', async () => {
    await request(http)
      .put('/permission-profiles')
      .set(authEmp())
      .send({ employee: { cadastros: true } })
      .expect(403);
  });

  itDb('granting keys lets the employee through the guarded routes', async () => {
    await request(http)
      .put('/permission-profiles')
      .set(authOwner())
      .send({ employee: { cadastros: true, funcionarios: true } })
      .expect(200);

    // Cadastros liberado → inclusive com grupo customizado (o @IsIn antigo
    // do DTO rejeitava nomes fora da lista fixa com 400).
    const created = await request(http)
      .post('/products')
      .set(authEmp())
      .send(productDto)
      .expect(201);
    expect(created.body._id).toBeDefined();

    // Funcionários liberado → a lista deixa de ser 403.
    await request(http).get('/employees').set(authEmp()).expect(200);

    // ...mas um funcionário jamais promove a Admin (sem escalada).
    const promoted = await request(http)
      .post('/employees')
      .set(authEmp())
      .send({
        name: 'Tentativa Admin Spec',
        username: `spec-prof-admin-${stamp}`,
        password: 'senha1234',
        role: 'admin',
      })
      .expect(201);
    expect(promoted.body.role).toBe('employee');
  });

  itDb('revoking a key blocks the route again (cache invalidated)', async () => {
    await request(http)
      .put('/permission-profiles')
      .set(authOwner())
      .send({ employee: { cadastros: false, funcionarios: true } })
      .expect(200);

    await request(http).post('/products').set(authEmp()).send(productDto).expect(403);
    // GET de produtos é livre; a escrita é que voltou a ser negada.
    await request(http).get('/products').set(authEmp()).expect(200);
  });

  itDb('owner still has full access regardless of the matrix', async () => {
    await request(http).post('/products').set(authOwner()).send(productDto).expect(201);
    await request(http).get('/employees').set(authOwner()).expect(200);
  });
});
