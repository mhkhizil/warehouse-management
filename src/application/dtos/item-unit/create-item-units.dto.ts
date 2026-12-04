import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsString } from 'class-validator';

export class CreateItemUnitsDto {
  @ApiProperty({
    description: 'Serial numbers of the physical units to register',
    example: ['ENG-0001', 'ENG-0002'],
    type: [String],
  })
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  serials: string[];
}
