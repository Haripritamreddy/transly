import { Request } from 'express';

// Extend Express Request to include authenticated user
export interface AuthRequest extends Request {
  user?: {
    userId: string;
    username: string;
    preferredLanguage: string;
  };
}

export interface JWTPayload {
  userId: string;
  username: string;
  preferredLanguage: string;
}

export interface RefreshTokenPayload {
  userId: string;
  type: 'refresh';
}
