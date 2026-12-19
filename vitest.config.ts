import { defineConfig } from 'vitest/config'
import path from 'path'
import { randomUUID } from 'node:crypto'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/setup/db.ts'],
    env: {
      DATABASE_URL: `file:./test-${randomUUID()}.db`,
      AUTH_SECRET: 'test-secret-test-secret-test-secret-0123',
      ADMIN_PASSWORD: 'test-admin-password',
    },
    fileParallelism: false,
    typecheck: {
      enabled: true,
      include: ['tests/**/*.test.ts'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
})
