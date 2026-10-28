import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().url(),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  ML_SERVICE_URL: z.string().url(),
  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  SOCKET_PATH: z.string().default('/socket.io'),
  SOCKET_CORS_ORIGIN: z.string().url(),
  AUTH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 8),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().min(10).optional(),
  SEED_ADMIN_NAME: z.string().min(2).max(120).optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  /** Link a real WhatsApp via QR (Baileys) so guardian alerts auto-send with no student Send tap. */
  WHATSAPP_WEB_ENABLED: z
    .string()
    .optional()
    .transform((v) => {
      if (v === undefined || v === '') return true;
      return !['0', 'false', 'no', 'off'].includes(v.toLowerCase());
    }),
  /** Optional custom gateway: POST { to, message } */
  WHATSAPP_WEBHOOK_URL: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnv(overrides?: Record<string, string | undefined>): EnvConfig {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');

    throw new Error(
      `Missing or invalid environment variables.\nCopy server/.env.example to server/.env and fill in values.\n${details}`,
    );
  }

  return parsed.data;
}
