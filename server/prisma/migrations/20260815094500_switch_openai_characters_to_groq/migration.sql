-- Move active character configurations to Groq while preserving historical AI runs.
UPDATE "characters"
SET
  "provider" = 'GROQ',
  "model" = 'qwen/qwen3.6-27b',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "provider" = 'OPENAI';

-- Keep legacy credentials recoverable, but prevent accidental OpenAI usage.
UPDATE "api_credentials"
SET
  "isActive" = FALSE,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "provider" = 'OPENAI'
  AND "isActive" = TRUE;
