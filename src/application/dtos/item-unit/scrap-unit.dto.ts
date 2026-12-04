import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ScrapUnitDto {
  @ApiProperty({
    description: 'Reason why the unit is scrapped',
    example: 'Cracked engine block',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
