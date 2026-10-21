import type { Role } from './roles.js';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        role: Role;
        sessionId: string;
      };
      csrfToken?: string;
    }
  }
}

export {};
