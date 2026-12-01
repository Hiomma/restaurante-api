import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Portioning, PortioningSchema } from '../schemas/portioning.schema.js';
import { StockItem, StockItemSchema } from '../schemas/stock-item.schema.js';
import {
  StockItemRemoval,
  StockItemRemovalSchema,
} from '../schemas/stock-item-removal.schema.js';
import { StockMovement, StockMovementSchema } from '../schemas/stock-movement.schema.js';
import { PortioningsService } from './portionings.service.js';
import { PortioningsController } from './portionings.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Portioning.name, schema: PortioningSchema },
      // Reversão em cascata da exclusão: etiquetas geradas (sem tombstone),
      // tombstones do lote, movimentações do lote e reativação da bruta.
      { name: StockItem.name, schema: StockItemSchema },
      { name: StockItemRemoval.name, schema: StockItemRemovalSchema },
      { name: StockMovement.name, schema: StockMovementSchema },
    ]),
  ],
  controllers: [PortioningsController],
  providers: [PortioningsService],
  exports: [PortioningsService],
})
export class PortioningsModule {}
