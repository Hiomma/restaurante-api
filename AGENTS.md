# restaurante-api

Backend do **SIETIMA** — NestJS 11 + MongoDB (Mongoose 7), autenticação JWT.

## Commands

- `npm run start:dev` — watch em `http://localhost:3000` (`PORT` sobrescreve).
- `npm test` — Jest, specs em `src/**/*.spec.ts`; `npm run test:e2e` para o `test/`.
- `npm run lint` / `npm run build`.
- `docker compose up` — API + Mongo 7 com as variáveis de produção.
- Env: `DATABASE_USER/PASSWORD/HOST/PORT/NAME`, `JWT_SECRET`, `CORS_ORIGIN` (padrão `http://localhost:3001`, lista separada por vírgula). `postinstall` roda `patch-package` — `npm install` normal.

## Layout — um módulo por domínio

`src/<modulo>/` com `*.module.ts`, `*.controller.ts`, `*.service.ts` e o schema Mongoose em `src/schemas/`. Tudo é registrado em `src/app.module.ts` — módulo novo entra lá.

- `products` — cadastro (categoria `Materia Prima` | `Porcionado`, unidade `kg`|`l`, grupo, validade, `allowLooseLabel`, `minPortionedQuantity` e `portionWeightGrams` — peso da porção usado só na previsão de produção da UI).
- `portionings` — porcionamentos: lote gerado, `rawLote` (lote de origem da matéria-prima) e `outputs` (produtos gerados).
- `stock-items` — as etiquetas: QR único por restaurante, **gerado no servidor** quando o DTO não envia (`stock-items.service.ts`).
- `stock-movements` — entradas, movimentações, baixas e devoluções.
- `movement-destinations` — destinos de mover/baixar (também os motivos de baixa).
- `suppliers`, `groups`, `employees`, `agenda-items`, `users`, `auth`, `permission-profiles`.
- `downloads` — `GET /downloads/brinquedoteca-printer.zip`, o instalador do serviço de impressão compartilhado (o mesmo zip da Brinquedoteca, sincronizado do release `Hiomma/brinquedoteca-printer-service`). **Rota protegida por `AuthGuard('jwt')`**: a UI baixa com um fetch autenticado (`downloadPrinterService` em `lib/printService.ts` da UI), nunca com `<a href>` — sem sessão responde 401. Espelho de `brinquedoteca-api/src/downloads/`; as duas cópias mudam juntas. Env: `DOWNLOADS_DIR`, `PRINTER_AUTO_UPDATE`, `PRINTER_GITHUB_TOKEN`, `PRINTER_RELEASES_URL`.

## Conventions

- **Tenancy**: todo documento tem `owner` (ObjectId do dono) e as consultas são escopadas por ele — schema novo sem `owner` vaza dados entre contas.
- **Permissões**: `EMPLOYEE_DEFAULTS` em `permission-profiles/permission-profiles.service.ts` é a matriz do perfil funcionário, aplicada por `common/employee-restrictions.guard.ts` e espelhada em `lib/permissions.ts` da UI — mudar os dois.
- **Validação**: `ValidationPipe({ whitelist: true, transform: true })` global (`src/main.ts`) — campo de DTO sem decorator é descartado em silêncio.
- **Rate limit**: `/auth/login` e `/auth/register` ficam em 50 req/15min; o resto da API em 1000.
- **Tombstone de etiqueta baixada**: `stock-item-removal` guarda a etiqueta excluída para que a consulta por QR responda "já usada" (`owner` no lookup).

## Agent skills

### Issue tracker

Issues live in GitHub Issues at Hiomma/restaurante-api. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at repo root). See `docs/agents/domain.md`.
