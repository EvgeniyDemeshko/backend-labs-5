import { config as loadEnv } from 'dotenv';
import { seeder } from 'nestjs-seeder';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from './categories/category.entity';
import { typeOrmConfig } from './database/typeorm.config';
import { Product } from './products/product.entity';
import { CategoriesSeeder } from './seeders/categories.seeder';
import { ProductsSeeder } from './seeders/products.seeder';

loadEnv();

seeder({
  imports: [
    TypeOrmModule.forRoot(typeOrmConfig()),
    TypeOrmModule.forFeature([Category, Product]),
  ],
}).run([CategoriesSeeder, ProductsSeeder]);
