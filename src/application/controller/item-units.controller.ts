import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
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
import { ItemUnitStatus } from '../../generated/prisma/client';
import { JwtGuard } from '../auth/guard/jwt.guard';
import { ApiResponseDto } from '../dtos/common/api-response.dto';
import { CreateItemUnitsDto } from '../dtos/item-unit/create-item-units.dto';
import { InstallUnitDto } from '../dtos/item-unit/install-unit.dto';
import { ScrapUnitDto } from '../dtos/item-unit/scrap-unit.dto';
import {
  ItemUnitResponseDto,
  ListItemUnitsQueryDto,
} from '../dtos/item-unit/item-unit-response.dto';
import { CreateItemUnitsUseCase } from '../use-cases/item-unit/create-units.use-case';
import { ListUnitsUseCase } from '../use-cases/item-unit/list-units.use-case';
import { GetUnitUseCase } from '../use-cases/item-unit/get-unit.use-case';
import { InstallUnitUseCase } from '../use-cases/item-unit/install-unit.use-case';
import { DetachUnitUseCase } from '../use-cases/item-unit/detach-unit.use-case';
import { ScrapUnitUseCase } from '../use-cases/item-unit/scrap-unit.use-case';

@Controller()
@ApiTags('item-units')
@ApiBearerAuth()
@UseGuards(JwtGuard)
export class ItemUnitsController {
  constructor(
    private readonly createItemUnitsUseCase: CreateItemUnitsUseCase,
    private readonly listUnitsUseCase: ListUnitsUseCase,
    private readonly getUnitUseCase: GetUnitUseCase,
    private readonly installUnitUseCase: InstallUnitUseCase,
    private readonly detachUnitUseCase: DetachUnitUseCase,
    private readonly scrapUnitUseCase: ScrapUnitUseCase,
  ) {}

  @Post('items/:id/units')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register serialized units of an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item ID' })
  @ApiBody({
    type: CreateItemUnitsDto,
    description: 'Serial numbers to register',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Units registered successfully',
    type: [ItemUnitResponseDto],
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Item is not SERIAL tracked or some serial numbers are already registered',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async createUnits(
    @Param('id', ParseIntPipe) itemId: number,
    @Body() createItemUnitsDto: CreateItemUnitsDto,
  ): Promise<ApiResponseDto<ItemUnitResponseDto[]>> {
    const units = await this.createItemUnitsUseCase.execute(
      itemId,
      createItemUnitsDto,
    );
    return ApiResponseDto.success(
      units.map((unit) => new ItemUnitResponseDto(unit)),
      'Units registered successfully',
    );
  }

  @Get('items/:id/units')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List the serialized units of an item' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item ID' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ItemUnitStatus,
    description: 'Only return units with this status',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Units retrieved successfully',
    type: [ItemUnitResponseDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async listUnits(
    @Param('id', ParseIntPipe) itemId: number,
    @Query() query: ListItemUnitsQueryDto,
  ): Promise<ApiResponseDto<ItemUnitResponseDto[]>> {
    const units = await this.listUnitsUseCase.execute(itemId, query.status);
    return ApiResponseDto.success(
      units.map((unit) => new ItemUnitResponseDto(unit)),
      'Units retrieved successfully',
    );
  }

  @Get('item-units/:id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a serialized unit by ID' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item unit ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Unit retrieved successfully',
    type: ItemUnitResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item unit not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getUnit(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ApiResponseDto<ItemUnitResponseDto>> {
    const unit = await this.getUnitUseCase.execute(id);
    return ApiResponseDto.success(
      new ItemUnitResponseDto(unit),
      'Unit retrieved successfully',
    );
  }

  @Post('item-units/:id/install')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Install a unit inside a serialized parent unit' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item unit ID' })
  @ApiBody({ type: InstallUnitDto, description: 'Parent unit to install into' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Unit installed successfully',
    type: ItemUnitResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Unit not in stock, parent not serialized, or component not in the bill of materials',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item unit or parent unit not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async installUnit(
    @Param('id', ParseIntPipe) id: number,
    @Body() installUnitDto: InstallUnitDto,
  ): Promise<ApiResponseDto<ItemUnitResponseDto>> {
    const unit = await this.installUnitUseCase.execute(id, installUnitDto);
    return ApiResponseDto.success(
      new ItemUnitResponseDto(unit),
      'Unit installed successfully',
    );
  }

  @Post('item-units/:id/detach')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Detach an installed unit back to stock' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item unit ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Unit detached successfully',
    type: ItemUnitResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Unit is not installed',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item unit not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async detachUnit(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ApiResponseDto<ItemUnitResponseDto>> {
    const unit = await this.detachUnitUseCase.execute(id);
    return ApiResponseDto.success(
      new ItemUnitResponseDto(unit),
      'Unit detached successfully',
    );
  }

  @Post('item-units/:id/scrap')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Scrap a serialized unit in stock' })
  @ApiParam({ name: 'id', type: 'number', description: 'Item unit ID' })
  @ApiBody({ type: ScrapUnitDto, description: 'Optional scrap reason' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Unit scrapped successfully',
    type: ItemUnitResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Unit is not in stock',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Item unit not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async scrapUnit(
    @Param('id', ParseIntPipe) id: number,
    @Body() scrapUnitDto: ScrapUnitDto,
  ): Promise<ApiResponseDto<ItemUnitResponseDto>> {
    const unit = await this.scrapUnitUseCase.execute(id, scrapUnitDto);
    return ApiResponseDto.success(
      new ItemUnitResponseDto(unit),
      'Unit scrapped successfully',
    );
  }
}
