import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class DisassembleStockDto {
  @ApiProperty({
    description: 'ID of the parent item being disassembled',
    example: 1,
  })
  @IsNotEmpty()
  @IsInt()
  @Type(() => Number)
  parentItemId: number;

  @ApiProperty({
    description: 'Number of parent units to disassemble',
    example: 2,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity: number;

  @ApiProperty({
    description: 'Optional note for this movement',
    example: 'Scrapped units broken down for parts',
    required: false,
  })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({
    description: 'ID of the user who performed the disassembly',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  createdBy?: number;
}
