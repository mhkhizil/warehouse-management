import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsPositive, Min } from 'class-validator';
import { Item, ItemTrackingMode } from '../../../generated/prisma/client';
import { ItemComponentWithItem } from '../../../domain/interfaces/repositories/item-component.repository.interface';

export class AddItemComponentDto {
  @ApiProperty({
    description: 'ID of the item used as a component of the parent item',
    example: 12,
  })
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  componentItemId: number;

  @ApiProperty({
    description: 'Quantity of the component required per one parent unit',
    example: 4,
    default: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity?: number = 1;

  @ApiProperty({
    description: 'Whether the component is only consumed on demand',
    example: false,
    default: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isOptional?: boolean = false;

  @ApiProperty({
    description: 'Order of the component inside the bill of materials',
    example: 0,
    default: 0,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  sortOrder?: number = 0;
}

export class ComponentItemSummaryDto {
  @ApiProperty({ description: 'Component item ID', example: 12 })
  id: number;

  @ApiProperty({ description: 'Component item name', example: 'Piston Ring' })
  name: string;

  @ApiProperty({
    description: 'Component item brand',
    example: 'Toyota',
    nullable: true,
  })
  brand: string | null;

  @ApiProperty({
    description: 'Component item type',
    example: 'Engine Part',
    nullable: true,
  })
  type: string | null;

  @ApiProperty({ description: 'Component item price', example: 25.5 })
  price: number;

  @ApiProperty({
    description: 'Whether the component item can be sold on its own',
    example: false,
  })
  isSellable: boolean;

  constructor(partial: Partial<Item>) {
    this.id = partial.id;
    this.name = partial.name;
    this.brand = partial.brand ?? null;
    this.type = partial.type ?? null;
    this.price = partial.price;
    this.isSellable = partial.isSellable;
  }
}

export class ItemComponentResponseDto {
  @ApiProperty({ description: 'Bill of materials line ID', example: 1 })
  id: number;

  @ApiProperty({ description: 'Parent item ID', example: 3 })
  parentItemId: number;

  @ApiProperty({ description: 'Component item ID', example: 12 })
  componentItemId: number;

  @ApiProperty({
    description: 'Quantity of the component required per one parent unit',
    example: 4,
  })
  quantity: number;

  @ApiProperty({
    description: 'Whether the component is only consumed on demand',
    example: false,
  })
  isOptional: boolean;

  @ApiProperty({
    description: 'Order inside the bill of materials',
    example: 0,
  })
  sortOrder: number;

  @ApiProperty({
    description: 'Component item summary',
    type: ComponentItemSummaryDto,
  })
  @Type(() => ComponentItemSummaryDto)
  componentItem: ComponentItemSummaryDto;

  @ApiProperty({
    description: 'Current stock quantity of the component item',
    example: 40,
  })
  onHand: number;

  constructor(partial: ItemComponentWithItem & { onHand?: number }) {
    this.id = partial.id;
    this.parentItemId = partial.parentItemId;
    this.componentItemId = partial.componentItemId;
    this.quantity = partial.quantity;
    this.isOptional = partial.isOptional;
    this.sortOrder = partial.sortOrder;
    this.componentItem = new ComponentItemSummaryDto(partial.componentItem);
    this.onHand = partial.onHand ?? 0;
  }
}

export class ItemAvailabilityComponentDto {
  @ApiProperty({ description: 'Component item ID', example: 12 })
  componentItemId: number;

  @ApiProperty({ description: 'Component item name', example: 'Piston Ring' })
  name: string;

  @ApiProperty({
    description: 'Quantity of the component required per one parent unit',
    example: 4,
  })
  requiredPerUnit: number;

  @ApiProperty({
    description: 'Whether the component is only consumed on demand',
    example: false,
  })
  isOptional: boolean;

  @ApiProperty({
    description: 'Current stock quantity of the component item',
    example: 40,
  })
  onHand: number;

  @ApiProperty({
    description:
      'How many parent units can be built from this component alone (0 for optional components)',
    example: 10,
  })
  buildable: number;

  constructor(partial: ItemAvailabilityComponentDto) {
    this.componentItemId = partial.componentItemId;
    this.name = partial.name;
    this.requiredPerUnit = partial.requiredPerUnit;
    this.isOptional = partial.isOptional;
    this.onHand = partial.onHand;
    this.buildable = partial.buildable;
  }
}

export class ItemAvailabilityResponseDto {
  @ApiProperty({ description: 'Parent item ID', example: 3 })
  parentItemId: number;

  @ApiProperty({
    description: 'How the parent item stock is tracked',
    enum: ItemTrackingMode,
    example: ItemTrackingMode.QUANTITY,
  })
  trackingMode: ItemTrackingMode;

  @ApiProperty({
    description: 'Current stock quantity of the parent item',
    example: 2,
  })
  onHand: number;

  @ApiProperty({
    description:
      'Number of serialized units of the parent item currently in stock (SERIAL items only)',
    example: 2,
  })
  inStockUnits: number;

  @ApiProperty({
    description:
      'Difference between the stock row quantity and the number of serialized units in stock (SERIAL items only)',
    example: 0,
  })
  drift: number;

  @ApiProperty({
    description:
      'How many additional parent units can be assembled from the components on hand',
    example: 10,
  })
  buildableFromParts: number;

  @ApiProperty({
    description: 'Stock on hand plus units buildable from components',
    example: 12,
  })
  effectiveAvailable: number;

  @ApiProperty({
    description: 'Bill of materials lines with their availability',
    type: [ItemAvailabilityComponentDto],
  })
  @Type(() => ItemAvailabilityComponentDto)
  components: ItemAvailabilityComponentDto[];

  constructor(partial: {
    parentItemId: number;
    trackingMode?: ItemTrackingMode;
    onHand: number;
    inStockUnits?: number;
    drift?: number;
    buildableFromParts: number;
    effectiveAvailable: number;
    components: ItemAvailabilityComponentDto[];
  }) {
    this.parentItemId = partial.parentItemId;
    this.trackingMode = partial.trackingMode ?? ItemTrackingMode.QUANTITY;
    this.onHand = partial.onHand;
    this.inStockUnits = partial.inStockUnits ?? 0;
    this.drift = partial.drift ?? 0;
    this.buildableFromParts = partial.buildableFromParts;
    this.effectiveAvailable = partial.effectiveAvailable;
    this.components = partial.components.map(
      (component) => new ItemAvailabilityComponentDto(component),
    );
  }
}
