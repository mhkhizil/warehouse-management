import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import {
  ItemUnit,
  ItemUnitStatus,
} from '../../../generated/prisma/client';

export class ItemUnitResponseDto {
  @ApiProperty({ description: 'Unit ID', example: 1 })
  id: number;

  @ApiProperty({ description: 'Item ID the unit belongs to', example: 3 })
  itemId: number;

  @ApiProperty({ description: 'Serial number of the unit', example: 'ENG-0001' })
  serialNumber: string;

  @ApiProperty({
    description: 'Current status of the unit',
    enum: ItemUnitStatus,
    example: ItemUnitStatus.IN_STOCK,
  })
  status: ItemUnitStatus;

  @ApiProperty({
    description: 'Parent unit ID when the unit is installed inside another unit',
    example: null,
    nullable: true,
  })
  parentUnitId: number | null;

  @ApiProperty({
    description: 'Transaction item ID when the unit has been sold',
    example: null,
    nullable: true,
  })
  soldTransactionItemId: number | null;

  @ApiProperty({
    description: 'Free form remarks, e.g. the scrap reason',
    example: null,
    nullable: true,
  })
  remarks: string | null;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2024-01-01T00:00:00.000Z',
  })
  createdAt: Date;

  constructor(partial: ItemUnit) {
    this.id = partial.id;
    this.itemId = partial.itemId;
    this.serialNumber = partial.serialNumber;
    this.status = partial.status;
    this.parentUnitId = partial.parentUnitId ?? null;
    this.soldTransactionItemId = partial.soldTransactionItemId ?? null;
    this.remarks = partial.remarks ?? null;
    this.createdAt = partial.createdAt;
  }
}

export class ListItemUnitsQueryDto {
  @ApiProperty({
    description: 'Only return units with this status',
    enum: ItemUnitStatus,
    required: false,
  })
  @IsOptional()
  @IsEnum(ItemUnitStatus)
  status?: ItemUnitStatus;
}
