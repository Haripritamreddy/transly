import { apiClient } from './client';
import type { AuthResponse, User, Chat, Message, Group, MessageHistory } from '../types/shared/types';

export const authApi = {
  register: (data: { username: string; email: string; password: string; preferredLanguage: string }) =>
    apiClient.post<AuthResponse>('/auth/register', data),

  login: (data: { email: string; password: string }) =>
    apiClient.post<AuthResponse>('/auth/login', data),

  refresh: (refreshToken: string) =>
    apiClient.post<AuthResponse>('/auth/refresh', { refreshToken }),
};

export const usersApi = {
  search: (query: string) =>
    apiClient.get<User[]>(`/users/search?q=${encodeURIComponent(query)}`),

  getMe: () =>
    apiClient.get<User>('/users/me'),

  updateLanguage: (preferredLanguage: string) =>
    apiClient.put<{ success: boolean; preferredLanguage: string }>('/users/me/language', { preferredLanguage }),
};

export const chatsApi = {
  getAll: () =>
    apiClient.get<Chat[]>('/chats'),

  startDM: (otherUserId: string) =>
    apiClient.post<Chat>('/chats/dm', { otherUserId }),
};

export const messagesApi = {
  getHistory: (roomId: string, limit = 50, offset = 0) =>
    apiClient.get<MessageHistory>(`/messages/${roomId}?limit=${limit}&offset=${offset}`),

  translate: (text: string, targetLanguage: string) =>
    apiClient.post<{ translatedText: string; sourceText: string; targetLanguage: string }>('/messages/translate', {
      text,
      targetLanguage,
    }),
};

export const groupsApi = {
  create: (data: { name: string; memberIds: string[] }) =>
    apiClient.post<Group>('/groups', data),

  getAll: () =>
    apiClient.get<Group[]>('/groups'),

  getById: (groupId: string) =>
    apiClient.get<Group>(`/groups/${groupId}`),
};
