# Testing Socket.IO Real-Time Chat & Translation

This guide shows you how to test the real-time translation feature where group members see messages in their preferred language.

---

## Method 1: Using Web-Based Socket.IO Client Tool (Easiest)

### Step 1: Get User Tokens

First, login as each user to get their JWT tokens:

```bash
# Login as Alice (English)
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@transly.com","password":"password123"}' | jq -r '.token'

# Login as Bob (Spanish)
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"bob@transly.com","password":"password123"}' | jq -r '.token'

# Login as Charlie (French)
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"charlie@transly.com","password":"password123"}' | jq -r '.token'
```

### Step 2: Open Socket.IO Client Tool

1. Go to: **https://amritb.github.io/socketio-client-tool/**
2. Open it in **3 different browser windows/tabs** (one for each user)

### Step 3: Connect Each User

**Window 1 - Alice (English):**
- **Server URL**: `http://localhost:3000`
- **Auth**: Click "Add Auth" → Key: `token`, Value: `<ALICE_TOKEN>`
- Click **Connect**
- Wait for `authenticated` event: `{"userId":"...", "username":"alice"}`

**Window 2 - Bob (Spanish):**
- **Server URL**: `http://localhost:3000`
- **Auth**: Click "Add Auth" → Key: `token`, Value: `<BOB_TOKEN>`
- Click **Connect**
- Wait for `authenticated` event

**Window 3 - Charlie (French):**
- **Server URL**: `http://localhost:3000`
- **Auth**: Click "Add Auth" → Key: `token`, Value: `<CHARLIE_TOKEN>`
- Click **Connect**
- Wait for `authenticated` event

### Step 4: Join the Group

In **all 3 windows**, emit the `join_room` event:

**Event Name**: `join_room`
**Data**:
```json
{
  "roomId": "b520de2e-2a92-4c94-b6de-8408318a1351",
  "roomType": "group"
}
```

You should see `user_joined` events in other windows.

### Step 5: Send a Message

**In Alice's window**, emit `send_message`:

**Event Name**: `send_message`
**Data**:
```json
{
  "roomId": "b520de2e-2a92-4c94-b6de-8408318a1351",
  "text": "Hello everyone!",
  "roomType": "group"
}
```

### Step 6: Observe the Magic! ✨

Each user will receive a `new_message` event with the text **translated to their language**:

**Alice sees (English):**
```json
{
  "id": "...",
  "roomId": "b520de2e-2a92-4c94-b6de-8408318a1351",
  "senderId": "...",
  "senderName": "alice",
  "text": "Hello everyone!",
  "originalText": "Hello everyone!",
  "originalLanguage": "en",
  "timestamp": "...",
  "isTranslated": false
}
```

**Bob sees (Spanish):**
```json
{
  "text": "¡Hola a todos!",
  "isTranslated": true
}
```

**Charlie sees (French):**
```json
{
  "text": "Bonjour à tous !",
  "isTranslated": true
}
```

---

## Method 2: Using Node.js Test Script (Automated)

I'll create a test script that simulates all 3 users.

### Step 1: Install socket.io-client

```bash
bun add -d socket.io-client
```

### Step 2: Run the Test Script

```bash
bun run test-socket.ts
```

The script will:
1. Login as all 3 users
2. Connect via Socket.IO
3. Join the group
4. Send messages from each user
5. Show translations received by each user

---

## Method 3: Using Browser Console (Quick Test)

### Step 1: Create HTML Test Page

Save this as `socket-test.html` and open in 3 browser windows:

```html
<!DOCTYPE html>
<html>
<head>
  <title>Transly Socket Test</title>
  <script src="https://cdn.socket.io/4.6.0/socket.io.min.js"></script>
  <style>
    body { font-family: monospace; padding: 20px; }
    #messages { height: 400px; overflow-y: auto; border: 1px solid #ccc; padding: 10px; margin: 10px 0; }
    .message { margin: 5px 0; padding: 5px; background: #f0f0f0; }
    .translated { background: #e3f2fd; }
    input, button { padding: 10px; margin: 5px; }
  </style>
</head>
<body>
  <h1>Transly Socket.IO Test</h1>

  <div>
    <label>User Token:</label>
    <input id="token" type="text" placeholder="Paste JWT token here" style="width: 500px;">
  </div>

  <div>
    <label>Username:</label>
    <input id="username" type="text" placeholder="alice/bob/charlie">
  </div>

  <div>
    <button onclick="connect()">Connect</button>
    <button onclick="joinGroup()">Join Group</button>
    <span id="status">Disconnected</span>
  </div>

  <div>
    <input id="messageInput" type="text" placeholder="Type a message..." style="width: 400px;">
    <button onclick="sendMessage()">Send</button>
  </div>

  <h3>Messages:</h3>
  <div id="messages"></div>

  <script>
    let socket;
    const groupId = 'b520de2e-2a92-4c94-b6de-8408318a1351';

    function connect() {
      const token = document.getElementById('token').value;
      const username = document.getElementById('username').value;

      socket = io('http://localhost:3000', {
        auth: { token }
      });

      socket.on('connect', () => {
        document.getElementById('status').textContent = 'Connected';
        document.getElementById('status').style.color = 'green';
        addMessage('System', 'Connected to server');
      });

      socket.on('authenticated', (data) => {
        addMessage('System', `Authenticated as ${data.username}`);
      });

      socket.on('new_message', (msg) => {
        const translated = msg.isTranslated ? ' [TRANSLATED]' : '';
        addMessage(msg.senderName, msg.text + translated, msg.isTranslated);
      });

      socket.on('user_joined', (data) => {
        addMessage('System', `${data.username} joined`);
      });

      socket.on('user_typing', (data) => {
        addMessage('System', `${data.username} is typing...`);
      });

      socket.on('error', (err) => {
        addMessage('Error', err.message);
      });
    }

    function joinGroup() {
      socket.emit('join_room', {
        roomId: groupId,
        roomType: 'group'
      });
      addMessage('System', 'Joined group');
    }

    function sendMessage() {
      const text = document.getElementById('messageInput').value;
      socket.emit('send_message', {
        roomId: groupId,
        text: text,
        roomType: 'group'
      });
      document.getElementById('messageInput').value = '';
    }

    function addMessage(sender, text, isTranslated = false) {
      const div = document.createElement('div');
      div.className = 'message' + (isTranslated ? ' translated' : '');
      div.innerHTML = `<strong>${sender}:</strong> ${text}`;
      document.getElementById('messages').appendChild(div);
      document.getElementById('messages').scrollTop = document.getElementById('messages').scrollHeight;
    }
  </script>
</body>
</html>
```

### Step 2: Test It

1. Open `socket-test.html` in 3 browser windows
2. Paste each user's token and username
3. Click "Connect" then "Join Group" in all windows
4. Type a message in one window
5. Watch it appear translated in the other windows!

---

## Testing Typing Indicators

In the Socket.IO client tool or HTML test page:

**Start typing:**
```json
{
  "roomId": "b520de2e-2a92-4c94-b6de-8408318a1351"
}
```
Event: `typing_start`

**Stop typing:**
```json
{
  "roomId": "b520de2e-2a92-4c94-b6de-8408318a1351"
}
```
Event: `typing_stop`

Other users will receive `user_typing` and `user_stopped_typing` events.

---

## Quick Test Scenarios

### Scenario 1: Basic Translation Test

1. Alice sends: "Good morning!"
2. Bob sees: "¡Buenos días!"
3. Charlie sees: "Bonjour !"

### Scenario 2: Conversation Flow

1. Alice: "How are you?"
2. Bob: "Muy bien, gracias" (Bob writes in Spanish)
3. Alice sees: "Very well, thank you"
4. Charlie sees: "Très bien, merci"

### Scenario 3: Multi-User Rapid Fire

1. Alice: "Hello"
2. Bob: "Hola"
3. Charlie: "Bonjour"
4. Everyone sees all 3 messages in their own language

---

## Expected Behavior Checklist

- ✅ Users can connect with JWT token
- ✅ Users receive `authenticated` event
- ✅ Users can join group rooms
- ✅ Messages are saved to database
- ✅ Each user receives message in their preferred language
- ✅ `isTranslated` flag is correct
- ✅ Original text is preserved
- ✅ Typing indicators work
- ✅ User join/leave notifications work
- ✅ Translations are cached (check server logs)

---

## Debugging Tips

### Check Server Logs

When a message is sent, you should see in the server console:

```
[Translation] Cache miss, calling lingo.dev API for <messageId>:en:es
[Translation] Batch translating to 2 languages
[Socket] Message sent in room b520de2e-2a92-4c94-b6de-8408318a1351 by alice
```

### Check Database

Verify messages are saved:

```bash
# In Supabase SQL Editor
SELECT * FROM messages ORDER BY created_at DESC LIMIT 10;
SELECT * FROM translation_cache ORDER BY created_at DESC LIMIT 10;
```

### Common Issues

1. **"Authentication error"**: Token expired or invalid
   - Solution: Get a fresh token with `/auth/login`

2. **"Message not received by other users"**: Not in same room
   - Solution: Ensure all users called `join_room` with same `roomId`

3. **"Seeing original text instead of translation"**: Language preference issue
   - Solution: Check user's `preferredLanguage` in database

4. **"Translation taking too long"**: First message (cache miss)
   - Solution: Normal! Subsequent messages will be instant (cached)

---

## Performance Testing

### Test Cache Performance

Send the **same message** twice:

**First time:**
- Should take ~2-6 seconds (API call)
- Server logs: "Cache miss, calling lingo.dev API"

**Second time:**
- Should be instant (< 100ms)
- Server logs: "Redis cache hit" or "Memory cache hit"

---

## Video Demo Script

Perfect for hackathon presentation:

1. **Setup (5 seconds)**
   - Show 3 browser windows side by side
   - Label them: "Alice 🇺🇸", "Bob 🇪🇸", "Charlie 🇫🇷"

2. **Connect (10 seconds)**
   - Connect all 3 users
   - Show "authenticated" confirmations

3. **Join Group (5 seconds)**
   - All join "Transly Team"
   - Show join notifications

4. **The Magic Moment (15 seconds)**
   - Alice types: "Hello! Let's work together on this project."
   - **Pause for effect**
   - Bob sees: "¡Hola! Trabajemos juntos en este proyecto."
   - Charlie sees: "Bonjour ! Travaillons ensemble sur ce projet."

5. **Show It's Real-Time (10 seconds)**
   - Bob types (in Spanish): "Perfecto, estoy listo"
   - Alice sees: "Perfect, I'm ready"
   - Charlie sees: "Parfait, je suis prêt"

6. **Highlight Features (5 seconds)**
   - Point out typing indicators
   - Show translation cache logs (instant 2nd message)

**Total demo: 50 seconds of pure wow factor! 🎬**

---

## Ready to Test?

1. Start the server: `bun run dev`
2. Choose a testing method above
3. Follow the steps
4. Watch the real-time translation magic happen! ✨

Good luck with your hackathon! 🚀
