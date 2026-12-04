import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  StockMovement,
  StockMovementLine,
  StockMoveType,
} from '../../../generated/prisma/client';

export class StockMovementLineResponseDto {
  @ApiProperty({ description: 'Movement line ID', example: 1 })
  id: number;

  @ApiProperty({
    description: 'ID of the component item moved',
    example: 12,
  })
  componentItemId: number;

  @ApiProperty({
    description: 'Component units moved on this line',
    example: 8,
  })
  quantity: number;

  @ApiProperty({
    description: 'ID of the stock row the units were taken from / added to',
    example: 3,
    nullable: true,
  })
  stockId: number | null;

  @ApiProperty({
    description: 'Stock quantity before the movement',
    example: 20,
  })
  quantityBefore: number;

  @ApiProperty({
    description: 'Stock quantity after the movement',
    example: 12,
  })
  quantityAfter: number;

  constructor(partial: Partial<StockMovementLine>) {
    Object.assign(this, partial);
  }
}

export class StockMovementResponseDto {
  @ApiProperty({ description: 'Stock movement ID', example: 1 })
  id: number;

  @ApiProperty({
    description: 'Movement type',
    enum: StockMoveType,
    example: StockMoveType.ASSEMBLE,
  })
  type: StockMoveType;

  @ApiProperty({ description: 'Parent item ID', example: 1 })
  parentItemId: number;

  @ApiProperty({
    description: 'Number of parent units assembled/disassembled',
    example: 2,
  })
  quantity: number;

  @ApiProperty({
    description: 'Optional note',
    example: 'Monthly production batch',
    nullable: true,
  })
  note: string | null;

  @ApiProperty({
    description: 'User who performed the movement',
    example: 1,
    nullable: true,
  })
  createdBy: number | null;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2023-01-01T00:00:00Z',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Component lines of this movement',
    type: [StockMovementLineResponseDto],
  })
  @Type(() => StockMovementLineResponseDto)
  lines: StockMovementLineResponseDto[];

  constructor(
    partial: Partial<StockMovement> & { lines?: Partial<StockMovementLine>[] },
  ) {
    Object.assign(this, partial);

    if (partial.lines) {
      this.lines = partial.lines.map(
        (line) => new StockMovementLineResponseDto(line),
      );
    }
  }
}
