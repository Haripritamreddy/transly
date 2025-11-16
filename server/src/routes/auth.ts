import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { supabase } from '../config/supabase.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../middleware/auth.js';

const router = Router();

// Validation schemas
const registerSchema = z.object({
  username: z.string().min(3).max(50),
  email: z.string().email(),
  password: z.string().min(6),
  preferredLanguage: z.string().min(2).max(10).default('en'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const refreshSchema = z.object({
  refreshToken: z.string(),
});

/**
 * POST /auth/register
 * Register a new user
 */
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    // Validate request body
    const { username, email, password, preferredLanguage } = registerSchema.parse(req.body);

    // Check if user already exists
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .or(`username.eq.${username},email.eq.${email}`)
      .single();

    if (existingUser) {
      res.status(400).json({
        error: 'Username or email already exists',
        code: 'USER_EXISTS',
      });
      return;
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const userId = uuidv4();
    const { data: newUser, error } = await supabase
      .from('users')
      .insert({
        id: userId,
        username,
        email,
        password_hash: passwordHash,
        preferred_language: preferredLanguage,
      })
      .select('id, username, email, preferred_language, created_at')
      .single();

    if (error || !newUser) {
      console.error('[Auth] Error creating user:', error);
      res.status(500).json({
        error: 'Failed to create user',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    // Generate tokens
    const token = generateAccessToken({
      userId: newUser.id,
      username: newUser.username,
      preferredLanguage: newUser.preferred_language,
    });

    const refreshToken = generateRefreshToken(newUser.id);

    res.status(201).json({
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        preferredLanguage: newUser.preferred_language,
        createdAt: newUser.created_at,
      },
      token,
      refreshToken,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.errors,
      });
      return;
    }

    console.error('[Auth] Registration error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * POST /auth/login
 * Login existing user
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    // Validate request body
    const { email, password } = loginSchema.parse(req.body);

    // Find user
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single();

    if (error || !user) {
      res.status(401).json({
        error: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      res.status(401).json({
        error: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    // Generate tokens
    const token = generateAccessToken({
      userId: user.id,
      username: user.username,
      preferredLanguage: user.preferred_language,
    });

    const refreshToken = generateRefreshToken(user.id);

    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        preferredLanguage: user.preferred_language,
        createdAt: user.created_at,
      },
      token,
      refreshToken,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.errors,
      });
      return;
    }

    console.error('[Auth] Login error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * POST /auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);

    const decoded = verifyRefreshToken(refreshToken);

    if (!decoded) {
      res.status(401).json({
        error: 'Invalid refresh token',
        code: 'INVALID_TOKEN',
      });
      return;
    }

    // Get user info
    const { data: user } = await supabase
      .from('users')
      .select('id, username, preferred_language')
      .eq('id', decoded.userId)
      .single();

    if (!user) {
      res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Generate new access token
    const token = generateAccessToken({
      userId: user.id,
      username: user.username,
      preferredLanguage: user.preferred_language,
    });

    res.json({ token });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.errors,
      });
      return;
    }

    console.error('[Auth] Refresh error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

export default router;
