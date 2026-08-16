import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const encryptionKey = Buffer.from(env.APP_ENCRYPTION_KEY, 'base64')

export function encryptSecret(plainText: string): string {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, encryptionKey, iv)
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  return [iv, authTag, encrypted].map((part) => part.toString('base64url')).join('.')
}

export function decryptSecret(payload: string): string {
  const [ivPart, authTagPart, encryptedPart] = payload.split('.')
  if (!ivPart || !authTagPart || !encryptedPart) {
    throw new Error('Dữ liệu mã hóa không hợp lệ')
  }

  const decipher = createDecipheriv(ALGORITHM, encryptionKey, Buffer.from(ivPart, 'base64url'))
  decipher.setAuthTag(Buffer.from(authTagPart, 'base64url'))

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

export function getSecretHint(secret: string): string {
  const suffix = secret.slice(-4)
  return `••••${suffix}`
}
