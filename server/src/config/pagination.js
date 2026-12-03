export function parsePagination(query, defaultSort = '-createdAt') {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 20));
  const sort = String(query.sort || defaultSort).trim() || defaultSort;
  const search = String(query.search || '').trim();
  return { page, limit, sort, search, skip: (page - 1) * limit };
}

export function formatPaginated(items, page, limit, total) {
  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
