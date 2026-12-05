import 'express';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        firstName: string;
        lastName: string;
        mfaEnabled: boolean;
      };
      sessionId?: string;
    }
  }
}
