import { Router } from 'express'
import { MODEL_CATALOG, MODEL_CATALOG_REVIEWED_AT, MODEL_CATALOG_SOURCES } from '../llm/model-catalog.js'

export const modelRoutes = Router()

modelRoutes.get('/', (_request, response) => {
  response.json({
    data: MODEL_CATALOG,
    meta: {
      reviewedAt: MODEL_CATALOG_REVIEWED_AT,
      priceUnit: 'USD / 1 triệu token',
      priceContext: 'Giá paid tier chỉ để so sánh; Free tier vẫn phụ thuộc quota và quyền truy cập của project.',
      sources: MODEL_CATALOG_SOURCES,
    },
  })
})
