import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { Category } from '../categories/category.entity';
import { InitSchema1733520000000 } from '../migrations/1733520000000-InitSchema';
import { Product } from '../products/product.entity';

export const typeOrmConfig = (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'pguser',
  password: process.env.DB_PASSWORD ?? 'password',
  database: process.env.DB_NAME ?? 'nestjs',
  entities: [Category, Product],
  migrations: [InitSchema1733520000000],
  migrationsRun: true,
  synchronize: false,
  retryAttempts: 5,
});
