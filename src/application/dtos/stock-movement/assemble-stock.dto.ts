import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class AssembleComponentDto {
  @ApiProperty({
    description: 'ID of the component item to consume',
    example: 12,
  })
  @IsNotEmpty()
  @IsInt()
  @Type(() => Number)
  componentItemId: number;

  @ApiProperty({
    description:
      'Total component units to consume for the whole assembly operation',
    example: 8,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity: number;
}

export class AssembleStockDto {
  @ApiProperty({
    description: 'ID of the parent item being assembled',
    example: 1,
  })
  @IsNotEmpty()
  @IsInt()
  @Type(() => Number)
  parentItemId: number;

  @ApiProperty({
    description: 'Number of parent units to assemble',
    example: 2,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity: number;

  @ApiProperty({
    description:
      'Overrides for optional bill-of-materials components (quantity is the total to consume)',
    type: [AssembleComponentDto],
    required: false,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssembleComponentDto)
  components?: AssembleComponentDto[];

  @ApiProperty({
    description: 'Optional note for this movement',
    example: 'Monthly production batch',
    required: false,
  })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({
    description: 'ID of the user who performed the assembly',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  createdBy?: number;
}
