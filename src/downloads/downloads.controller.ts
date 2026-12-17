import {
  Controller,
  Get,
  NotFoundException,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { DownloadsService, PRINTER_ZIP } from './downloads.service.js';

/**
 * O instalador do serviço de impressão só sai para um usuário AUTENTICADO
 * (JWT da sessão do SIETIMA) — a rota da Brinquedoteca é pública e este é o
 * espelho autenticado dela para os usuários do restaurante. A UI baixa com um
 * fetch autenticado (o axios envia o `Authorization`): um `<a href>` não manda
 * cabeçalho e cairia aqui com 401.
 */
@UseGuards(AuthGuard('jwt'))
@Controller('downloads')
export class DownloadsController {
  constructor(private readonly downloads: DownloadsService) {}

  @Get(PRINTER_ZIP)
  async download(@Res() res: Response) {
    const file = await this.downloads.prepare();
    if (!file) {
      throw new NotFoundException(
        'Instalador do serviço de impressão indisponível',
      );
    }
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${PRINTER_ZIP}"`,
    );
    // `private`: a resposta é por sessão — um cache compartilhado (proxy/CDN)
    // não pode guardar um arquivo entregue com token.
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(file, (err) => {
      if (err) {
        if (!res.headersSent) {
          res.status(404).json({
            message: 'Instalador do serviço de impressão indisponível',
          });
        } else {
          res.destroy(err);
        }
      }
    });
  }
}
