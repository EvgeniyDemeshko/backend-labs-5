import { faker } from '@faker-js/faker';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Seeder } from 'nestjs-seeder';
import { Repository } from 'typeorm';
import { Category } from '../categories/category.entity';
import { Product } from '../products/product.entity';

@Injectable()
export class ProductsSeeder implements Seeder {
  constructor(
    @InjectRepository(Product)
    private readonly productsRepository: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
  ) {}

  async seed(): Promise<void> {
    if ((await this.productsRepository.count()) > 0) {
      return;
    }

    faker.seed(20261207);
    const categories = await this.categoriesRepository.find({
      order: { id: 'ASC' },
    });
    const products = categories.flatMap((category) =>
      [1, 2].map((copy) => ({
        name: faker.commerce.productName(),
        description: faker.commerce.productDescription(),
        price: Number(faker.commerce.price({ min: 19, max: 750, dec: 2 })),
        image: `https://picsum.photos/seed/${category.name.toLowerCase()}-${copy}/600/400`,
        category_id: category.id,
      })),
    );

    await this.productsRepository.save(products);
  }

  async drop(): Promise<void> {
    await this.productsRepository
      .createQueryBuilder()
      .delete()
      .from(Product)
      .execute();
  }
}
