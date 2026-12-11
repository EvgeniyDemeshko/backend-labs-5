import { withEqFilters } from './with-eq-filters';

describe('withEqFilters', () => {
  it('adds $eq to a plain filter value', () => {
    const query = withEqFilters({
      path: '/products',
      filter: { category_id: '3' },
    });

    expect(query.filter?.category_id).toBe('$eq:3');
  });

  it('keeps an operator that is already present', () => {
    const query = withEqFilters({
      path: '/products',
      filter: { price: '$gte:10' },
    });

    expect(query.filter?.price).toBe('$gte:10');
  });
});
