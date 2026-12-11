import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FilterOperator,
  paginate,
  PaginateConfig,
  PaginateQuery,
  Paginated,
} from 'nestjs-paginate';
import { Repository } from 'typeorm';
import { withEqFilters } from '../common/with-eq-filters';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category } from './category.entity';

export const categoryPaginationConfig: PaginateConfig<Category> = {
  sortableColumns: ['id', 'name', 'created_at'],
  searchableColumns: ['name', 'description'],
  defaultSortBy: [['id', 'ASC']],
  defaultLimit: 20,
  maxLimit: 100,
  filterableColumns: {
    name: [FilterOperator.EQ, FilterOperator.ILIKE],
  },
};

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
  ) {}

  findAll(query: PaginateQuery): Promise<Paginated<Category>> {
    return paginate(
      withEqFilters(query),
      this.categoriesRepository,
      categoryPaginationConfig,
    );
  }

  async findOne(id: number): Promise<Category> {
    const category = await this.categoriesRepository.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException(`Category ${id} not found`);
    }
    return category;
  }

  create(dto: CreateCategoryDto): Promise<Category> {
    const category = this.categoriesRepository.create(dto);
    return this.categoriesRepository.save(category);
  }

  async update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findOne(id);
    Object.assign(category, dto);
    return this.categoriesRepository.save(category);
  }

  async remove(id: number): Promise<void> {
    const category = await this.findOne(id);
    await this.categoriesRepository.remove(category);
  }
}
