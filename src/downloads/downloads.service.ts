import { Injectable, Logger } from '@nestjs/common';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { readFile, rename, rm, writeFile } from 'fs/promises';
import * as path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

export const PRINTER_ZIP = 'brinquedoteca-printer.zip';

const DEFAULT_RELEASES_URL =
  'https://api.github.com/repos/Hiomma/brinquedoteca-printer-service/releases/latest';
const DEFAULT_ASSET_URL =
  `https://github.com/Hiomma/brinquedoteca-printer-service/` +
  `releases/latest/download/${PRINTER_ZIP}`;

/** How often the cached zip is checked against the latest release. */
const CHECK_INTERVAL_MS = 5 * 60_000;
const CHECK_TIMEOUT_MS = 5_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;

type LatestRelease = { tag: string; url: string };

/**
 * Mantém `downloads/brinquedoteca-printer.zip` sincronizado com o último
 * release do `brinquedoteca-printer-service` (o mesmo zip da Brinquedoteca — o
 * serviço de impressão é compartilhado entre os dois sistemas). O zip não está
 * no git, então o asset do release é a única fonte automática.
 *
 * Espelho de `brinquedoteca-api/src/downloads/downloads.service.ts` — as duas
 * cópias mudam juntas.
 *
 * Env:
 * - `DOWNLOADS_DIR`          diretório do zip (padrão `<cwd>/downloads`)
 * - `PRINTER_AUTO_UPDATE`    `0`/`false` desliga toda chamada ao GitHub
 * - `PRINTER_GITHUB_TOKEN`   obrigatório enquanto o repositório é privado
 * - `PRINTER_RELEASES_URL`   sobrescreve o endpoint releases/latest (testes)
 */
@Injectable()
export class DownloadsService {
  private readonly logger = new Logger(DownloadsService.name);
  private lastCheckAt = 0;
  private refreshInFlight: Promise<void> | null = null;

  zipPath(): string {
    const dir =
      process.env.DOWNLOADS_DIR || path.join(process.cwd(), 'downloads');
    return path.join(dir, PRINTER_ZIP);
  }

  /**
   * Devolve o caminho do instalador, baixando-o primeiro quando ainda não
   * existe em disco. Um zip já em cache é servido na hora enquanto um refresh
   * atrás de um throttle verifica se saiu release novo. Nunca lança: uma
   * falha do GitHub mantém o que está em cache (e devolve null sem cache).
   */
  async prepare(): Promise<string | null> {
    const file = this.zipPath();
    if (existsSync(file)) {
      this.refreshIfStale();
      return file;
    }
    if (!this.autoUpdateEnabled() || !this.isDue()) return null;
    await this.refresh();
    return existsSync(file) ? file : null;
  }

  private autoUpdateEnabled(): boolean {
    const value = process.env.PRINTER_AUTO_UPDATE;
    return value !== '0' && value?.toLowerCase() !== 'false';
  }

  private isDue(): boolean {
    return Date.now() - this.lastCheckAt >= CHECK_INTERVAL_MS;
  }

  private refreshIfStale(): void {
    if (!this.autoUpdateEnabled() || !this.isDue()) return;
    void this.refresh();
  }

  refresh(): Promise<void> {
    if (this.refreshInFlight) return this.refreshInFlight;
    const task = this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    this.refreshInFlight = task;
    return task;
  }

  /** Espera o refresh em voo (testes / encerramento gracioso). */
  async drain(): Promise<void> {
    while (this.refreshInFlight) {
      await this.refreshInFlight;
    }
  }

  private async doRefresh(): Promise<void> {
    if (!this.autoUpdateEnabled()) return;
    this.lastCheckAt = Date.now();
    try {
      const release = await this.fetchLatestRelease();
      const file = this.zipPath();
      const cachedTag = await this.readCachedTag();
      if (existsSync(file) && cachedTag && cachedTag === release.tag) return;

      this.logger.log(
        `Baixando ${PRINTER_ZIP} (${release.tag || 'latest'})...`,
      );
      await this.downloadTo(release.url, file);
      await this.writeCachedTag(release.tag || 'latest');
      this.logger.log(`${PRINTER_ZIP} atualizado (${release.tag})`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Falha ao atualizar ${PRINTER_ZIP}: ${message}`);
    }
  }

  private async fetchLatestRelease(): Promise<LatestRelease> {
    const url = process.env.PRINTER_RELEASES_URL || DEFAULT_RELEASES_URL;
    const response = await fetch(url, {
      headers: this.githubHeaders('application/vnd.github+json'),
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`GitHub releases respondeu ${response.status}`);
    }
    const data = (await response.json()) as {
      tag_name?: string;
      assets?: { name: string; url?: string; browser_download_url?: string }[];
    };
    const asset = data.assets?.find((entry) => entry.name === PRINTER_ZIP);
    return {
      tag: data.tag_name ?? '',
      // A url da API aceita o token (repositório privado); a url do navegador
      // só serve de fallback para repositório público.
      url: asset?.url || asset?.browser_download_url || DEFAULT_ASSET_URL,
    };
  }

  private async downloadTo(url: string, dest: string): Promise<void> {
    const response = await fetch(url, {
      headers: this.githubHeaders('application/octet-stream'),
      redirect: 'follow',
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!response.ok || !response.body) {
      throw new Error(`download falhou (${response.status})`);
    }
    const dir = path.dirname(dest);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

    const tmp = `${dest}.tmp`;
    try {
      await pipeline(
        Readable.fromWeb(
          response.body as unknown as import('stream/web').ReadableStream,
        ),
        createWriteStream(tmp),
      );
      await rename(tmp, dest);
    } catch (error) {
      await rm(tmp, { force: true });
      throw error;
    }
  }

  private githubHeaders(accept: string): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: accept,
      'User-Agent': 'restaurante-api',
    };
    const token = process.env.PRINTER_GITHUB_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  private tagFilePath(): string {
    return `${this.zipPath()}.tag`;
  }

  private async readCachedTag(): Promise<string | null> {
    try {
      return (await readFile(this.tagFilePath(), 'utf8')).trim();
    } catch {
      return null;
    }
  }

  private async writeCachedTag(tag: string): Promise<void> {
    await writeFile(this.tagFilePath(), tag, 'utf8');
  }
}
