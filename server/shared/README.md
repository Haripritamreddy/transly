# Transly Backend API Contract

This folder contains shared types and contracts between the backend and frontend.

## Files to Copy to Frontend

Copy these files to your frontend project:
- `types.ts` - TypeScript interfaces for data models
- `events.ts` - Socket.IO event contracts
- `constants.ts` - Shared constants (languages, limits, error codes)

## REST API Endpoints

### Authentication

#### POST `/auth/register`
Register a new user.

**Request:**
```json
{
  "username": "string",
  "email": "string",
  "password": "string",
  "preferredLanguage": "en"
}
```

**Response:**
```json
{
  "user": {
    "id": "uuid",
    "username": "string",
    "email": "string",
    "preferredLanguage": "en",
    "createdAt": "ISO8601"
  },
  "token": "JWT token",
  "refreshToken": "JWT refresh token"
}
```

#### POST `/auth/login`
Login existing user.

**Request:**
```json
{
  "email": "string",
  "password": "string"
}
```

**Response:** Same as register

---

### Users

#### GET `/users/search?q=username`
Search for users by username.

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
[
  {
    "id": "uuid",
    "username": "string",
    "preferredLanguage": "en",
    "online": true
  }
]
```

#### PUT `/users/me/language`
Update user's preferred language.

**Headers:**
```
Authorization: Bearer <token>
```

**Request:**
```json
{
  "preferredLanguage": "es"
}
```

**Response:**
```json
{
  "success": true
}
```

---

### Messages

#### GET `/messages/:roomId?limit=50&offset=0`
Fetch message history for a room.

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "messages": [
    {
      "id": "uuid",
      "roomId": "uuid",
      "senderId": "uuid",
      "senderName": "string",
      "text": "translated text",
      "originalText": "original text",
      "originalLanguage": "en",
      "timestamp": "ISO8601",
      "isTranslated": true
    }
  ],
  "hasMore": true,
  "total": 150
}
```

---

### Groups

#### POST `/groups`
Create a new group.

**Headers:**
```
Authorization: Bearer <token>
```

**Request:**
```json
{
  "name": "My Group",
  "memberIds": ["uuid1", "uuid2", "uuid3"]
}
```

**Response:**
```json
{
  "id": "uuid",
  "name": "My Group",
  "members": [...],
  "createdBy": "uuid",
  "createdAt": "ISO8601"
}
```

#### GET `/groups`
List user's groups.

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
[
  {
    "id": "uuid",
    "name": "My Group",
    "memberCount": 3,
    "lastMessage": {
      "text": "Hello!",
      "timestamp": "ISO8601"
    }
  }
]
```

---

## WebSocket Connection

### Connecting

```typescript
import { io } from 'socket.io-client';

const socket = io('https://your-backend-url.com', {
  auth: {
    token: 'your-jwt-token'
  }
});

// Listen for authentication success
socket.on('authenticated', (data) => {
  console.log('Authenticated as:', data.username);
});

// Listen for errors
socket.on('error', (data) => {
  console.error('Socket error:', data.message, data.code);
});
```

### Client to Server Events

```typescript
// Join a room (required before sending/receiving messages)
socket.emit('join_room', {
  roomId: 'room-uuid-or-dm-id',
  roomType: 'group' // or 'dm'
});

// Send a message
socket.emit('send_message', {
  roomId: 'room-uuid',
  text: 'Hello, world!',
  roomType: 'group'
});

// Typing indicators
socket.emit('typing_start', { roomId: 'room-uuid' });
socket.emit('typing_stop', { roomId: 'room-uuid' });

// Leave a room
socket.emit('leave_room', { roomId: 'room-uuid' });
```

### Server to Client Events

```typescript
// Receive new message (already translated to your language!)
socket.on('new_message', (message) => {
  console.log('New message:', message.text);
  // message.text is in your preferred language
  // message.originalText contains the original
});

// Typing indicators
socket.on('user_typing', (data) => {
  console.log(`${data.username} is typing...`);
});

socket.on('user_stopped_typing', (data) => {
  console.log(`User ${data.userId} stopped typing`);
});

// Presence events
socket.on('user_joined', (data) => {
  console.log(`${data.username} joined the room`);
});

socket.on('user_left', (data) => {
  console.log(`User ${data.userId} left the room`);
});

socket.on('user_online', (data) => {
  console.log(`User ${data.userId} is online`);
});

socket.on('user_offline', (data) => {
  console.log(`User ${data.userId} is offline`);
});
```

## DM Room ID Format

For direct messages between two users, create a consistent room ID:

```typescript
// Always sort user IDs to ensure same room ID regardless of who initiates
const dmRoomId = [userId1, userId2].sort().join(':');
```

Example: If user A (id: `abc`) messages user B (id: `xyz`), the room ID is `abc:xyz`.

## Environment Variables

Add these to your frontend `.env`:

```env
VITE_API_URL=https://your-backend.railway.app
VITE_SOCKET_URL=https://your-backend.railway.app
```

## Error Handling

All errors follow this format:

```typescript
{
  message: "Human-readable error message",
  code: "ERROR_CODE" // See constants.ts for all codes
}
```

## Testing

Use [Socket.IO Client Tool](https://amritb.github.io/socketio-client-tool/) for testing WebSocket events during development.
