import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1),
  APP_ENCRYPTION_KEY: z.string().min(1).refine((value) => {
    try {
      return Buffer.from(value, 'base64').length === 32
    } catch {
      return false
    }
  }, 'APP_ENCRYPTION_KEY phải là chuỗi base64 đại diện đúng 32 byte'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Cấu hình môi trường không hợp lệ:', parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
