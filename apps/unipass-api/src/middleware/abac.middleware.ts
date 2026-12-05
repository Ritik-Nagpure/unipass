import { Request, Response, NextFunction } from 'express';
import { AppError } from '../shared/errors/app-error';

export interface AbacPolicyContext {
  requireMfa?: boolean;
  requireActiveStatus?: boolean;
  allowedRoles?: string[];
}

/**
 * Attribute-Based Access Control (ABAC) middleware.
 * Evaluates subject attributes (role, mfaEnabled) and policy requirements.
 */
export function requireAbac(policy: AbacPolicyContext) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (policy.allowedRoles && !policy.allowedRoles.includes(req.user.role)) {
      return next(new AppError('Insufficient role permissions', 403, 'FORBIDDEN'));
    }

    if (policy.requireMfa && !req.user.mfaEnabled) {
      return next(
        new AppError('MFA must be enabled to access this resource', 403, 'MFA_REQUIRED')
      );
    }

    next();
  };
}
