// ============================================
// SOCKET.IO EVENT CONTRACT
// Share this file with your frontend team
// ============================================

import { Message, TypingIndicator, RoomType } from './types.js';

// ==========================================
// CLIENT TO SERVER EVENTS
// (Events that frontend SENDS to backend)
// ==========================================

export interface ClientToServerEvents {
  // Authentication
  authenticate: (data: { token: string }) => void;

  // Messaging
  send_message: (data: {
    roomId: string;
    text: string;
    roomType: RoomType;
  }) => void;

  // Typing indicators
  typing_start: (data: { roomId: string }) => void;
  typing_stop: (data: { roomId: string }) => void;

  // Room management
  join_room: (data: { roomId: string; roomType: RoomType }) => void;
  leave_room: (data: { roomId: string }) => void;

  // Group management
  create_group: (data: { name: string; memberIds: string[] }) => void;
}

// ==========================================
// SERVER TO CLIENT EVENTS
// (Events that backend SENDS to frontend)
// ==========================================

export interface ServerToClientEvents {
  // Message delivery
  new_message: (message: Message) => void;

  // Typing indicators
  user_typing: (data: TypingIndicator) => void;
  user_stopped_typing: (data: { roomId: string; userId: string }) => void;

  // Presence
  user_joined: (data: { roomId: string; userId: string; username: string }) => void;
  user_left: (data: { roomId: string; userId: string }) => void;
  user_online: (data: { userId: string }) => void;
  user_offline: (data: { userId: string }) => void;

  // Group management
  group_created: (data: { groupId: string; name: string }) => void;

  // Errors
  error: (data: { message: string; code: string }) => void;

  // Connection status
  authenticated: (data: { userId: string; username: string }) => void;
}

// ==========================================
// SOCKET DATA (Attached to each socket)
// ==========================================

export interface SocketData {
  userId: string;
  username: string;
  preferredLanguage: string;
}
