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
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOAuth2,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from 'nest-keycloak-connect';
import {
  ApiOkPaginatedResponse,
  ApiPaginationQuery,
  Paginate,
} from 'nestjs-paginate';
import type { PaginateQuery } from 'nestjs-paginate';
import {
  CategoriesService,
  categoryPaginationConfig,
} from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category } from './category.entity';

@ApiTags('Categories')
@ApiOAuth2(['openid', 'profile'], 'authorizationCode')
@ApiOAuth2(['openid'], 'clientCredentials')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @Roles('ProductsApiViewer')
  @ApiPaginationQuery(categoryPaginationConfig)
  @ApiOkPaginatedResponse(Category, categoryPaginationConfig)
  findAll(@Paginate() query: PaginateQuery) {
    return this.categoriesService.findAll(query);
  }

  @Post()
  @Roles('ProductsApiWriter')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: Category })
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @Get(':categoryId')
  @Roles('ProductsApiViewer')
  @ApiOkResponse({ type: Category })
  @ApiNotFoundResponse({ description: 'Category not found' })
  findOne(@Param('categoryId', ParseIntPipe) categoryId: number) {
    return this.categoriesService.findOne(categoryId);
  }

  @Put(':categoryId')
  @Roles('ProductsApiWriter')
  @ApiOkResponse({ type: Category })
  @ApiNotFoundResponse({ description: 'Category not found' })
  update(
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(categoryId, dto);
  }

  @Delete(':categoryId')
  @Roles('ProductsApiWriter')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Category deleted successfully' })
  @ApiNotFoundResponse({ description: 'Category not found' })
  remove(@Param('categoryId', ParseIntPipe) categoryId: number) {
    return this.categoriesService.remove(categoryId);
  }
}
