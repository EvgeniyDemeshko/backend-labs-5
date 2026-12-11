import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FilterOperator,
  paginate,
  PaginateConfig,
  Paginated,
  PaginateQuery,
} from 'nestjs-paginate';
import { Repository } from 'typeorm';
import { Category } from '../categories/category.entity';
import { withEqFilters } from '../common/with-eq-filters';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './product.entity';

export const productPaginationConfig: PaginateConfig<Product> = {
  sortableColumns: ['id', 'name', 'price', 'created_at'],
  searchableColumns: ['name', 'description'],
  defaultSortBy: [['id', 'ASC']],
  defaultLimit: 20,
  maxLimit: 100,
  filterableColumns: {
    name: [FilterOperator.EQ, FilterOperator.ILIKE],
    category_id: [FilterOperator.EQ],
    price: [FilterOperator.EQ, FilterOperator.GTE, FilterOperator.LTE],
  },
};

export type ProductPage = Paginated<Product> & { items: Product[] };

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productsRepository: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
  ) {}

  async findAll(query: PaginateQuery): Promise<ProductPage> {
    const page = await paginate(
      withEqFilters(query),
      this.productsRepository,
      productPaginationConfig,
    );
    return { ...page, items: page.data };
  }

  async findByCategory(
    categoryId: number,
    query: PaginateQuery,
  ): Promise<ProductPage> {
    await this.ensureCategory(categoryId);
    return this.findAll({
      ...query,
      filter: { ...query.filter, category_id: String(categoryId) },
    });
  }

  async findOne(id: number): Promise<Product> {
    const product = await this.productsRepository.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return product;
  }

  async create(dto: CreateProductDto): Promise<Product> {
    await this.ensureCategory(dto.category_id);
    const product = this.productsRepository.create(dto);
    return this.productsRepository.save(product);
  }

  async update(id: number, dto: UpdateProductDto): Promise<Product> {
    const product = await this.findOne(id);
    if (dto.category_id !== undefined) {
      await this.ensureCategory(dto.category_id);
    }
    Object.assign(product, dto);
    return this.productsRepository.save(product);
  }

  async remove(id: number): Promise<void> {
    const product = await this.findOne(id);
    await this.productsRepository.remove(product);
  }

  private async ensureCategory(categoryId: number): Promise<void> {
    const category = await this.categoriesRepository.findOne({
      where: { id: categoryId },
    });
    if (!category) {
      throw new NotFoundException(`Category ${categoryId} not found`);
    }
  }
}
