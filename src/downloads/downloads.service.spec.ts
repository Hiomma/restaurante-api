import { Logger } from '@nestjs/common';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { DownloadsService, PRINTER_ZIP } from './downloads.service.js';

type FetchMock = jest.Mock<
  Promise<Response>,
  [string | URL, RequestInit?]
>;

describe('DownloadsService', () => {
  let tempDir: string;
  let service: DownloadsService;
  const originalFetch = global.fetch;

  const zipPath = (): string => path.join(tempDir, PRINTER_ZIP);
  const tagPath = (): string => `${zipPath()}.tag`;

  const mockFetch = (): FetchMock =>
    jest.fn<Promise<Response>, [string | URL, RequestInit?]>();

  const jsonResponse = (body: unknown): Response =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  const zipResponse = (content: string): Response => new Response(content);

  const release = (tag: string, assetUrl = 'https://api.github.com/assets/1') =>
    jsonResponse({
      tag_name: tag,
      assets: [{ name: PRINTER_ZIP, url: assetUrl }],
    });

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'rest-downloads-'));
    process.env.DOWNLOADS_DIR = tempDir;
    delete process.env.PRINTER_AUTO_UPDATE;
    delete process.env.PRINTER_GITHUB_TOKEN;
    delete process.env.PRINTER_RELEASES_URL;
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    service = new DownloadsService();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.DOWNLOADS_DIR;
    delete process.env.PRINTER_AUTO_UPDATE;
    delete process.env.PRINTER_GITHUB_TOKEN;
    delete process.env.PRINTER_RELEASES_URL;
    jest.restoreAllMocks();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('downloads the installer when it is missing', async () => {
    const fetchMock = mockFetch()
      .mockResolvedValueOnce(release('v1.0.1'))
      .mockResolvedValueOnce(zipResponse('new-zip'));
    global.fetch = fetchMock as unknown as typeof fetch;

    const file = await service.prepare();

    expect(file).toBe(zipPath());
    expect(readFileSync(zipPath(), 'utf8')).toBe('new-zip');
    expect(readFileSync(tagPath(), 'utf8')).toBe('v1.0.1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.github.com/assets/1');
  });

  it('keeps the cached zip when the release tag is unchanged', async () => {
    writeFileSync(zipPath(), 'cached-zip');
    writeFileSync(tagPath(), 'v1.0.1');
    const fetchMock = mockFetch().mockResolvedValueOnce(release('v1.0.1'));
    global.fetch = fetchMock as unknown as typeof fetch;

    const file = await service.prepare();
    await service.drain();

    expect(file).toBe(zipPath());
    expect(readFileSync(zipPath(), 'utf8')).toBe('cached-zip');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('re-downloads when the release tag changes', async () => {
    writeFileSync(zipPath(), 'old-zip');
    writeFileSync(tagPath(), 'v1.0.1');
    const fetchMock = mockFetch()
      .mockResolvedValueOnce(release('v1.0.2'))
      .mockResolvedValueOnce(zipResponse('fresh-zip'));
    global.fetch = fetchMock as unknown as typeof fetch;

    await service.prepare();
    await service.drain();

    expect(readFileSync(zipPath(), 'utf8')).toBe('fresh-zip');
    expect(readFileSync(tagPath(), 'utf8')).toBe('v1.0.2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns null when the zip is missing and GitHub is unreachable', async () => {
    const fetchMock = mockFetch().mockRejectedValue(new Error('offline'));
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(service.prepare()).resolves.toBeNull();
    expect(existsSync(zipPath())).toBe(false);
    await service.drain();
  });

  it('keeps serving the cached zip when GitHub is unreachable', async () => {
    writeFileSync(zipPath(), 'cached-zip');
    const fetchMock = mockFetch().mockRejectedValue(new Error('offline'));
    global.fetch = fetchMock as unknown as typeof fetch;

    const file = await service.prepare();
    await service.drain();

    expect(file).toBe(zipPath());
    expect(readFileSync(zipPath(), 'utf8')).toBe('cached-zip');
  });

  it('never calls GitHub when auto-update is disabled', async () => {
    process.env.PRINTER_AUTO_UPDATE = '0';
    const fetchMock = mockFetch();
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(service.prepare()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throttles release checks to one per interval', async () => {
    writeFileSync(zipPath(), 'cached-zip');
    writeFileSync(tagPath(), 'v1.0.1');
    const fetchMock = mockFetch().mockResolvedValue(release('v1.0.1'));
    global.fetch = fetchMock as unknown as typeof fetch;

    await service.prepare();
    await service.drain();
    await service.prepare();
    await service.drain();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the GitHub token when one is configured', async () => {
    process.env.PRINTER_GITHUB_TOKEN = 'secret-token';
    const fetchMock = mockFetch()
      .mockResolvedValueOnce(release('v1.0.1'))
      .mockResolvedValueOnce(zipResponse('zip'));
    global.fetch = fetchMock as unknown as typeof fetch;

    await service.prepare();
    await service.drain();

    const [releaseUrl, releaseInit] = fetchMock.mock.calls[0];
    expect(releaseUrl as string).toContain('/releases/latest');
    expect(
      (releaseInit?.headers as unknown as Record<string, string>).Authorization,
    ).toBe('Bearer secret-token');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.github.com/assets/1');
  });
});
