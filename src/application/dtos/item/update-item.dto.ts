import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateItemDto } from './create-item.dto';
import { IsEnum, IsOptional, IsNumber, IsPositive } from 'class-validator';
import { ItemTrackingMode } from '../../../generated/prisma/client';

export class UpdateItemDto extends PartialType(CreateItemDto) {
  @ApiProperty({
    description:
      'Stock quantity to update (if you want to update quantity directly)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  stockQuantity?: number;

  @ApiProperty({
    description:
      'How the item stock is tracked: QUANTITY (aggregate count) or SERIAL (individual units)',
    enum: ItemTrackingMode,
    example: ItemTrackingMode.SERIAL,
    required: false,
  })
  @IsOptional()
  @IsEnum(ItemTrackingMode)
  trackingMode?: ItemTrackingMode;
}
