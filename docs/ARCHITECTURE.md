# Relay — architecture and API contract

Relay is a real-time chat app: direct and group chats, presence, typing indicators,
read receipts, image/file sharing and optional AI helpers (smart replies, chat summaries).
This document is the contract between `backend/` and `frontend/`.

## Stack

| Layer | Choice |
|---|---|
| Backend | Node 22, Express 4, TypeScript, Mongoose 8, Socket.IO 4, zod, JWT in an httpOnly cookie |
| Frontend | React 18 + TypeScript (Vite), Tailwind CSS, Zustand (client state), TanStack Query (server state), socket.io-client, lucide-react |
| Storage | MongoDB; uploads to S3 when configured, otherwise local disk (`backend/uploads`) |
| AI | Any OpenAI-compatible chat API via LangChain (`@langchain/openai`); disabled when `AI_API_KEY` is unset |
| Tests | Vitest + Supertest (backend, against a real MongoDB), Vitest + Testing Library (frontend) |

In production the backend serves the built frontend, so the app deploys as one service.

## Environment (`backend/.env`, see `backend/.env.example`)

| Variable | Required | Notes |
|---|---|---|
| `PORT` | no | default `5000` |
| `MONGODB_URI` | yes | |
| `JWT_SECRET` | yes | at least 32 characters |
| `CLIENT_URL` | no | CORS origin in development, default `http://localhost:5173` |
| `NODE_ENV` | no | `production` serves `frontend/dist` |
| `S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | no | all set → S3 uploads; otherwise local disk |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | no | OpenAI-compatible endpoint; unset key → AI endpoints return 503 |

## Data model

- **User**: `fullName`, `username` (unique, lowercase, 3–20 chars `[a-z0-9_]`), `password` (bcrypt, `select: false`), `avatarUrl?`, `bio?`, `lastSeen`, timestamps.
- **Conversation**: `type: "direct" | "group"`, `participants: ObjectId[]`, `name?` (groups), `admins: ObjectId[]` (groups), `createdBy`, `directKey?` (sorted participant ids joined by `:`, unique + sparse, direct chats only), `lastMessage?: ObjectId`, timestamps. Index `{ participants: 1, updatedAt: -1 }`.
- **Message**: `conversationId`, `sender`, `text` (≤ 4000 chars, may be empty when there are attachments), `attachments: [{ url, name, mimeType, size }]`, `readBy: ObjectId[]`, `type: "text" | "system"`, timestamps. Index `{ conversationId: 1, createdAt: -1 }`.

## JSON shapes returned by the API

```ts
type PublicUser = { _id: string; fullName: string; username: string; avatarUrl?: string; bio?: string; lastSeen: string };
type Attachment = { url: string; name: string; mimeType: string; size: number };
type Message = { _id: string; conversationId: string; sender: PublicUser; text: string; attachments: Attachment[];
                 readBy: string[]; type: "text" | "system"; createdAt: string };
type CallHistoryEntry = { id: string; conversationId: string; peer: PublicUser; direction: "incoming" | "outgoing";
                          status: "completed" | "missed" | "declined"; duration?: string; createdAt: string };
type Conversation = { _id: string; type: "direct" | "group"; name?: string; participants: PublicUser[]; admins: string[];
                      lastMessage?: Message; unreadCount: number; updatedAt: string };
type ApiError = { error: { code: string; message: string; details?: unknown } };
```

Errors always use `ApiError` with a matching HTTP status (400 validation, 401 unauthenticated,
403 not a member/admin, 404 not found, 409 conflict, 413 file too large, 429 rate limited, 503 AI disabled).

## REST API (all under `/api`, JSON, cookie auth unless marked public)

| Method & path | Body / query | Response |
|---|---|---|
| `GET /health` (public) | | `{ status: "ok" }` |
| `POST /auth/signup` (public) | `{ fullName, username, password, confirmPassword }` | `201 PublicUser` + sets cookie |
| `POST /auth/login` (public) | `{ username, password }` | `PublicUser` + sets cookie |
| `POST /auth/logout` | | `204` + clears cookie |
| `GET /auth/me` | | `PublicUser` |
| `PATCH /users/me` | `{ fullName?, bio?, avatarUrl? }` | `PublicUser` |
| `GET /users` | `?search=` (matches fullName/username, max 20, excludes me) | `PublicUser[]` |
| `GET /conversations` | | `Conversation[]` (most recent first) |
| `GET /conversations/calls` | `?search=&before=<ISO date>&limit=30` (max 50) | `{ calls: CallHistoryEntry[], nextCursor: string \| null }` |
| `POST /conversations/direct` | `{ userId }` | `Conversation` (existing or new) |
| `POST /conversations/group` | `{ name, memberIds: string[] }` (≥ 2 others) | `201 Conversation` |
| `PATCH /conversations/:id` | `{ name }` (group admin) | `Conversation` |
| `POST /conversations/:id/members` | `{ userIds }` (group admin) | `Conversation` |
| `DELETE /conversations/:id/members/:userId` | admin removes, or self leaves | `Conversation` or `204` when the caller left |
| `GET /conversations/:id/messages` | `?before=<ISO date>&limit=30` (max 50) | `{ messages: Message[] (oldest→newest), nextCursor: string \| null }` |
| `POST /conversations/:id/messages` | `{ text?, attachments? }` (one of them required) | `201 Message` |
| `POST /conversations/:id/read` | | `204` |
| `POST /uploads` | multipart `file` (≤ 10 MB; images, PDF, text, zip) | `201 Attachment` |
| `GET /ai/status` | | `{ enabled: boolean }` |
| `POST /ai/smart-replies` | `{ conversationId }` | `{ suggestions: string[] }` (up to 3) |
| `POST /ai/summary` | `{ conversationId }` | `{ summary: string }` |

Group-membership changes insert a `system` message ("Ana added Ravi").

## Socket.IO

The client connects to the same origin with `withCredentials: true`; the server authenticates
the handshake with the `jwt` cookie. On connect the server joins the socket to `user:<id>` and
`conv:<id>` for each of the user's conversations.

| Direction | Event | Payload |
|---|---|---|
| server → client | `presence:snapshot` | `{ onlineUserIds: string[] }` (sent once after connect) |
| server → client | `presence:update` | `{ userId, online: boolean, lastSeen: string }` |
| server → client | `message:new` | `{ message: Message }` |
| server → client | `conversation:upsert` | `{ conversation: Conversation }` (created, renamed, members changed; `unreadCount` is per recipient) |
| server → client | `conversation:removed` | `{ conversationId }` (you were removed) |
| server → client | `message:read` | `{ conversationId, userId, readAt }` |
| server → client | `typing` | `{ conversationId, userId, isTyping: boolean }` |
| client → server | `typing` | `{ conversationId, isTyping: boolean }` |
| server → client | `voice:incoming` | `{ callId, conversationId, caller: PublicUser }` |
| server → client | `voice:accepted` | `{ callId }` |
| server → client | `voice:offer`, `voice:answer` | `{ callId, description: { type, sdp } }` |
| server → client | `voice:ice` | `{ callId, candidate }` |
| server → client | `voice:ended` | `{ callId, reason }` |
| server → client | `voice:error` | `{ callId?, code }` |
| client → server | `voice:call:start` | `{ conversationId }` + acknowledgement |
| client → server | `voice:call:accept`, `voice:call:active`, `voice:call:reject`, `voice:call:cancel`, `voice:call:hangup` | `{ callId }` + acknowledgement |
| client → server | `voice:offer`, `voice:answer` | `{ callId, description: { type, sdp } }` |
| client → server | `voice:ice` | `{ callId, candidate }` |

Audio calls are one-to-one and require both users to be online. Call signaling state is
ephemeral and held in backend memory; audio travels peer-to-peer using WebRTC. Call outcomes
are saved as system messages in the direct chat, so both participants can see the activity
there and in the paginated call history endpoint. The current MVP uses public STUN servers
only, so calls may not connect on restrictive NATs or firewalls; a TURN service is needed for
reliable connectivity across those networks. Direct audio and video calls are supported; group calls are not.

## Security rules

- helmet, CORS limited to `CLIENT_URL` in development, `express-rate-limit` (auth: 20 per 15 min per IP; API: 300 per 15 min).
- Every conversation route checks that the caller is a participant (403 otherwise).
- zod validation on every body and query; message text is stored as plain text and never rendered as HTML.
- Uploads: MIME allowlist, 10 MB limit, random file names.
- AI prompts include only the last 30 messages of a conversation the caller belongs to.
