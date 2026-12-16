import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  username: string;

  @Prop({ required: true })
  password: string;

  @Prop({ default: 'admin', enum: ['admin', 'user'] })
  role: string;

  @Prop()
  imagePath: string;

  @Prop({ type: Object, default: {} })
  company: {
    name?: string;
    cnpj?: string;
    address?: string;
    phone?: string;
    /** IP da máquina que roda o printer-service (vazio = 127.0.0.1). */
    printerServiceIp?: string;
  };

  @Prop({ type: Types.ObjectId, ref: 'User' })
  owner: Types.ObjectId;
}

export const UserSchema = SchemaFactory.createForClass(User);
