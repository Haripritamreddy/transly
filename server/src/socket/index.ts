import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../config/supabase.js';
import {
  redis,
  setUserOnline,
  setUserOffline,
  addUserToRoom,
  removeUserFromRoom,
  getRoomUsers,
  setTypingIndicator,
  removeTypingIndicator,
} from '../config/redis.js';
import { batchTranslateText, getGroupLanguages } from '../services/translation.js';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from '../../shared/events.js';

dotenv.config();
import dotenv from 'dotenv';

const JWT_SECRET = process.env.JWT_SECRET!;

// Extend Socket type with our custom data
type CustomSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export function setupSocketIO(httpServer: HTTPServer): Server {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>(
    httpServer,
    {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: true,
      },
    }
  );

  // Set up Redis adapter for multi-server support
  setupRedisAdapter(io);

  // Authentication middleware
  io.use(async (socket: CustomSocket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, JWT_SECRET) as any;

      // Fetch current user data from database (to get latest language preference)
      const { data: userData } = await supabase
        .from('users')
        .select('username, preferred_language')
        .eq('id', decoded.userId)
        .single();

      // Attach user data to socket
      socket.data.userId = decoded.userId;
      socket.data.username = userData?.username || decoded.username;
      socket.data.preferredLanguage = userData?.preferred_language || decoded.preferredLanguage || 'en';

      next();
    } catch (error) {
      next(new Error('Invalid authentication token'));
    }
  });

  // Connection handler
  io.on('connection', (socket: CustomSocket) => {
    const { userId, username, preferredLanguage } = socket.data;

    console.log(`[Socket] User connected: ${username} (${userId})`);

    // Mark user as online
    setUserOnline(userId);
    socket.broadcast.emit('user_online', { userId });

    // Send authentication confirmation
    socket.emit('authenticated', { userId, username });

    // ============================================
    // MESSAGE HANDLERS
    // ============================================

    socket.on('send_message', async (data) => {
      try {
        const { roomId, text, roomType } = data;

        if (!text || text.trim().length === 0) {
          socket.emit('error', {
            message: 'Message text cannot be empty',
            code: 'INVALID_INPUT',
          });
          return;
        }

        // Create message in database
        const messageId = uuidv4();
        const { data: message, error } = await supabase
          .from('messages')
          .insert({
            id: messageId,
            room_id: roomId,
            sender_id: userId,
            original_text: text,
            original_language: preferredLanguage,
          })
          .select()
          .single();

        if (error || !message) {
          console.error('[Socket] Error saving message:', error);
          socket.emit('error', {
            message: 'Failed to send message',
            code: 'INTERNAL_ERROR',
          });
          return;
        }

        // Get languages needed for this room
        let targetLanguages: string[] = [];

        if (roomType === 'group') {
          targetLanguages = await getGroupLanguages(roomId);
        } else {
          // For DM, get the other user's language
          const otherUserId = roomId.split(':').find(id => id !== userId);
          if (otherUserId) {
            const { data: otherUser } = await supabase
              .from('users')
              .select('preferred_language')
              .eq('id', otherUserId)
              .single();

            if (otherUser) {
              targetLanguages = [preferredLanguage, otherUser.preferred_language];
            }
          }
        }

        // Batch translate to all needed languages
        const translations = await batchTranslateText(
          messageId,
          text,
          preferredLanguage,
          targetLanguages
        );

        // Broadcast to room - each client will receive translation in their language
        const socketsInRoom = await io.in(roomId).fetchSockets();

        for (const recipientSocket of socketsInRoom) {
          const recipientUserId = (recipientSocket as any).data.userId;

          // Fetch current language from database (not cached socket.data)
          const { data: recipientUser } = await supabase
            .from('users')
            .select('preferred_language')
            .eq('id', recipientUserId)
            .single();

          const recipientLang = recipientUser?.preferred_language || 'en';
          const translatedText = translations[recipientLang] || text;

          recipientSocket.emit('new_message', {
            id: messageId,
            roomId,
            senderId: userId,
            senderName: username,
            text: translatedText,
            originalText: text,
            originalLanguage: preferredLanguage,
            timestamp: message.created_at,
            isTranslated: recipientLang !== preferredLanguage,
          });
        }

        console.log(`[Socket] Message sent in room ${roomId} by ${username}`);
      } catch (error) {
        console.error('[Socket] Send message error:', error);
        socket.emit('error', {
          message: 'Failed to send message',
          code: 'INTERNAL_ERROR',
        });
      }
    });

    // ============================================
    // ROOM MANAGEMENT
    // ============================================

    socket.on('join_room', async (data) => {
      try {
        const { roomId, roomType } = data;

        // TODO: Verify user has permission to join room
        // For groups, check group_members table
        // For DMs, verify roomId format contains user's ID

        socket.join(roomId);
        await addUserToRoom(roomId, userId);

        // Notify others in room
        socket.to(roomId).emit('user_joined', {
          roomId,
          userId,
          username,
        });

        console.log(`[Socket] ${username} joined room ${roomId}`);
      } catch (error) {
        console.error('[Socket] Join room error:', error);
        socket.emit('error', {
          message: 'Failed to join room',
          code: 'INTERNAL_ERROR',
        });
      }
    });

    socket.on('leave_room', async (data) => {
      try {
        const { roomId } = data;

        socket.leave(roomId);
        await removeUserFromRoom(roomId, userId);

        // Notify others in room
        socket.to(roomId).emit('user_left', {
          roomId,
          userId,
        });

        console.log(`[Socket] ${username} left room ${roomId}`);
      } catch (error) {
        console.error('[Socket] Leave room error:', error);
      }
    });

    // ============================================
    // TYPING INDICATORS
    // ============================================

    socket.on('typing_start', async (data) => {
      try {
        const { roomId } = data;

        await setTypingIndicator(roomId, userId, 3); // 3 second TTL

        socket.to(roomId).emit('user_typing', {
          roomId,
          userId,
          username,
        });
      } catch (error) {
        console.error('[Socket] Typing start error:', error);
      }
    });

    socket.on('typing_stop', async (data) => {
      try {
        const { roomId } = data;

        await removeTypingIndicator(roomId, userId);

        socket.to(roomId).emit('user_stopped_typing', {
          roomId,
          userId,
        });
      } catch (error) {
        console.error('[Socket] Typing stop error:', error);
      }
    });

    // ============================================
    // GROUP CREATION
    // ============================================

    socket.on('create_group', async (data) => {
      try {
        const { name, memberIds } = data;

        // This could also be done via REST API
        // For now, just emit back to client to use REST endpoint
        socket.emit('error', {
          message: 'Please use POST /groups REST endpoint to create groups',
          code: 'USE_REST_API',
        });
      } catch (error) {
        console.error('[Socket] Create group error:', error);
      }
    });

    // ============================================
    // DISCONNECTION
    // ============================================

    socket.on('disconnect', async () => {
      try {
        console.log(`[Socket] User disconnected: ${username} (${userId})`);

        // Mark user as offline
        await setUserOffline(userId);
        socket.broadcast.emit('user_offline', { userId });

        // Remove from all rooms they were in
        // Socket.IO handles this automatically
      } catch (error) {
        console.error('[Socket] Disconnect error:', error);
      }
    });
  });

  return io;
}

async function setupRedisAdapter(io: Server) {
  try {
    const pubClient = createClient({ url: process.env.REDIS_URL });
    const subClient = pubClient.duplicate();

    await Promise.all([pubClient.connect(), subClient.connect()]);

    io.adapter(createAdapter(pubClient, subClient));

    console.log('✅ Socket.IO Redis adapter connected');
  } catch (error) {
    console.error('❌ Failed to setup Redis adapter:', error);
    console.log('⚠️  Socket.IO will work in single-server mode');
  }
}
