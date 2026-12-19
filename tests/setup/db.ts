import { execSync } from 'child_process'
import { unlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { TestProject } from 'vitest/node'

export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL
  if (!/^file:\.\/test-[0-9a-f-]+\.db$/.test(url)) throw new Error('Invalid test database')
  execSync('npx prisma db push --skip-generate', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  })
  return () => unlinkSync(join(process.cwd(), 'prisma', url.slice('file:./'.length)))
}
