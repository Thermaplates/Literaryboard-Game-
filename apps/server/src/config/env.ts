import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../.env');

dotenv.config({ path: ENV_PATH });

const parsedPort = Number(String(process.env.PORT ?? 3000).trim());

export const env = {
  PORT:
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536
      ? parsedPort
      : 3000,
  ADMIN_PIN: (process.env.ADMIN_PIN || '240899').trim(),
  ADMIN_LOCALHOST_ONLY:
    (process.env.ADMIN_LOCALHOST_ONLY ?? 'true').trim().toLowerCase() !== 'false',
  TRUST_PROXY:
    (process.env.TRUST_PROXY ?? 'false').trim().toLowerCase() === 'true',
};
