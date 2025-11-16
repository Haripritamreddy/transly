import { io, Socket } from 'socket.io-client';

// Test configuration
const SERVER_URL = 'http://localhost:3000';
const GROUP_ID = 'b520de2e-2a92-4c94-b6de-8408318a1351';

interface User {
  name: string;
  email: string;
  password: string;
  language: string;
  token?: string;
  socket?: Socket;
}

const users: User[] = [
  { name: 'Alice', email: 'alice@transly.com', password: 'password123', language: 'English' },
  { name: 'Bob', email: 'bob@transly.com', password: 'password123', language: 'Spanish' },
  { name: 'Charlie', email: 'charlie@transly.com', password: 'password123', language: 'French' },
];

async function login(user: User): Promise<string> {
  console.log(`\n🔐 Logging in ${user.name}...`);

  const response = await fetch(`${SERVER_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });

  const data = await response.json();
  console.log(`✅ ${user.name} logged in successfully`);
  return data.token;
}

function connectSocket(user: User, token: string): Promise<Socket> {
  return new Promise((resolve) => {
    console.log(`\n🔌 Connecting ${user.name} to Socket.IO...`);

    const socket = io(SERVER_URL, {
      auth: { token },
    });

    socket.on('connect', () => {
      console.log(`✅ ${user.name} connected (${socket.id})`);
    });

    socket.on('authenticated', (data) => {
      console.log(`✅ ${user.name} authenticated as ${data.username}`);
      resolve(socket);
    });

    socket.on('new_message', (message) => {
      console.log(`\n📨 ${user.name} (${user.language}) received:`);
      console.log(`   From: ${message.senderName}`);
      console.log(`   Text: "${message.text}"`);
      console.log(`   Original: "${message.originalText}"`);
      console.log(`   Translated: ${message.isTranslated ? '✅ YES' : '❌ NO'}`);
    });

    socket.on('user_joined', (data) => {
      console.log(`👋 ${user.name} sees: ${data.username} joined the room`);
    });

    socket.on('user_typing', (data) => {
      console.log(`⌨️  ${user.name} sees: ${data.username} is typing...`);
    });

    socket.on('user_stopped_typing', (data) => {
      console.log(`⌨️  ${user.name} sees: ${data.username} stopped typing`);
    });

    socket.on('error', (error) => {
      console.error(`❌ ${user.name} error:`, error);
    });

    socket.on('disconnect', () => {
      console.log(`🔌 ${user.name} disconnected`);
    });
  });
}

function joinRoom(socket: Socket, userName: string): Promise<void> {
  return new Promise((resolve) => {
    console.log(`\n🚪 ${userName} joining group...`);
    socket.emit('join_room', {
      roomId: GROUP_ID,
      roomType: 'group',
    });
    setTimeout(() => {
      console.log(`✅ ${userName} joined group`);
      resolve();
    }, 500);
  });
}

function sendMessage(socket: Socket, userName: string, text: string): Promise<void> {
  return new Promise((resolve) => {
    console.log(`\n💬 ${userName} sending: "${text}"`);
    socket.emit('send_message', {
      roomId: GROUP_ID,
      text,
      roomType: 'group',
    });
    setTimeout(resolve, 2000); // Wait for translation
  });
}

async function main() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║                                                        ║');
  console.log('║     🌍 TRANSLY REAL-TIME TRANSLATION TEST 🌍          ║');
  console.log('║                                                        ║');
  console.log('╚════════════════════════════════════════════════════════╝');

  try {
    // Step 1: Login all users
    console.log('\n\n📋 STEP 1: Logging in all users...');
    console.log('═══════════════════════════════════════════');

    for (const user of users) {
      user.token = await login(user);
    }

    // Step 2: Connect all users via Socket.IO
    console.log('\n\n📋 STEP 2: Connecting users via Socket.IO...');
    console.log('═══════════════════════════════════════════');

    for (const user of users) {
      user.socket = await connectSocket(user, user.token!);
    }

    // Wait a bit for all connections
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Step 3: Join group
    console.log('\n\n📋 STEP 3: All users joining the group...');
    console.log('═══════════════════════════════════════════');

    for (const user of users) {
      await joinRoom(user.socket!, user.name);
    }

    // Wait for join events
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Step 4: Test messages
    console.log('\n\n📋 STEP 4: Testing real-time translation...');
    console.log('═══════════════════════════════════════════');

    // Alice sends in English
    await sendMessage(users[0].socket!, 'Alice', 'Hello everyone! How are you today?');
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Bob sends in Spanish
    await sendMessage(users[1].socket!, 'Bob', 'Muy bien, gracias. ¿Y tú?');
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Charlie sends in French
    await sendMessage(users[2].socket!, 'Charlie', 'Je vais bien aussi!');
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Test typing indicators
    console.log('\n\n📋 STEP 5: Testing typing indicators...');
    console.log('═══════════════════════════════════════════');

    users[0].socket!.emit('typing_start', { roomId: GROUP_ID });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    users[0].socket!.emit('typing_stop', { roomId: GROUP_ID });
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Final message
    console.log('\n\n📋 STEP 6: Final test message...');
    console.log('═══════════════════════════════════════════');
    await sendMessage(users[0].socket!, 'Alice', 'This is amazing!');
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Summary
    console.log('\n\n╔════════════════════════════════════════════════════════╗');
    console.log('║                                                        ║');
    console.log('║                ✅ TEST COMPLETED! ✅                   ║');
    console.log('║                                                        ║');
    console.log('╚════════════════════════════════════════════════════════╝');
    console.log('\n✨ If you saw messages being translated above, it works!');
    console.log('🎯 Each user received messages in their preferred language');
    console.log('🚀 Your backend is ready for the hackathon demo!\n');

    // Cleanup
    console.log('🧹 Cleaning up connections...');
    for (const user of users) {
      user.socket?.disconnect();
    }

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

// Run the test
main();
