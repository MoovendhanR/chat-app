# Relay

**A real-time chat app for teams and friends: direct and group chats, live typing and read receipts, file sharing and optional AI helpers.**

[![CI](https://github.com/MoovendhanR/chat-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MoovendhanR/chat-app/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22-5fa04e?logo=nodedotjs&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-8-47a248?logo=mongodb&logoColor=white)

[Live demo](https://relay-chat-q4o7.onrender.com/)

![Relay group chat in dark mode, with a typing indicator, an image and a PDF](docs/screenshots/chat-dark.png)

## Features

- **Direct and group chats.** Start a chat from the people search, or create a group with two or more people. Group admins can rename the group and add or remove members; everyone can leave. Every change is recorded in the chat ("Priya added Rahul").
- **Real time over Socket.IO.** New messages, conversation updates, typing indicators and online presence arrive instantly in every open tab.
- **Read receipts and unread counts.** ✓ sent, ✓✓ read, and a per-conversation unread badge.
- **Pinned conversations.** Pin important chats from the conversation list to keep them at the top and filter the sidebar to pinned chats.
- **Images and files.** Attach images, PDFs, text and zip files (up to 10 MB each). Images show inline with a full-screen viewer; other files get a download card. Files go to S3 when it is configured, otherwise to local disk.
- **Infinite scroll.** Older messages load as you scroll up, and your place is kept. The view follows new messages, but if you've scrolled up to read history it stays put and shows a new-message badge.
- **Conversation search.** Press `Ctrl + F` or `Cmd + F` to find messages and attachment names, with highlighted text, match counts, and previous/next navigation using `Enter` / `Shift + Enter`.
- **AI helpers (optional).** Smart reply suggestions and a one-click summary of a long chat, using any OpenAI-compatible API (OpenAI, Groq, Gemini, a local model). Switched off when no key is set.
- **Light and dark themes** that follow your system setting, and a **responsive layout** that works on phones.
- **Accessible.** Keyboard navigation, labelled controls, focus management in dialogs, and live regions for typing and new messages.

## Screenshots

| Light theme | Group info |
|---|---|
| ![Direct chat in the light theme, showing online status and read receipts](docs/screenshots/chat-light.png) | ![Group info drawer with members, admin badge and leave option](docs/screenshots/group-info.png) |

| Sign in | Mobile |
|---|---|
| ![Sign-in page](docs/screenshots/login.png) | <img src="docs/screenshots/mobile-list.png" alt="Conversation list on a phone" width="180"> <img src="docs/screenshots/mobile-chat.png" alt="Group chat on a phone" width="180"> |

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS, TanStack Query (server state), Zustand (client state), socket.io-client, lucide-react |
| Backend | Node.js 22, Express 4, TypeScript, Socket.IO 4, Mongoose 8, zod validation, JWT in an httpOnly cookie |
| Storage | MongoDB; uploads to Amazon S3 or local disk |
| AI | LangChain (`@langchain/openai`) against any OpenAI-compatible chat API |
| Testing | Vitest, Supertest and mongodb-memory-server (backend); Vitest and Testing Library (frontend) |
| Delivery | GitHub Actions CI, multi-stage Dockerfile, Render blueprint |

## Getting started

### Prerequisites

- Node.js 22 or later
- MongoDB, either running locally on `mongodb://127.0.0.1:27017` or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster

### Run it locally

```bash
git clone https://github.com/MoovendhanR/chat-app.git
cd chat-app
npm install          # root tools (runs both servers together)
npm run install:all  # backend and frontend dependencies
cp backend/.env.example backend/.env
```

Open `backend/.env` and set at least `MONGODB_URI` and `JWT_SECRET` (any random string of 32 or more characters). Then:

```bash
npm run dev
```

This starts the API on http://localhost:5000 and the web app on **http://localhost:5173**. Vite forwards `/api`, `/uploads` and `/socket.io` to the API, so there is nothing else to configure. Create two accounts in two browser windows (one of them private) to chat with yourself.

### Environment variables

All variables live in `backend/.env`; see [`backend/.env.example`](backend/.env.example).

| Variable | Required | Notes |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | at least 32 characters |
| `PORT` | no | default `5000` |
| `CLIENT_URL` | no | allowed CORS origin in development, default `http://localhost:5173` |
| `NODE_ENV` | no | `production` makes the API serve the built frontend |
| `S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | no | set all four to store uploads on S3; otherwise `backend/uploads` is used |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | no | any OpenAI-compatible endpoint; without a key the AI buttons are hidden |

Free AI options: [Groq](https://console.groq.com) (`AI_BASE_URL=https://api.groq.com/openai/v1`) or [Google Gemini](https://aistudio.google.com) (`AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/`).

### Scripts

Run from the repository root:

| Command | What it does |
|---|---|
| `npm run dev` | API and web app with live reload |
| `npm test` | backend and frontend test suites |
| `npm run typecheck` | TypeScript checks for both packages |
| `npm run build` | builds the API and the frontend for production |
| `npm start` | runs the production build (API plus built frontend on one port) |

The backend tests start their own in-memory MongoDB, so they don't touch your data.

## Deployment

In production the API serves the built frontend, so Relay deploys as **one web service** plus a MongoDB database.

- **Render:** [`render.yaml`](render.yaml) is a ready blueprint (free plan, health check on `/api/health`, `JWT_SECRET` generated for you). Create a Blueprint from this repo and fill in `MONGODB_URI`.
- **Docker:**
  ```bash
  docker build -t relay .
  docker run -p 5000:5000 -e MONGODB_URI="<your connection string>" -e JWT_SECRET="<32+ random characters>" relay
  ```
  Then open http://localhost:5000.

Uploads on local disk are lost when a free host restarts, so set the S3 variables for a deployment you want to keep.

## How it works

```
React (Vite) ──REST /api──► Express ──► MongoDB
     ▲                        │
     └──── Socket.IO ◄────────┘  rooms: user:<id>, conv:<id>
```

- Sign-in sets a JWT in an **httpOnly cookie**. The same cookie authenticates the Socket.IO handshake, so no token is ever stored in JavaScript.
- Each socket joins a room for its user and one for each of their conversations. The server sends `message:new`, `conversation:upsert`, `message:read`, `typing` and presence events to those rooms.
- On the client, TanStack Query holds server data. Socket events update its cache directly, and messages you send appear immediately while they are being saved.
- Messages are paged with a `before` cursor, newest first, 30 at a time.

The full REST and Socket.IO contract, data model and error format are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Security

- Passwords hashed with bcrypt; JWT in an httpOnly, SameSite cookie.
- helmet headers, CORS restricted in development, and rate limits on sign-in and the API.
- Every conversation route checks that you are a member; every request body and query is validated with zod.
- Message text is never rendered as HTML.
- Uploads are checked against a file-type allowlist, capped at 10 MB and stored under random names.
- AI requests only see the last 30 messages of a conversation you belong to.

## Project structure

```
chat-app/
├── backend/            Express + Socket.IO API (TypeScript)
│   ├── src/
│   │   ├── routes/     REST endpoints
│   │   ├── controllers/
│   │   ├── services/   conversation and message logic
│   │   ├── socket/     auth, rooms, presence, event emitter
│   │   ├── models/     Mongoose schemas
│   │   ├── schemas/    zod request validation
│   │   └── lib/        storage (S3 / disk) and AI
│   └── tests/
├── frontend/           React app (TypeScript)
│   └── src/
│       ├── components/ chat, sidebar, auth and UI building blocks
│       ├── hooks/      data hooks on top of TanStack Query
│       ├── providers/  Socket.IO connection and theme
│       └── lib/        API client, cache updates, formatting
├── docs/               architecture contract and screenshots
├── Dockerfile
└── render.yaml
```

## History

Relay started in March 2024 as a MERN chat app I built by following a tutorial to learn Socket.IO. In 2026 I rebuilt it from the ground up in TypeScript, adding group chats, read receipts, file sharing, AI helpers, tests, CI and a new design. The original commits are kept at the start of the history.

## Author

**Moovendhan R**, Full Stack Developer · [GitHub](https://github.com/MoovendhanR) · [Portfolio](https://moovendhanr.github.io)
