# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Transly is a real-time translation chat application built as a monorepo with separate client and server directories. The backend uses Socket.IO for real-time messaging with automatic translation via lingo.dev API, while the frontend is a React + TypeScript app using Vite.

## Repository Structure

```
transly/
├── client/          # React frontend (Vite + TypeScript)
├── server/          # Express + Socket.IO backend
│   ├── shared/      # CRITICAL: Types & contracts shared with frontend
│   └── database/    # Supabase schema
```

## Development Commands

### Server (run from `/server`)

```bash
# Development with hot reload
bun run dev

# Production build
bun run build
bun run start
```

**Server runs on:** `http://localhost:3000`

### Client (run from `/client`)

```bash
# Development server
npm run dev
# OR
bun run dev

# Production build
npm run build

# Type checking
tsc -b

# Linting
npm run lint
```

**Client runs on:** `http://localhost:5173` (Vite default)

## Architecture

### Backend Architecture

**Core Pattern:** Express REST API + Socket.IO WebSocket server with 3-layer caching

**Key Components:**
- `server.ts` - Main entry point, initializes Express and Socket.IO
- `socket/index.ts` - Socket.IO event handlers and authentication
- `services/translation.ts` - Translation service with 3-layer caching (Memory → Redis → PostgreSQL → lingo.dev)
- `routes/` - REST API endpoints (auth, users, messages, groups, chats)
- `config/` - Supabase and Redis client configuration
- `middleware/auth.ts` - JWT authentication middleware

**Translation Flow:**
1. User sends message in their language
2. Message saved to PostgreSQL with original text
3. System detects all unique languages in the room
4. Check cache layers (Memory → Redis → DB) for existing translations
5. If not cached, batch translate via lingo.dev API
6. Cache translations at all layers
7. Broadcast to each user in their preferred language

**Database:** Supabase (PostgreSQL) with schema in `database/schema.sql`

**Caching:** Redis (Upstash) for distributed caching and Socket.IO adapter

**Authentication:** JWT tokens with refresh tokens, 1-hour expiry

### Frontend Architecture

**Core Pattern:** React + React Router + Zustand state management

**Key Components:**
- `App.tsx` - Router setup with authentication guards
- `pages/` - Login, Register, Chat pages
- `store/` - Zustand stores (authStore, chatStore)
- `components/` - ChatSidebar, ChatRoom, NewChatModal
- `api/` - API client functions

**State Management:**
- `authStore` - User authentication, JWT token management
- `chatStore` - Chat state, messages, Socket.IO connection

**Socket.IO Integration:**
The frontend connects to Socket.IO with JWT auth token. Socket instance is managed in the chat store.

### The `/shared` Folder Contract

**CRITICAL:** The `server/shared/` directory contains the API contract between frontend and backend:
- `types.ts` - Shared TypeScript interfaces (User, Message, Group, etc.)
- `events.ts` - Socket.IO event type definitions
- `constants.ts` - Supported languages, error codes, limits
- `README.md` - Complete API documentation

**When modifying API contracts:** Always update the `/shared` folder and ensure frontend is synchronized.

## Key Implementation Details

### Socket.IO Events

**Client → Server:**
- `join_room` - Join a group or DM room
- `send_message` - Send a message to a room
- `typing_start/typing_stop` - Typing indicators
- `leave_room` - Leave a room

**Server → Client:**
- `new_message` - Receive translated message
- `user_typing/user_stopped_typing` - Typing indicators
- `user_joined/user_left` - Room presence
- `user_online/user_offline` - Global presence
- `authenticated` - Connection authenticated
- `error` - Error events

### Environment Variables

**Server (.env):**
```
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
REDIS_URL=...
LINGODOTDEV_API_KEY=...
JWT_SECRET=...
JWT_REFRESH_SECRET=...
CORS_ORIGIN=*
```

**Client (.env):**
```
VITE_API_URL=http://localhost:3000
VITE_SOCKET_URL=http://localhost:3000
```

### Database Setup

Before running the server:
1. Go to Supabase Dashboard
2. Navigate to SQL Editor
3. Run `server/database/schema.sql`
4. Verify tables created: `users`, `messages`, `groups`, `group_members`, `translation_cache`

## REST API Endpoints

**Authentication:**
- `POST /auth/register` - Register new user
- `POST /auth/login` - Login user
- `POST /auth/refresh` - Refresh access token

**Users:**
- `GET /users/me` - Get current user (requires auth)
- `GET /users/search?q=username` - Search users (requires auth)
- `PUT /users/me/language` - Update language preference (requires auth)

**Groups:**
- `POST /groups` - Create group (requires auth)
- `GET /groups` - List user's groups (requires auth)
- `GET /groups/:groupId` - Get group details (requires auth)

**Chats:**
- `GET /chats` - Get all chats (groups + DMs) for user (requires auth)

**Messages:**
- `GET /messages/:roomId?limit=50&offset=0` - Get message history (requires auth, returns translated messages)

**Health Check:**
- `GET /health` - Server health status (no auth required)

All authenticated endpoints require `Authorization: Bearer <token>` header.

## Common Development Patterns

### Adding a New REST Endpoint

1. Create/modify route file in `server/src/routes/`
2. Add route to `server.ts`
3. Use `authenticate` middleware for protected routes
4. Return consistent error format: `{ error, code }`

### Adding a New Socket Event

1. Update type definitions in `server/shared/events.ts`
2. Add handler in `server/src/socket/index.ts`
3. Update frontend Socket.IO listeners
4. Document in `server/shared/README.md`

### Translation Cache Strategy

The translation service uses a 3-layer cache:
- Layer 1: In-memory LRU cache (10k items)
- Layer 2: Redis distributed cache
- Layer 3: PostgreSQL persistent cache
- Layer 4: lingo.dev API (fallback)

When translating, always batch translate all required languages in one API call to minimize costs.

## TypeScript Configuration

**Server:** ES2022 modules with Node resolution, output to `dist/`

**Client:** Vite React template with strict mode, separate app and node configs

## Testing

Manual testing resources available:
- `server/TESTS.md` - Complete testing guide
- `server/socket-test.html` - Socket.IO test client
- `server/test-socket.ts` - Socket test script
- `server/SOCKET_TESTING.md` - Socket testing documentation

Test users documented in `server/FRONTEND_HANDOFF.md`.

## Important Notes

- The server uses ES modules (`.js` extensions in imports)
- Socket.IO authentication happens via JWT token in `auth` object during connection
- All messages are automatically translated based on recipient's `preferredLanguage`
- DM room IDs are created by sorting user IDs: `[userId1, userId2].sort().join(':')`
- Translation cache hit rate is ~95% after warmup
- First translation takes 2-6 seconds, cached translations < 100ms

## Common Issues

**Port 3000 already in use:**
```bash
lsof -ti:3000 | xargs kill -9
```

**Database connection errors:**
Ensure `database/schema.sql` has been run in Supabase

**Socket.IO not connecting:**
Check CORS_ORIGIN includes frontend URL and JWT token is valid

**Missing translations:**
Check user's `preferredLanguage` is set and is a supported language
