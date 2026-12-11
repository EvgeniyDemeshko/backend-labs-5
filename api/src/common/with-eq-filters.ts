import { PaginateQuery } from 'nestjs-paginate';

export function withEqFilters(query: PaginateQuery): PaginateQuery {
  if (!query.filter) {
    return query;
  }

  const filter: NonNullable<PaginateQuery['filter']> = { ...query.filter };
  for (const [column, raw] of Object.entries(filter)) {
    if (typeof raw === 'string' && raw.length > 0 && !raw.startsWith('$')) {
      filter[column] = `$eq:${raw}`;
    }
  }

  return { ...query, filter };
}
