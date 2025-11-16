import { Router, Response } from 'express';
import { z } from 'zod';
import { supabase } from '../config/supabase.js';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';
import { isUserOnline } from '../config/redis.js';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Validation schemas
const updateLanguageSchema = z.object({
  preferredLanguage: z.string().min(2).max(10),
});

/**
 * GET /users/search?q=username
 * Search for users by username
 */
router.get('/search', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const query = req.query.q as string;

    if (!query || query.length < 2) {
      res.status(400).json({
        error: 'Search query must be at least 2 characters',
        code: 'INVALID_INPUT',
      });
      return;
    }

    // Search for users (case-insensitive)
    const { data: users, error } = await supabase
      .from('users')
      .select('id, username, preferred_language')
      .ilike('username', `%${query}%`)
      .limit(20);

    if (error) {
      console.error('[Users] Search error:', error);
      res.status(500).json({
        error: 'Failed to search users',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    // Check online status for each user
    const usersWithStatus = await Promise.all(
      users.map(async (user) => ({
        id: user.id,
        username: user.username,
        preferredLanguage: user.preferred_language,
        online: await isUserOnline(user.id),
      }))
    );

    res.json(usersWithStatus);
  } catch (error) {
    console.error('[Users] Search error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * PUT /users/me/language
 * Update current user's preferred language
 */
router.put('/me/language', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { preferredLanguage } = updateLanguageSchema.parse(req.body);

    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const { error } = await supabase
      .from('users')
      .update({ preferred_language: preferredLanguage })
      .eq('id', userId);

    if (error) {
      console.error('[Users] Update language error:', error);
      res.status(500).json({
        error: 'Failed to update language',
        code: 'INTERNAL_ERROR',
      });
      return;
    }

    res.json({ success: true, preferredLanguage });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Invalid input',
        code: 'INVALID_INPUT',
        details: error.errors,
      });
      return;
    }

    console.error('[Users] Update language error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

/**
 * GET /users/me
 * Get current user's profile
 */
router.get('/me', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({
        error: 'Unauthorized',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const { data: user, error } = await supabase
      .from('users')
      .select('id, username, email, preferred_language, created_at')
      .eq('id', userId)
      .single();

    if (error || !user) {
      res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    const online = await isUserOnline(userId);

    res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      preferredLanguage: user.preferred_language,
      createdAt: user.created_at,
      online,
    });
  } catch (error) {
    console.error('[Users] Get profile error:', error);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  }
});

export default router;
