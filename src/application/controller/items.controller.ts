import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtGuard } from '../auth/guard/jwt.guard';
import { CreateItemUseCase } from '../use-cases/item/create-item.use-case';
import { DeleteItemUseCase } from '../use-cases/item/delete-item.use-case';
import { GetItemUseCase } from '../use-cases/item/get-item.use-case';
import { ListItemsUseCase } from '../use-cases/item/list-items.use-case';
import { UpdateItemUseCase } from '../use-cases/item/update-item.use-case';
import { AddItemComponentUseCase } from '../use-cases/item-component/add-item-component.use-case';
import { GetItemAvailabilityUseCase } from '../use-cases/item-component/get-item-availability.use-case';
import { ListItemComponentsUseCase } from '../use-cases/item-component/list-item-components.use-case';
import { RemoveItemComponentUseCase } from '../use-cases/item-component/remove-item-component.use-case';
import { ApiResponseDto } from '../dtos/common/api-response.dto';
import { CreateItemDto } from '../dtos/item/create-item.dto';
import { UpdateItemDto } from '../dtos/item/update-item.dto';
import { ItemResponseDto } from '../dtos/item/item-response.dto';
import {
  AddItemComponentDto,
  ItemAvailabilityResponseDto,
  ItemComponentResponseDto,
} from '../dtos/item/item-component.dto';
import {
  PaginationQueryDto,
  PaginatedResponseDto,
} from '../dtos/common/pagination.dto';
import { ItemResponseSchema } from './documentation/item/ResponseSchema/ItemResponseSchema';
import { PaginatedItemResponseSchema } from './documentation/item/ResponseSchema/PaginatedItemResponseSchema';
import { ItemListResponseSchema } from './documentation/item/ResponseSchema/ItemListResponseSchema';
import { CoreApiResonseSchema } from '../../core/common/schema/ApiResponseSchema';

@Controller('items')
@ApiTags('items')
export class ItemsController {
  constructor(
    private readonly createItemUseCase: CreateItemUseCase,
    private readonly deleteItemUseCase: DeleteItemUseCase,
    private readonly getItemUseCase: GetItemUseCase,
    private readonly listItemsUseCase: ListItemsUseCase,
    private readonly updateItemUseCase: UpdateItemUseCase,
    private readonly addItemComponentUseCase: AddItemComponentUseCase,
    private readonly listItemComponentsUseCase: ListItemComponentsUseCase,
    private readonly removeItemComponentUseCase: RemoveItemComponentUseCase,
    private readonly getItemAvailabilityUseCase: GetItemAvailabilityUseCase,
  ) {}

  @Post()
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new item' })
  @ApiBody({ type: CreateItemDto, description: 'Item data to create' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Item created successfully',
    type: ItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input data or item with this name already exists',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async createItem(
    @Body() createItemDto: CreateItemDto,
  ): Promise<ApiResponseDto<ItemResponseDto>> {
    const item = await this.createItemUseCase.execute(createItemDto);
    return ApiResponseDto.success(
      new ItemResponseDto(item),
      'Item created successfully',
    );
  }

  @Get()
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a list of items with optional filtering' })
  @ApiQuery({ type: PaginationQueryDto, required: false })
  @ApiQuery({
    name: 'name',
    required: false,
    description: 'Filter by item name',
  })
  @ApiQuery({ name: 'brand', required: false, description: 'Filter by brand' })
  @ApiQuery({ name: 'type', required: false, description: 'Filter by type' })
  @ApiQuery({
    name: 'isSellable',
    required: false,
    enum: ['true', 'false'],
    description: 'Filter by whether item can be sold',
  })
  @ApiQuery({
    name: 'parentItemId',
    required: false,
    type: 'number',
    description: 'Filter by exact parent item ID',
  })
  @ApiQuery({
    name: 'topLevelOnly',
    required: false,
    enum: ['true', 'false'],
    description: 'Only return items without a parent item',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Items retrieved successfully',
    type: PaginatedItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getItems(
    @Query() paginationQuery: PaginationQueryDto,
    @Query('name') name?: string,
    @Query('brand') brand?: string,
    @Query('type') type?: string,
    @Query('isSellable') isSellable?: string,
    @Query('parentItemId') parentItemId?: string,
    @Query('topLevelOnly') topLevelOnly?: string,
  ): Promise<ApiResponseDto<PaginatedResponseDto<ItemResponseDto>>> {
    const filter = {
      skip: paginationQuery.skip,
      take: paginationQuery.take,
      name,
      brand,
      type,
      isSellable:
        isSellable === 'true'
          ? true
          : isSellable === 'false'
            ? false
            : undefined,
      parentItemId: parentItemId ? Number(parentItemId) : undefined,
      topLevelOnly: topLevelOnly === 'true' ? true : undefined,
    };

    const { items, total } = await this.listItemsUseCase.execute(filter);

    const itemDtos = items.map((item) => new ItemResponseDto(item));
    const paginatedResponse = new PaginatedResponseDto<ItemResponseDto>(
      itemDtos,
      total,
      paginationQuery.skip,
      paginationQuery.take,
    );

    return ApiResponseDto.success(
      paginatedResponse,
      'Items retrieved successfully',
    );
  }

  @Get('all')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all items without pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'All items retrieved successfully',
    type: ItemListResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getAllItems(): Promise<ApiResponseDto<ItemResponseDto[]>> {
    const items = await this.listItemsUseCase.findAll();
    const itemDtos = items.map((item) => new ItemResponseDto(item));
    return ApiResponseDto.success(itemDtos, 'All items retrieved successfully');
  }

  @Get(':id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get an item by ID' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Item retrieved successfully',
    type: ItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getItemById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ApiResponseDto<ItemResponseDto>> {
    const item = await this.getItemUseCase.execute(id);
    return ApiResponseDto.success(
      new ItemResponseDto(item),
      'Item retrieved successfully',
    );
  }

  @Get('name/:name')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get an item by name' })
  @ApiParam({ name: 'name', type: 'string', description: 'Item name' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Item retrieved successfully',
    type: ItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getItemByName(
    @Param('name') name: string,
  ): Promise<ApiResponseDto<ItemResponseDto>> {
    const item = await this.getItemUseCase.findByName(name);
    return ApiResponseDto.success(
      new ItemResponseDto(item),
      'Item retrieved successfully',
    );
  }

  @Get(':id/sub-items')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get sub-items of an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Parent item ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Sub-items retrieved successfully',
    type: ItemListResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getSubItems(
    @Param('id', ParseIntPipe) parentId: number,
  ): Promise<ApiResponseDto<ItemResponseDto[]>> {
    const subItems = await this.getItemUseCase.getSubItems(parentId);
    const subItemDtos = subItems.map((item) => new ItemResponseDto(item));
    return ApiResponseDto.success(
      subItemDtos,
      'Sub-items retrieved successfully',
    );
  }

  @Post(':id/components')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a component to an item bill of materials' })
  @ApiParam({ name: 'id', type: 'number', description: 'Parent item ID' })
  @ApiBody({
    type: AddItemComponentDto,
    description: 'Component item to add to the bill of materials',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Component added successfully',
    type: ItemComponentResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Invalid input data, self reference, cyclic reference or component already added',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item or component item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async addItemComponent(
    @Param('id', ParseIntPipe) parentItemId: number,
    @Body() addItemComponentDto: AddItemComponentDto,
  ): Promise<ApiResponseDto<ItemComponentResponseDto>> {
    const component = await this.addItemComponentUseCase.execute(
      parentItemId,
      addItemComponentDto,
    );
    return ApiResponseDto.success(
      new ItemComponentResponseDto(component),
      'Component added successfully',
    );
  }

  @Get(':id/components')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the bill of materials of an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Parent item ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Components retrieved successfully',
    type: [ItemComponentResponseDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getItemComponents(
    @Param('id', ParseIntPipe) parentItemId: number,
  ): Promise<ApiResponseDto<ItemComponentResponseDto[]>> {
    const components =
      await this.listItemComponentsUseCase.execute(parentItemId);
    return ApiResponseDto.success(
      components.map((component) => new ItemComponentResponseDto(component)),
      'Components retrieved successfully',
    );
  }

  @Delete(':id/components/:componentItemId')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Remove a component from an item bill of materials',
  })
  @ApiParam({ name: 'id', type: 'number', description: 'Parent item ID' })
  @ApiParam({
    name: 'componentItemId',
    type: 'number',
    description: 'Component item ID',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Component removed successfully',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found or component is not part of the item',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async removeItemComponent(
    @Param('id', ParseIntPipe) parentItemId: number,
    @Param('componentItemId', ParseIntPipe) componentItemId: number,
  ): Promise<ApiResponseDto<boolean>> {
    const removed = await this.removeItemComponentUseCase.execute(
      parentItemId,
      componentItemId,
    );
    return ApiResponseDto.success(removed, 'Component removed successfully');
  }

  @Get(':id/availability')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Get the availability of an item including units buildable from its components',
  })
  @ApiParam({ name: 'id', type: 'number', description: 'Parent item ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Availability retrieved successfully',
    type: ItemAvailabilityResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getItemAvailability(
    @Param('id', ParseIntPipe) parentItemId: number,
  ): Promise<ApiResponseDto<ItemAvailabilityResponseDto>> {
    const availability =
      await this.getItemAvailabilityUseCase.execute(parentItemId);
    return ApiResponseDto.success(
      new ItemAvailabilityResponseDto(availability),
      'Availability retrieved successfully',
    );
  }

  @Put(':id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item ID' })
  @ApiBody({ type: UpdateItemDto, description: 'Item data to update' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Item updated successfully',
    type: ItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input data',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async updateItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateItemDto: UpdateItemDto,
  ): Promise<ApiResponseDto<ItemResponseDto>> {
    const item = await this.updateItemUseCase.execute(id, updateItemDto);
    return ApiResponseDto.success(
      new ItemResponseDto(item),
      'Item updated successfully',
    );
  }

  @Delete(':id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Item deleted successfully',
    type: ItemResponseSchema,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async deleteItem(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ApiResponseDto<boolean>> {
    const deleted = await this.deleteItemUseCase.execute(id);
    return ApiResponseDto.success(deleted, 'Item deleted successfully');
  }
}
