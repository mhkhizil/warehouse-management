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
import { JwtGuard } from '../auth/guard/jwt.guard';
import { ApiResponseDto } from '../dtos/common/api-response.dto';
import {
  PaginatedResponseDto,
  PaginationQueryDto,
} from '../dtos/common/pagination.dto';
import { AssembleStockDto } from '../dtos/stock-movement/assemble-stock.dto';
import { DisassembleStockDto } from '../dtos/stock-movement/disassemble-stock.dto';
import { StockMovementResponseDto } from '../dtos/stock-movement/stock-movement-response.dto';
import { StockMoveType } from '../../generated/prisma/client';
import { AssembleStockUseCase } from '../use-cases/stock-movement/assemble-stock.use-case';
import { DisassembleStockUseCase } from '../use-cases/stock-movement/disassemble-stock.use-case';
import { GetStockMovementUseCase } from '../use-cases/stock-movement/get-stock-movement.use-case';
import { ListStockMovementsUseCase } from '../use-cases/stock-movement/list-stock-movements.use-case';

@Controller('stock-movements')
@ApiTags('stock-movements')
@ApiBearerAuth()
@UseGuards(JwtGuard)
export class StockMovementsController {
  constructor(
    private readonly assembleStockUseCase: AssembleStockUseCase,
    private readonly disassembleStockUseCase: DisassembleStockUseCase,
    private readonly listStockMovementsUseCase: ListStockMovementsUseCase,
    private readonly getStockMovementUseCase: GetStockMovementUseCase,
  ) {}

  @Post('assemble')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Assemble a parent item from its bill-of-materials components',
  })
  @ApiBody({
    type: AssembleStockDto,
    description: 'Assembly request (components consume stock)',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Assembly movement recorded successfully',
    type: StockMovementResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description:
      'Missing bill of materials, insufficient component stock or invalid overrides',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async assemble(
    @Body() assembleStockDto: AssembleStockDto,
  ): Promise<ApiResponseDto<StockMovementResponseDto>> {
    const movement = await this.assembleStockUseCase.execute(assembleStockDto);
    return ApiResponseDto.success(
      new StockMovementResponseDto(movement),
      'Stock assembled successfully',
    );
  }

  @Post('disassemble')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Disassemble parent units back into their components',
  })
  @ApiBody({
    type: DisassembleStockDto,
    description: 'Disassembly request (parent stock is consumed)',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Disassembly movement recorded successfully',
    type: StockMovementResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Missing bill of materials or insufficient parent stock',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Parent item not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async disassemble(
    @Body() disassembleStockDto: DisassembleStockDto,
  ): Promise<ApiResponseDto<StockMovementResponseDto>> {
    const movement =
      await this.disassembleStockUseCase.execute(disassembleStockDto);
    return ApiResponseDto.success(
      new StockMovementResponseDto(movement),
      'Stock disassembled successfully',
    );
  }

  @Get()
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get stock movements with optional filtering and pagination',
  })
  @ApiQuery({ type: PaginationQueryDto, required: false })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: StockMoveType,
    description: 'Filter by movement type',
  })
  @ApiQuery({
    name: 'parentItemId',
    required: false,
    type: 'number',
    description: 'Filter by parent item ID',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Stock movements retrieved successfully',
    type: [StockMovementResponseDto],
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getStockMovements(
    @Query() paginationQuery: PaginationQueryDto,
    @Query('type') type?: string,
    @Query('parentItemId') parentItemId?: string,
  ): Promise<ApiResponseDto<PaginatedResponseDto<StockMovementResponseDto>>> {
    const { movements, total } = await this.listStockMovementsUseCase.execute({
      skip: paginationQuery.skip,
      take: paginationQuery.take,
      type: this.parseType(type),
      parentItemId: parentItemId ? parseInt(parentItemId, 10) : undefined,
    });

    const dtos = movements.map(
      (movement) => new StockMovementResponseDto(movement),
    );
    const paginatedResponse =
      new PaginatedResponseDto<StockMovementResponseDto>(
        dtos,
        total,
        paginationQuery.skip,
        paginationQuery.take,
      );

    return ApiResponseDto.success(
      paginatedResponse,
      'Stock movements retrieved successfully',
    );
  }

  @Get(':id')
  @UseGuards(JwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a stock movement by ID' })
  @ApiParam({ name: 'id', type: 'number', description: 'Stock movement ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Stock movement retrieved successfully',
    type: StockMovementResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Stock movement not found',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Unauthorized access',
  })
  async getStockMovementById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ApiResponseDto<StockMovementResponseDto>> {
    const movement = await this.getStockMovementUseCase.execute(id);
    return ApiResponseDto.success(
      new StockMovementResponseDto(movement),
      'Stock movement retrieved successfully',
    );
  }

  private parseType(type?: string): StockMoveType | undefined {
    if (!type) {
      return undefined;
    }

    return (Object.values(StockMoveType) as string[]).includes(type)
      ? (type as StockMoveType)
      : undefined;
  }
}
