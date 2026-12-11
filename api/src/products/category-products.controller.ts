import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOAuth2, ApiTags } from '@nestjs/swagger';
import { Roles } from 'nest-keycloak-connect';
import {
  ApiOkPaginatedResponse,
  ApiPaginationQuery,
  Paginate,
} from 'nestjs-paginate';
import type { PaginateQuery } from 'nestjs-paginate';
import { Product } from './product.entity';
import { productPaginationConfig, ProductsService } from './products.service';

@ApiTags('Categories')
@ApiOAuth2(['openid', 'profile'], 'authorizationCode')
@ApiOAuth2(['openid'], 'clientCredentials')
@Controller('categories')
export class CategoryProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get(':categoryId/products')
  @Roles('ProductsApiViewer')
  @ApiPaginationQuery(productPaginationConfig)
  @ApiOkPaginatedResponse(Product, productPaginationConfig)
  @ApiNotFoundResponse({ description: 'Category not found' })
  findByCategory(
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Paginate() query: PaginateQuery,
  ) {
    return this.productsService.findByCategory(categoryId, query);
  }
}
