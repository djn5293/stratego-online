import connectPgSimple from 'connect-pg-simple'
import express, { json, type ErrorRequestHandler } from 'express'
import session from 'express-session'
import { Pool, type QueryResultRow } from 'pg'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer, ServerResponse, type IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import cors from "cors";
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import authRouter from './service/auth.ts';
import gameRouter from './service/game.ts';
import inviteRouter from './service/invites.ts';

// import { config } from 'dotenv'
import 'dotenv/config'
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { isClientMessage, type RoomKey, type ServerMessage } from './business/chatProtocols.ts';
import { getMessages, joinRoom, leaveAllRooms, sendClientMessage, type ChatClientState, type ChatRoomRegistry } from './service/chat.ts';
// import { send } from 'node:process';

const DB_PORT = Number(process.env.DB_PORT) || 5432;
const API_PORT = Number(process.env.API_PORT) || 8080;
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT) || 5173;

// Add the authenticated player ID to the data persisted by express-session.
declare module 'express-session' {
  interface SessionData {
    playerId?: number
  }
}

interface Credentials {
  username: string
  password: string
}

// console.log(`${process.env.DB_HOST}`);

// Share one PostgreSQL connection pool between account queries and sessions.
// Railway provides DATABASE_URL (reference to the Postgres service); fall back to discrete vars locally.
const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: DB_PORT, //set the port to the one listed
        user: process.env.DB_USER,
        password: `${process.env.DB_PASSWORD}`, //added empty string concat to ensure interpolation as string
        database: process.env.DB_NAME
      }
);
const PostgreSQLStore = connectPgSimple(session)
const isProduction = process.env.NODE_ENV === 'production'
const sessionSecret = process.env.SESSION_SECRET


const app = express()
// const expressRouter = express.Router(); //create the router

const maxAge = 24 * 60 * 60 * 1000;

//This is to whitelist specific urls to make requests
// Allow only local frontend origins. Credentialed session requests cannot use a wildcard origin.
const allowedOrigins = new Set([
  process.env.ALLOWED_ORIGINS
]);

const corsOptions = {
  origin(
    origin: string | undefined,
    callback: (error: Error | null, allowed?: boolean) => void,
  ) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin not allowed by CORS: ${origin}`));
  },
  credentials: true,
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Authentication"
  ],
  methods: [
    `GET`,
    `POST`,
    `DELETE`,
    `PUT`,
    `OPTIONS`
  ],
  headers: {
    'Access-Control-Allow-Origin': "*"
  }
}

app.use(cors(corsOptions))

// A predictable session secret is required in production so sessions survive
// restarts and cannot be signed with a newly generated secret on each run.
if (isProduction && !sessionSecret) {
  throw new Error('SESSION_SECRET must be set in production')
}

// Parse JSON requests and persist opaque, HTTP-only login sessions in Postgres.
// Railway terminates TLS at its proxy; trust it so Secure cookies are issued.
app.set('trust proxy', 1)
app.use(express.json({ limit: '10kb' }))
const sessionMiddleware = session({
    store: new PostgreSQLStore({
      pool,
      createTableIfMissing: true,
    }),
    secret: sessionSecret ?? randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      // Front end and API live on different sites in production, so the cookie
      // must be SameSite=None (which requires Secure) to be sent on XHR requests.
      sameSite: isProduction ? 'none' : 'lax',
      // Local HTTP development must not set Secure cookies; production requires HTTPS.
      secure: isProduction,
      maxAge: maxAge,
    },
  })
app.use(sessionMiddleware)


/**
 * ########### Routers ##############
 */
app.use(json())
app.use(authRouter)
app.use(gameRouter)
app.use(inviteRouter)


// Validate untrusted request data before it reaches hashing or database queries.
function parseCredentials(body: unknown): Credentials | undefined {
  if (typeof body !== 'object' || body === null) return undefined

  const { username, password } = body as Record<string, unknown>
  if (
    typeof username !== 'string' ||
    !/^[a-zA-Z0-9_]{3,32}$/.test(username) ||
    typeof password !== 'string' ||
    password.length < 8 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    return undefined
  }

  return { username, password }
}

// PostgreSQL uses SQLSTATE 23505 when a unique constraint is violated.
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

// Rotate the session ID on login to prevent session fixation, then persist it
// before responding so the client can immediately use the authenticated cookie.
function startSession(req: express.Request, playerId: number): Promise<void> {
  return new Promise((resolveSession, rejectSession) => {
    req.session.regenerate((error) => {
      if (error) {
        rejectSession(error)
        return
      }

      req.session.playerId = playerId
      req.session.save((saveError) => {
        if (saveError) rejectSession(saveError)
        else resolveSession()
      })
    })
  })
}

// Keep internal errors in server logs while returning a generic response to clients.
const handleError: ErrorRequestHandler = (error, req, res, next) => {
  console.error(error)
  if (res.headersSent) return next(error)
  return res.status(500).json({ error: 'Internal server error.' })
}
app.use(handleError)

const server = createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
const authenticatedPlayerIds = new WeakMap<IncomingMessage, number>()
const wsClientState = new WeakMap<WebSocket, ChatClientState>()
const chatRooms: ChatRoomRegistry = new Map()

function sendSocketMessage(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
}

function rejectUpgrade(socket: Duplex, status: number, statusText: string): void {
  socket.end(`HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\n\r\n`)
}

function rawDataToString(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8')
  if (Buffer.isBuffer(data)) return data.toString('utf8')
  return Buffer.from(new Uint8Array(data as ArrayBuffer)).toString('utf8')
}

server.on('upgrade', (request, socket, head) => {
  const requestUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`)
  if (requestUrl.pathname !== '/chat') {
    rejectUpgrade(socket, 404, 'Not Found')
    return
  }

  const origin = request.headers.origin
  if (origin && !allowedOrigins.has(origin)) {
    rejectUpgrade(socket, 403, 'Forbidden')
    return
  }

  const response = new ServerResponse(request)
  response.assignSocket(socket as import('node:net').Socket)
  sessionMiddleware(
    request as unknown as express.Request,
    response as unknown as express.Response,
    (error) => {
      response.detachSocket(socket as import('node:net').Socket)
      if (error || socket.destroyed) {
        socket.destroy()
        return
      }

      const playerId = (request as unknown as express.Request).session?.playerId
      if (playerId === undefined) {
        rejectUpgrade(socket, 401, 'Unauthorized')
        return
      }

      authenticatedPlayerIds.set(request, playerId)
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request)
      })
    },
  )
})

wss.on('connection', (ws: WebSocket, request: IncomingMessage) => {
  const playerId = authenticatedPlayerIds.get(request)
  if (playerId === undefined) {
    ws.close(1008, 'Authentication required')
    return
  }

  const state: ChatClientState = { id: randomUUID(), playerId, rooms: new Set(), isAlive: true }
  wsClientState.set(ws, state);
  sendSocketMessage(ws, { type: 'welcome', clientId: state.id });

  ws.on('pong', () => {
    state.isAlive = true;
  });

  ws.on('message', (data: RawData) => {
    let incoming: unknown
    try {
      incoming = JSON.parse(rawDataToString(data))
    } catch {
      sendSocketMessage(ws, { type: 'error', message: 'Message must be valid JSON.' })
      return
    }

    if (!isClientMessage(incoming)) {
      sendSocketMessage(ws, { type: 'error', message: 'Invalid chat message.' })
      return
    }

    void (async () => {
      try {
        if (incoming.type === 'join') {
          const roomKey = await joinRoom(chatRooms, ws, state, incoming.room)
          sendSocketMessage(ws, { type: 'joined', room: roomKey, descriptor: incoming.room })
          const messages = await getMessages(chatRooms, state, incoming.room)
          sendSocketMessage(ws, { type: 'history', room: roomKey, messages })
          return
        }

        await sendClientMessage(chatRooms, ws, state, incoming.room, incoming.content);
      } catch (error) {
        sendSocketMessage(ws, {
          type: 'error',
          message: error instanceof Error ? error.message : 'Chat operation failed.',
        })
      }
    })()
  })

  ws.on('close', () => {
    leaveAllRooms(chatRooms, ws, state)
    wsClientState.delete(ws)
  })

  ws.on('error', (error) => {
    console.error('WebSocket error:', error)
  })
});//end of wss.on("connection")

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    const state = wsClientState.get(ws);
    if (!state) continue;

    if (!state.isAlive) {
      ws.terminate();
      continue;
    }

    state.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on('close', () => clearInterval(heartbeat));

// Create tables if missing (all files use IF NOT EXISTS). create-db is skipped: the database already exists.
const ddlDir = join(dirname(fileURLToPath(import.meta.url)), 'ddl', 'create')
for (const name of ['create-table-players','create-table-games','create-table-pieces','create-table-invitations','create-table-lobby-messages','create-table-game-messages','create-table-direct-messages']) {
  await pool.query(await readFile(join(ddlDir, `${name}.sql`), 'utf8'))
}

server.listen(API_PORT, ()=>{
  console.log(`Server is listening on port ${API_PORT}.`)
})

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    "strict-transport-security": `max-age=${maxAge}; includeSubDomains`,
    "x-content-type-options": "nosniff",
    "x-frame-options": "deny",
    "x-xss-protection": "1; mode=block",
    "content-security-policy": "default-src 'self' 'sha256-ljgfRyA+rQLdERYr90sJ9dRLkTYUnUIAHmR1dX6cvmQ='",
    "X-Frame-Options": "'DENY' 'SAMEORIGIN'"
  })
});

// Export these for integration tests and other server-side modules.

// const server = createServer(app); //made purely to give something to the websocket server.

export { app, pool }
