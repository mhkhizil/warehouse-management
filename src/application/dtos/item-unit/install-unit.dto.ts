import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class InstallUnitDto {
  @ApiProperty({
    description: 'ID of the serialized parent unit this unit is installed in',
    example: 42,
  })
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  parentUnitId: number;
}
