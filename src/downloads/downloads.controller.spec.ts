import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Server } from 'http';
import { Test } from '@nestjs/testing';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import request from 'supertest';
import { DownloadsController } from './downloads.controller.js';
import { DownloadsService, PRINTER_ZIP } from './downloads.service.js';

/** Espelho minimo do `AuthGuard('jwt')`: exige o cabecalho da sessao. */
class BearerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
    }>();
    // Sem sessao o `AuthGuard('jwt')` real responde 401 (o passport), por isso
    // lanca UnauthorizedException em vez de devolver false (que seria 403).
    if (!req.headers.authorization) throw new UnauthorizedException();
    return true;
  }
}

const AUTH = { Authorization: 'Bearer session-token' };

describe('DownloadsController', () => {
  let app: INestApplication;
  let tempDir: string;
  const originalFetch = global.fetch;

  const server = (): Server => app.getHttpServer() as Server;

  const zipPath = (): string => path.join(tempDir, PRINTER_ZIP);

  beforeAll(async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'rest-downloads-'));
    const moduleRef = await Test.createTestingModule({
      controllers: [DownloadsController],
      providers: [DownloadsService],
    })
      .overrideGuard(AuthGuard('jwt'))
      .useClass(BearerGuard)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    process.env.DOWNLOADS_DIR = tempDir;
    process.env.PRINTER_AUTO_UPDATE = '0';
  });

  afterAll(async () => {
    await app.close();
    delete process.env.DOWNLOADS_DIR;
    delete process.env.PRINTER_AUTO_UPDATE;
    global.fetch = originalFetch;
    rmSync(tempDir, { recursive: true, force: true });
  });

  afterEach(() => {
    if (existsSync(zipPath())) rmSync(zipPath());
    if (existsSync(`${zipPath()}.tag`)) rmSync(`${zipPath()}.tag`);
    global.fetch = originalFetch;
  });

  it('returns 404 when the installer is missing', async () => {
    await request(server())
      .get('/downloads/brinquedoteca-printer.zip')
      .set(AUTH)
      .expect(404);
  });

  it('serves the zip as attachment when present', async () => {
    writeFileSync(zipPath(), Buffer.from('fake-zip-content'));

    const res = await request(server())
      .get('/downloads/brinquedoteca-printer.zip')
      .set(AUTH)
      .expect(200);

    expect(res.headers['content-type']).toContain('zip');
    expect(res.headers['content-disposition']).toContain(
      'attachment; filename="brinquedoteca-printer.zip"',
    );
    // resposta por sessao: um cache compartilhado nao pode guarda-la
    expect(res.headers['cache-control']).toContain('private');
  });

  it('rejects an anonymous request with 401', async () => {
    writeFileSync(zipPath(), Buffer.from('fake-zip-content'));

    await request(server())
      .get('/downloads/brinquedoteca-printer.zip')
      .expect(401);
  });

  it('returns 404 for other download names', async () => {
    await request(server()).get('/downloads/malware.exe').set(AUTH).expect(404);
  });

  it('never contacts GitHub when auto-update is disabled', async () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    await request(server())
      .get('/downloads/brinquedoteca-printer.zip')
      .set(AUTH)
      .expect(404);

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
