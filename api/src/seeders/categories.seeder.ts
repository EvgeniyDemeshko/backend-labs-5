import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Seeder } from 'nestjs-seeder';
import { Repository } from 'typeorm';
import { Category } from '../categories/category.entity';

const categories = [
  {
    name: 'Electronics',
    description: 'Phones, laptops and accessories',
    image: 'https://picsum.photos/seed/electronics/600/400',
  },
  {
    name: 'Books',
    description: 'Printed books and study materials',
    image: 'https://picsum.photos/seed/books/600/400',
  },
  {
    name: 'Clothing',
    description: 'Clothes and shoes',
    image: 'https://picsum.photos/seed/clothing/600/400',
  },
  {
    name: 'Home',
    description: 'Furniture and home goods',
    image: 'https://picsum.photos/seed/home/600/400',
  },
];

@Injectable()
export class CategoriesSeeder implements Seeder {
  constructor(
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
  ) {}

  async seed(): Promise<void> {
    if ((await this.categoriesRepository.count()) > 0) {
      return;
    }

    await this.categoriesRepository.save(categories);
  }

  async drop(): Promise<void> {
    await this.categoriesRepository.query(
      'TRUNCATE TABLE products, categories RESTART IDENTITY CASCADE',
    );
  }
}
