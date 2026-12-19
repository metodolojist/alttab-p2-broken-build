export const LOW_STOCK_LIMIT = 5

export function lowStock<T extends { stock: number }>(products: T[]) {
  return products.filter((p) => p.stock <= LOW_STOCK_LIMIT).sort((a, b) => a.stock - b.stock)
}
