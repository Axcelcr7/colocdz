import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken, type AuthTokenPayload } from '../services/authService.ts';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentification requise. Veuillez vous connecter.',
    });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token JWT manquant.' });
    return;
  }

  try {
    req.auth = await verifyAuthToken(token);
    next();
  } catch {
    res.status(401).json({
      error: 'Session expirée ou token invalide. Veuillez vous reconnecter.',
    });
  }
}
