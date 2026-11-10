import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  PermissionProfile,
  PermissionProfileSchema,
} from '../schemas/permission-profile.schema.js';
import { PermissionProfilesService } from './permission-profiles.service.js';
import { PermissionProfilesController } from './permission-profiles.controller.js';

/**
 * Módulo global: o {@link PermissionProfilesService} é injetado também no
 * {@link EmployeeRestrictionsGuard}, aplicado em controllers de outros
 * módulos — o export global evita importar este módulo em todos eles.
 */
@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PermissionProfile.name, schema: PermissionProfileSchema },
    ]),
  ],
  controllers: [PermissionProfilesController],
  providers: [PermissionProfilesService],
  exports: [PermissionProfilesService],
})
export class PermissionProfilesModule {}
