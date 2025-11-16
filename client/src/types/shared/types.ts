// ============================================
// SHARED TYPES FOR FRONTEND & BACKEND
// Share this file with your frontend team
// ============================================

export interface User {
  id: string;
  username: string;
  email: string;
  preferredLanguage: string;
  createdAt: string;
  online?: boolean;
}

export interface Message {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;                 // Translated text for the user
  originalText: string;
  originalLanguage: string;
  timestamp: string;
  isTranslated: boolean;
}

export interface Group {
  id: string;
  name: string;
  members: User[];
  createdBy: string;
  createdAt: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  memberCount: number;
  lastMessage?: {
    text: string;
    timestamp: string;
  };
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken: string;
}

export interface MessageHistory {
  messages: Message[];
  hasMore: boolean;
  total: number;
}

export type RoomType = 'dm' | 'group';

export interface TypingIndicator {
  roomId: string;
  userId: string;
  username: string;
}

export interface ChatGroup {
  type: 'group';
  id: string;
  name: string;
  memberCount: number;
  lastMessage?: {
    text: string;
    timestamp: string;
    senderName: string;
  };
  createdAt: string;
}

export interface ChatDM {
  type: 'dm';
  id: string;
  name: string;
  otherUser: {
    id: string;
    username: string;
    preferredLanguage: string;
    online: boolean;
  };
  lastMessage?: {
    text: string;
    timestamp: string;
    fromMe: boolean;
  };
}

export type Chat = ChatGroup | ChatDM;
