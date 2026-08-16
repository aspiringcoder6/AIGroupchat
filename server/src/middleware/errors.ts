import type { ErrorRequestHandler, RequestHandler } from 'express'
import { Prisma } from '../generated/prisma/client.js'
import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
  }
}

export const notFoundHandler: RequestHandler = (_request, response) => {
  response.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Không tìm thấy tài nguyên được yêu cầu.',
    },
  })
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({
      error: { code: 'REQUEST_ERROR', message: error.message, details: error.details },
    })
    return
  }

  if (error instanceof ZodError) {
    response.status(422).json({
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu gửi lên chưa hợp lệ.', details: error.flatten() },
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      response.status(409).json({
        error: { code: 'DUPLICATE_RESOURCE', message: 'Dữ liệu này đã tồn tại.' },
      })
      return
    }

    if (error.code === 'P2025') {
      response.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Không tìm thấy dữ liệu cần cập nhật.' },
      })
      return
    }
  }

  console.error(error)
  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp lỗi ngoài dự kiến.' },
  })
}
