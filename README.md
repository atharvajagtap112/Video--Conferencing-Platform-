<div align="center">

# 🎥 MeetSpace — Video Conferencing Platform

**A Google Meet / Zoom alternative with AI meeting summaries and a chatbot that answers questions about past meetings, with citations**

Spring Boot · Spring AI · React · LiveKit · WebRTC · PostgreSQL + pgvector · WebSockets · Whisper · Ollama

[![Java](https://img.shields.io/badge/Java-17-orange?style=for-the-badge&logo=openjdk)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?style=for-the-badge&logo=springboot)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Spring AI](https://img.shields.io/badge/Spring_AI-2.1-6DB33F?style=for-the-badge&logo=spring)](https://spring.io/projects/spring-ai)
[![LiveKit](https://img.shields.io/badge/LiveKit-SFU-FF6B6B?style=for-the-badge)](https://livekit.io/)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python)](https://www.python.org/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=for-the-badge&logo=tailwindcss)](https://tailwindcss.com/)

</div>

---

## 📖 Table of Contents

- [Overview](#-overview)
- [System Design Diagram](#-system-design-diagram)
- [Why SFU? Architecture Deep Dive](#-why-sfu-architecture-deep-dive)
- [System Architecture](#-system-architecture)
- [AI Meeting Summaries Pipeline](#-ai-meeting-summaries-pipeline)
- [Ask Your Meetings (RAG Chatbot)](#-ask-your-meetings-rag-chatbot)
- [Data Flow — Step by Step](#-data-flow--step-by-step)
- [Dual Token Authentication](#-dual-token-authentication)
- [Dual WebSocket Connections](#-dual-websocket-connections)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Backend API Reference](#-backend-api-reference)
- [Frontend Component Architecture](#-frontend-component-architecture)
- [Database Schema](#-database-schema)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Features](#-features)

---

## 🌟 Overview

MeetSpace is a **full-stack video conferencing platform** that replicates the core functionality of Google Meet and Zoom — and goes further with **automatic AI meeting summaries** and an **"Ask your meetings" chatbot** that answers questions about past meetings with numbered citations. It supports real-time video/audio streaming, screen sharing, in-call chat, hand raising, participant management, role-based controls, and post-meeting transcription + summarization — all built with a clear separation between business logic and media routing.

The project is composed of **four cooperating services**:

| Service | Role | Stack |
|---------|------|-------|
| **Frontend** | UI, in-call experience, records meeting audio | React 19 + Vite + TypeScript |
| **Backend** | Auth, rooms, signaling, AI pipeline, RAG chatbot | Spring Boot 4.2 + Spring AI 2.1 + Supabase Postgres (pgvector) |
| **LiveKit** | SFU media routing (self-hosted via Docker, or LiveKit Cloud) | LiveKit Server (Go) |
| **AI** | Speech-to-text (local) + LLM | Python + faster-whisper; Ollama (`qwen3:4b-instruct`, `nomic-embed-text`) with Groq as fallback |

The key architectural decision is the use of a **Selective Forwarding Unit (SFU)** via LiveKit, which means the Spring Boot server **never touches video/audio data** in real time. It only handles authentication, room management, signaling, and — after a meeting ends — running the transcription + summarization pipeline on the uploaded recording.

---

## 🗺 System Design Diagram

<div align="center">

![MeetSpace System Design](docs/system-design.png)

*High-level system design — Frontend, Spring Boot backend, LiveKit SFU, and the AI transcription/summary pipeline.*

</div>

---

## 🧠 Why SFU? Architecture Deep Dive

### The Problem with Peer-to-Peer (P2P)

In a naive WebRTC implementation, every participant sends their video to every other participant directly:

```
                    P2P Mesh (4 participants)
           ┌──────────────────────────────────┐
           │                                  │
      User A ◄──────► User B                  │
        ▲ ▲            ▲ ▲                    │
        │ │            │ │                    │
        │ └────────────┘ │                    │
        │                │                    │
        ▼                ▼                    │
      User C ◄──────► User D                  │
           │                                  │
           └──────────────────────────────────┘

     Connections per user: N-1 = 3
     Total connections: N(N-1)/2 = 6
     Upload bandwidth per user: 3x (sends to everyone)
```

**Problems:**
- With 10 users → 45 connections, each user uploads 9 streams
- CPU melts. Bandwidth explodes. Mobile devices catch fire 🔥
- No server-side recording possible

### The SFU Solution

A **Selective Forwarding Unit** sits in the middle. Each user sends **one** upload stream to the SFU, and the SFU **selectively forwards** it to everyone else:

```
                        SFU Architecture
                    ┌─────────────────────┐
                    │                     │
     User A ──────►│                     │──────► User B
     (1 upload)    │    LiveKit SFU      │  (receives A,C,D)
                    │                     │
     User B ──────►│  • Receives 1 stream│──────► User A
     (1 upload)    │    from each user   │  (receives B,C,D)
                    │                     │
     User C ──────►│  • Forwards to all  │──────► User D
     (1 upload)    │    other users      │  (receives A,B,C)
                    │                     │
     User D ──────►│  • No transcoding   │──────► User C
     (1 upload)    │  • No mixing        │  (receives A,B,D)
                    │                     │
                    └─────────────────────┘

     Connections per user: 1 (to SFU)
     Upload bandwidth per user: 1x (always)
     SFU handles: routing, bandwidth estimation, simulcast
```

### Why LiveKit specifically?

| Feature | LiveKit | Jitsi | Mediasoup |
|---------|---------|-------|-----------|
| Language | Go | Java | C++/Node |
| Simulcast | ✅ Built-in | ✅ | ✅ |
| Scalability | Horizontal | Vertical | Single node |
| Cloud offering | ✅ LiveKit Cloud | ❌ Self-host | ❌ Self-host |
| JWT Auth | ✅ Native | Custom | Custom |
| Server SDK (Java) | ✅ Official | ❌ | ❌ |
| Adaptive streaming | ✅ Dynacast | ❌ | Manual |

LiveKit gives us **simulcast** (each client sends multiple quality layers — the SFU picks the right one per viewer based on their bandwidth) and **dynacast** (stops sending video layers nobody is watching).

### SFU vs MCU vs Mesh

```
┌─────────────┬────────────────┬──────────────────┬─────────────────────┐
│             │ Mesh (P2P)     │ SFU              │ MCU                 │
├─────────────┼────────────────┼──────────────────┼─────────────────────┤
│ Upload      │ N-1 streams    │ 1 stream         │ 1 stream            │
│ Download    │ N-1 streams    │ N-1 streams      │ 1 mixed stream      │
│ Server CPU  │ None           │ Low (forwarding) │ Very High (mixing)  │
│ Latency     │ Lowest         │ Low              │ Higher              │
│ Scale       │ ~4 users       │ ~500 users       │ ~50 users           │
│ Complexity  │ Low            │ Medium           │ High                │
│ Cost        │ Free           │ Medium           │ Expensive           │
│ Used by     │ 1:1 calls      │ Google Meet,Zoom │ Legacy systems      │
└─────────────┴────────────────┴──────────────────┴─────────────────────┘

This project uses SFU → Best balance of quality, scale, and cost.
```

---

## 🏗 System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT (Browser)                               │
│                                                                             │
│  ┌──────────────┐  ┌──────────────────┐  ┌────────────────────────────┐    │
│  │  React 19    │  │  Redux Toolkit   │  │  LiveKit Client SDK        │    │
│  │  + Router    │  │  (Auth + Meeting │  │  (@livekit/components-react)│    │
│  │  + Shadcn/ui │  │   state)         │  │                            │    │
│  └──────┬───────┘  └────────┬─────────┘  └────────────┬───────────────┘    │
│         │                   │                          │                    │
│         │    Axios (REST)   │    STOMP/SockJS          │  WebRTC            │
│         ▼                   ▼                          ▼                    │
└─────────┼───────────────────┼──────────────────────────┼────────────────────┘
          │                   │                          │
          │ HTTP :8080        │ WS :8080/ws              │ WSS (LiveKit Cloud)
          ▼                   ▼                          ▼
┌─────────────────────────────────────────┐  ┌────────────────────────────────┐
│         SPRING BOOT BACKEND             │  │       LIVEKIT SFU SERVER       │
│                                         │  │                                │
│  ┌─────────────┐  ┌──────────────────┐  │  │  ┌────────────────────────┐   │
│  │ Auth        │  │ Room             │  │  │  │  Media Router          │   │
│  │ Controller  │  │ Controller       │  │  │  │  ┌──────────────────┐  │   │
│  │             │  │                  │  │  │  │  │ Video: VP8/VP9   │  │   │
│  │ POST /login │  │ POST /create     │  │  │  │  │ Audio: Opus      │  │   │
│  │ POST /signup│  │ POST /{id}/join  │  │  │  │  │ Simulcast layers │  │   │
│  │             │  │ POST /{id}/leave │  │  │  │  └──────────────────┘  │   │
│  └──────┬──────┘  │ POST /{id}/close │  │  │  │                        │   │
│         │         └────────┬─────────┘  │  │  │  Bandwidth Estimation  │   │
│         │                  │            │  │  │  Adaptive Streaming     │   │
│  ┌──────▼──────────────────▼─────────┐  │  │  │  Dynacast              │   │
│  │         Service Layer             │  │  │  └────────────────────────┘   │
│  │                                   │  │  │                                │
│  │  AuthService     RoomService      │  │  │  Validates LiveKit JWT tokens  │
│  │  JwtService      LiveKitService   │  │  │  Routes video/audio packets    │
│  │                                   │  │  │  Never sees business logic     │
│  └──────────────┬────────────────────┘  │  │                                │
│                 │                        │  └────────────────────────────────┘
│  ┌──────────────▼────────────────────┐  │
│  │         Data Layer                │  │
│  │                                   │  │
│  │  UserRepository                   │  │
│  │  MeetingRoomRepository            │  │
│  │  ParticipantRepository            │  │
│  └──────────────┬────────────────────┘  │
│                 │                        │
│  ┌──────────────▼────────────────────┐  │
│  │   Signaling (WebSocket/STOMP)     │  │
│  │                                   │  │
│  │  SignalingController              │  │
│  │  WebSocketEventListener           │  │
│  │  /topic/room-{meetingId}          │  │
│  │  /app/signal                      │  │
│  └───────────────────────────────────┘  │
└─────────────────┬───────────────────────┘
                  │
                  ▼
       ┌─────────────────────┐
       │ Supabase Postgres   │
       │                     │
       │  users              │
       │  meeting_rooms      │
       │  participants       │
       │  meeting_recordings │
       │  meeting_transcripts│
       │  meeting_summaries  │
       │  rag.meeting_chunks │
       └─────────────────────┘
```

---

## 🤖 AI Meeting Summaries Pipeline

When a meeting ends, MeetSpace turns the conversation into a structured summary — **executive summary, key points, decisions, action items (with owners), risks, open questions, and follow-ups** — and indexes it so the chatbot can answer questions about it.

```
 ┌──────────────┐  own mic only  ┌──────────────────────┐   audio    ┌──────────────────┐
 │ Each browser │───────────────►│ RecordingUpload      │──────────►│ Python +         │
 │ records its  │ POST /api/     │ Controller           │ Process-  │ faster-whisper   │
 │ own mic      │ recordings/    │                      │ Builder   │ (local STT)      │
 └──────────────┘ upload         │ MeetingAiPipeline    │◄──────────│ timed segments   │
   + startedMsAgo                │ Service (@Async)     │           └──────────────────┘
                                 │  1. merge all tracks │
                                 │     by time into     │  chunks    ┌──────────────────┐
                                 │     "Name: text"     │──────────►│ pgvector         │
                                 │  2. index for RAG    │ embeddings│ (rag schema)     │
                                 │  3. summarize        │           └──────────────────┘
                                 │                      │  prompt    ┌──────────────────┐
                                 │                      │──────────►│ Ollama (local)   │
                                 │                      │◄──────────│ → Groq fallback  │
                                 └─────────┬────────────┘  JSON      └──────────────────┘
                                           │  GET /api/meetings/{id}/summary
                                           ▼
                                 Frontend polls /summary/status, then renders the summary
```

### How it works

1. **Capture per speaker** — Every participant's browser records **only its own microphone**. When they leave, it uploads the audio to `POST /api/recordings/upload` with `startedMsAgo` (how long ago recording started — a duration, so it is immune to clock differences between machines). Uploads retry 3 times with backoff.
2. **Transcribe** — `LocalWhisperService` runs `transcribe.py` (**faster-whisper**, local) and reads back timed segments.
3. **Merge speakers** — `MeetingAiPipelineService.buildTranscript` places every segment from every participant on one timeline and writes lines like `Rohit: we need the Okta tenant by Friday`. Whisper can't tell voices apart, but one track per person can — so the AI knows **who said what**.
4. **Index** — `MeetingRagService.index` splits the transcript into 120-token chunks, embeds them with `nomic-embed-text`, and stores them in **pgvector** (old chunks for that meeting are replaced).
5. **Summarize** — `MeetingSummarizer` sends short transcripts in one pass; long ones are first condensed section by section (1,500-token sections → notes) so everything fits the local model's 4k context. Invalid JSON is retried once.
6. **Fallback** — `LlmClient` calls local **Ollama** first; if it is down or too slow (120 s timeout) it falls back to **Groq** (`openai/gpt-oss-120b`). The summary records which provider produced it.
7. **Retrieve** — The frontend polls `GET /api/meetings/{meetingId}/summary/status` (`PENDING → PROCESSING → COMPLETED / FAILED`) and fetches the JSON. Only participants of that meeting can read it.

Each new upload rebuilds the transcript and summary from **all** tracks of the meeting, so late uploads are never lost. A silent meeting completes with a valid empty summary.

---

## 💬 Ask Your Meetings (RAG Chatbot)

`POST /api/ai/ask` answers natural-language questions about your past meetings — e.g. *"Which risk did Leela raise on the Acme call?"* — and every claim comes with a **numbered citation** like `[1]` that links to the exact transcript excerpt it came from.

**How a question is answered (RAG = Retrieval-Augmented Generation):**

1. **Scope** — Only meetings the user took part in are searchable (`meetingId IN (...)` filter on the vector search — this is the access boundary). Optionally one meeting.
2. **Retrieve** — The question is embedded and the top 6 most similar chunks are fetched from pgvector (cosine, HNSW index). Chunks below a measured similarity of 0.56 are dropped when searching across meetings.
3. **Names** — `NameMatcher` (Soundex + edit distance) maps misspelled names in the question to the names in the transcript (e.g. *Lila → Leela*).
4. **Generate** — The LLM gets only the numbered excerpts and must cite them. If nothing relevant is found it replies with a fixed "not found" phrase instead of guessing. Any `[n]` the model invents that doesn't match a real source is removed by a regex.
5. **Respond** — `{answer, provider, sources[]}` where each source has its number, meeting title, date and snippet; the frontend renders the `[n]` markers as clickable chips.

Tested with a battery of questions over several long meetings, including a 3-speaker call where every "who said what" question was answered correctly.

---

## 🔄 Data Flow — Step by Step

### Complete User Journey

```
 ┌─────────┐       ┌──────────────┐       ┌──────────────┐       ┌─────────────┐
 │  SIGNUP  │──────►│   CREATE     │──────►│    JOIN      │──────►│  IN-MEETING  │
 │  /LOGIN  │       │   ROOM       │       │    ROOM      │       │  EXPERIENCE  │
 └─────────┘       └──────────────┘       └──────────────┘       └─────────────┘
      │                   │                      │                      │
      ▼                   ▼                      ▼                      ▼

   Step 1              Step 2                 Step 3               Steps 4-6
   Get App JWT         Get meeting_id         Get SFU token        Media + Signaling
```

### Step 1: Authentication

```
  React                          Spring Boot                    Postgres
    │                                │                            │
    │  POST /api/auth/signup         │                            │
    │  {username, email,             │                            │
    │   password, displayName}       │                            │
    │───────────────────────────────►│                            │
    │                                │  INSERT INTO users         │
    │                                │───────────────────────────►│
    │                                │                            │
    │                                │  Generate APP JWT          │
    │                                │  (userId + username)       │
    │                                │                            │
    │  {token, username,             │                            │
    │   displayName}                 │                            │
    │◄───────────────────────────────│                            │
    │                                │                            │
    │  localStorage.setItem(         │                            │
    │    "token", jwt)               │                            ��
    │  Axios interceptor auto-       │                            │
    │  attaches to all requests      │                            │
```

### Step 2: Create Room

```
  React                          Spring Boot                    Postgres
    │                                │                            │
    │  POST /api/rooms/create        │                            │
    │  Header: Bearer <APP_JWT>      │                            │
    │  {title, maxParticipants}      │                            │
    │───────────────────────────────►│                            │
    │                                │  JwtFilter validates token │
    │                                │  Generate meeting_id       │
    │                                │  "abc-defg-hij" format     │
    │                                │                            │
    │                                │  INSERT INTO meeting_rooms │
    │                                │───────────────────────────►│
    │                                │                            │
    │  {meetingId: "abc-defg-hij",   │                            │
    │   title, status: "ACTIVE",     │                            │
    │   maxParticipants, expiresAt}  │                            │
    │◄─────────���─────────────────────│                            │
```

### Step 3: Join Room (The Critical Step)

```
  React                     Spring Boot                LiveKit            Postgres
    │                           │                         │                 │
    │  POST /rooms/{id}/join    │                         │                 │
    │  Bearer <APP_JWT>         │                         │                 │
    │──────────────────────────►│                         │                 │
    │                           │                         │                 │
    │                           │  Validate: room ACTIVE? │                 │
    │                           │  Not expired? Not full?  │                 │
    │                           │─────────────────────────────────────────►│
    │                           │                         │                 │
    │                           │  INSERT participant     │                 │
    │                           │─────────────────────────────────────────►│
    │                           │                         │                 │
    │                           │  LiveKitService         │                 │
    │                           │  .generateToken()       │                 │
    │                           │                         │                 │
    │                           │  Mint LIVEKIT JWT ──────┤                 │
    │                           │  grants: {              │                 │
    │                           │    room: "abc-defg-hij" │                 │
    │                           │    canPublish: true     │                 │
    │                           │    canSubscribe: true   │                 │
    │                           │    roomAdmin: true/false│                 │
    │                           │  }                      │                 │
    │                           │                         │                 │
    │  {sfuToken, sfuUrl,       │                         │                 │
    │   role, participantCount} │                         │                 │
    │◄──────────────────────────│                         │                 │
    │                           │                         │                 │
    │  Redux: dispatch(         │                         │                 │
    │    setMeetingInfo(...))   │                         │                 │
    │  Navigate to /room/{id}  │                         │                 │
```

### Step 4: Connect to SFU (Media)

```
  React (LiveKit SDK)                              LiveKit SFU
    │                                                  │
    │  <LiveKitRoom                                    │
    │    token={sfuToken}                              │
    │    serverUrl="wss://..."                         │
    │    connect={true} />                             │
    │                                                  │
    │  WSS Connect ───────────────────────────────────►│
    │                                                  │  Validate LiveKit JWT
    │                                                  │  Check room grants
    │  Connection Established ◄────────────────────────│
    │                                                  │
    │  Publish Camera Track ──────────────────────────►│
    │  (VP8, 3 simulcast layers:                       │  Forward to
    │   high=720p, med=360p, low=180p)                 │  all subscribers
    │                                                  │
    │  Publish Mic Track ─────────────────────────────►│
    │  (Opus, 48kHz)                                   │  Forward to
    │                                                  │  all subscribers
    │                                                  │
    │  Receive Remote Tracks ◄─────────────────────────│
    │  (SFU selects quality layer                      │
    │   based on viewer's bandwidth)                   │
```

### Step 5: Signaling (Non-Media Events)

```
  React (STOMP Client)                    Spring Boot                Other Clients
    │                                        │                          │
    │  SockJS Connect to /ws                 │                          │
    │  Headers: {username, meetingId}         │                          │
    │───────────────────────────────────────►│                          │
    │                                        │  WebSocketEventListener  │
    │                                        │  stores session info     │
    │                                        │                          │
    │                                        │  Broadcast USER_JOINED   │
    │                                        │  to /topic/room-{id}     │
    │                                        │─────────────────────────►│
    │                                        │                          │
    │  Send: /app/signal                     │                          │
    │  {type: "CHAT_MESSAGE",                │                          │
    │   payload: "Hello!"}                   │                          │
    │───────────────────────────────────────►│                          │
    │                                        │  Broadcast to            │
    │                                        │  /topic/room-{id}        │
    │                                        │─────────────────────────►│
    │                                        │                          │
    │  Send: /app/signal                     │                          │
    │  {type: "HAND_RAISED"}                 │                          │
    │───────────────────────────────────────►│                          │
    │                                        │  Broadcast               │
    │                                        │─────────────────────────►│
```

### Step 6: Disconnect

```
  React                          Spring Boot                    Postgres
    │                                │                            │
    │  Close WebSocket               │                            │
    │──────────────────────────────►│                            │
    │                                │  SessionDisconnectEvent    │
    │                                │                            │
    │                                │  Broadcast USER_LEFT       │
    │                                │  to /topic/room-{id}       │
    │                                │                            │
    │                                │  UPDATE participant        │
    │                                │  SET left_at = NOW()       │
    │                                │───────────────────────────►│
    │                                │                            │
    │                                │  Decrement room            │
    │                                │  currentParticipantCount   │
    │                                │───────────────────────────►│
    │                                │                            │
    │  POST /rooms/{id}/leave        │                            │
    │  (best-effort cleanup)         │                            │
    │───────────────────────────────►│                            │
```

---

## 🔐 Dual Token Authentication

This system uses **two completely separate JWT tokens** for different purposes:

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                          │
│   APP JWT (from JwtService)              SFU JWT (from LiveKitService)   │
│   ─────────────────────────              ────────────────────────────    │
│                                                                          │
│   Issuer: Your Spring Boot app           Issuer: LiveKit API Key         │
│   Secret: app.jwt.secret                 Secret: livekit.api.secret      │
│   Purpose: Authenticate user             Purpose: Authorize media access │
│            against YOUR API                       on LiveKit server       │
│                                                                          │
│   Contains:                              Contains:                       │
│   • userId (subject)                     • identity (username)           │
│   • username (claim)                     • room grants:                  │
│   • expiration                           │  - roomJoin: true             │
│                                          │  - room: "abc-defg-hij"       │
│   Used in:                               │  - canPublish: true           │
│   • Authorization: Bearer <token>        │  - canSubscribe: true         │
│   • Every REST API call                  │  - roomAdmin: true/false      │
│   • Axios interceptor auto-attaches      │                               │
│                                          │ Used in:                       │
│   Validated by:                          │ • LiveKitRoom component        │
│   • JwtAuthenticationFilter              │ • WSS connection to SFU        │
│   • On every request to /api/**          │                               │
│                                          │ Validated by:                  │
│   Lifetime: 1 hour                       │ • LiveKit server itself        │
│   (app.jwt.expiration-ms)                │                               │
│                                          │ Lifetime: 6 hours              │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 🔌 Dual WebSocket Connections

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BROWSER (2 WebSocket connections)               │
│                                                                         │
│  ┌─────────────────────────────┐  ┌──────────────────────────────────┐ │
│  │  STOMP WebSocket            │  │  LiveKit WebSocket               │ │
│  │  ─────────────────          │  │  ──────────────────              │ │
│  │                             │  │                                  │ │
│  │  URL: ws://localhost:8080/ws│  │  URL: wss://livekit-cloud/...   │ │
│  │  Protocol: STOMP over SockJS│  │  Protocol: LiveKit (WebRTC)     │ │
│  │                             │  │                                  │ │
│  │  Carries:                   │  │  Carries:                        │ │
│  │  • Chat messages            │  │  • Video streams (VP8)           │ │
│  │  • Hand raise/lower         │  │  • Audio streams (Opus)          │ │
│  │  • User joined/left events  │  │  • Screen share streams          │ │
│  │  • Screen share signals     │  │  • ICE candidates                │ │
│  │  • Mute requests            │  │  • SDP negotiation               │ │
│  │  • Room closed broadcast    │  │  • Bandwidth estimation          │ │
│  │                             │  │  • Simulcast layer switching     │ │
│  │  Connects to:               │  │                                  │ │
│  │  YOUR Spring Boot server    │  │  Connects to:                    │ │
│  │                             │  │  LiveKit's media server          │ │
│  │  ~1 KB/s traffic            │  │                                  │ │
│  │                             │  │  ~500 KB/s - 5 MB/s traffic     │ │
│  └─────────────────────────────┘  └──────────────────────────────────┘ │
│                                                                         │
│  WHY SEPARATE?                                                          │
│  • Spring Boot never handles video → no CPU/bandwidth bottleneck       │
│  • LiveKit never sees business logic → clean separation of concerns    │
│  • Each can scale independently                                         │
│  • Spring Boot: horizontal scale with Redis pub/sub                    │
│  • LiveKit: horizontal scale with their routing infrastructure         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 🔒 WebSocket security

The STOMP connection is locked down in `WebSocketConfig` (an inbound channel interceptor) and `SignalingController`:

| Rule | Why |
|------|-----|
| `CONNECT` (and its alias `STOMP`) must carry a valid JWT; the user comes from the token | No one can claim another username |
| `SUBSCRIBE` allowed only to `/user/queue/signal` and `/topic/room-{id}` for meetings you are in | The broker matches subscriptions as patterns, so `/topic/**` would otherwise receive every room |
| `SEND` allowed only to `/app/**` | A direct send to `/topic/...` would skip the membership check and sender stamping |
| Any other client frame (e.g. `MESSAGE`) is refused | Clients can't inject server-to-client frames |
| The server overwrites `senderUsername`; private signals go only to members of the same meeting | Messages can't be faked or sent to outsiders |

---

## 🛠 Tech Stack

### Backend

| Technology | Purpose |
|------------|---------|
| **Java 17** | Language runtime |
| **Spring Boot 4.2** | Application framework |
| **Spring AI 2.1** | Chat models (Ollama + OpenAI-compatible Groq), embeddings, PgVectorStore, text splitting |
| **Spring Security** | JWT authentication, filter chain |
| **Spring Data JPA** | ORM, repository pattern |
| **Spring WebSocket** | STOMP messaging for signaling |
| **Hibernate 6** | JPA implementation |
| **Supabase Postgres** | Persistent storage (schema `meetspace`) |
| **pgvector** | Vector search for RAG (schema `rag`, HNSW, cosine) |
| **Flyway** | Schema migrations |
| **LiveKit Java SDK** | SFU token generation |
| **jjwt 0.12** | JWT creation and validation |
| **Lombok** | Boilerplate reduction |
| **Spring `@Retryable`** (Framework 7 resilience) | Deadlock handling with exponential backoff |

### Frontend

| Technology | Purpose |
|------------|---------|
| **React 19** | UI framework |
| **TypeScript 5.7** | Type safety |
| **Vite 6** | Build tool, dev server with HMR |
| **Redux Toolkit** | Global state (auth + meeting) |
| **React Router 7** | Client-side routing |
| **@livekit/components-react** | Video grid, participant tiles |
| **livekit-client** | LiveKit WebRTC SDK |
| **@stomp/stompjs** | STOMP WebSocket client |
| **sockjs-client** | WebSocket fallback |
| **Axios** | HTTP client with JWT interceptor |
| **Tailwind CSS 3.4** | Utility-first styling |
| **Shadcn/ui** | Radix-based component library |
| **Framer Motion** | Animations and page transitions |
| **Lucide React** | Icon library |
| **React Hot Toast** | Notification system |

### AI Pipeline

| Technology | Purpose |
|------------|---------|
| **Python 3.12** | Transcription runtime |
| **faster-whisper 1.2** | Local speech-to-text (CTranslate2 Whisper) |
| **Ollama** (`qwen3:4b-instruct`) | Local LLM for summaries and answers |
| **Ollama** (`nomic-embed-text`) | Local embeddings (768 dims) |
| **Groq** (`openai/gpt-oss-120b`) | Cloud fallback when the local model is down or slow |
| **Spring `@Async`** | Non-blocking pipeline orchestration |
| **ProcessBuilder** | Bridges Java backend → Python script |

### Media & Infrastructure

| Technology | Purpose |
|------------|---------|
| **LiveKit Server** | Self-hostable SFU (Docker) or LiveKit Cloud |
| **Redis** | LiveKit room/state coordination |
| **Docker Compose** | One command runs everything: LiveKit, Redis, backend (with Whisper) and frontend (nginx) |

---

## 📁 Project Structure

```
video conferencing/
│
├── Backend/                          # Spring Boot application
│   └── src/main/java/com/atharva/backend/
│       ├── auth/
│       │   ├── AuthController.java        # POST /signup, /login
│       │   ├── AuthService.java           # User registration, login logic
│       │   ├── JwtService.java            # APP JWT generation & validation
│       │   ├── JwtAuthenticationFilter.java # OncePerRequestFilter
│       │   ├── dto/
│       │   │   ├── SignupRequest.java
│       │   │   ├── LoginRequest.java
│       │   │   └── AuthResponse.java
│       │   └── entity/
│       │       └── User.java              # JPA entity
│       ├── room/
│       │   ├── RoomController.java        # /create, /join, /leave, /close
│       │   ├── RoomService.java           # Business logic + LiveKit integration
│       │   ├── dto/
│       │   │   ├── CreateRoomRequest.java
│       │   │   ├── JoinRoomResponse.java  # Contains sfuToken + sfuUrl
│       │   │   └── RoomResponse.java
│       │   └── entity/
│       │       ├── MeetingRoom.java       # rooms table
│       │       ├── Participant.java       # participants table
│       │       ├── ParticipantRole.java   # HOST, CO_HOST, GUEST
│       │       └── RoomStatus.java        # ACTIVE, EXPIRED, CLOSED
│       ├── sfu/
│       │   ├── LiveKitService.java        # SFU JWT token minting
│       │   └── dto/
│       │       └── SfuTokenResponse.java
│       ├── ai/                              # AI summary pipeline
│       │   ├── controller/
│       │   │   ├── MeetingSummaryController.java  # GET /summary, /summary/status (participants only)
│       │   │   └── AskMeetingsController.java     # POST /api/ai/ask (RAG chatbot)
│       │   ├── service/
│       │   │   ├── MeetingAiPipelineService.java  # @Async transcribe → merge speakers → index → summarize
│       │   │   ├── LocalWhisperService(Impl).java # runs Python transcribe.py, returns timed segments
│       │   │   ├── LlmClient.java                 # Ollama first, Groq fallback
│       │   │   ├── MeetingSummarizer.java         # one-pass or section-by-section JSON summary
│       │   │   ├── MeetingRagService.java         # chunk + embed + pgvector search + cited answers
│       │   │   ├── NameMatcher.java               # fuzzy name matching (Soundex + edit distance)
│       │   │   └── RecordingCleanupService.java   # disk cleanup
│       │   ├── model/                       # MeetingRecording, Transcript, Summary, JobStatus
│       │   └── repository/
│       ├── recording/
│       │   └── RecordingUploadController.java # POST /api/recordings/upload → triggers pipeline
│       ├── signaling/
│       │   ├── SignalingController.java    # STOMP message routing
│       │   ├── WebSocketEventListener.java # Connect/disconnect handling
│       │   └── dto/
│       │       ├── SignalMessage.java
│       │       └── SignalType.java        # 11 event types
│       ├── config/
│       │   ├── SecurityConfig.java        # Filter chain, CORS, stateless
│       │   └── WebSocketConfig.java       # STOMP broker config
│       └── repository/
│           ├── UserRepository.java
│           ├── MeetingRoomRepository.java  # Includes pessimistic locking
│           └── ParticipantRepository.java
│
├── Frontend/                          # React + Vite
│   ├── src/
│   │   ├── main.tsx                       # App entry: Redux + Router + Toaster
│   │   ├── App.tsx                        # Route definitions + AnimatePresence
│   │   ├── index.css                      # Tailwind + CSS variables + LiveKit overrides
│   │   │
│   │   ├── api/                           # API Layer
│   │   │   ├── axios.ts                   # Axios instance + JWT interceptor
│   │   │   ├── auth.api.ts               # signup(), login()
│   │   │   └── room.api.ts               # create(), join(), leave(), close()
│   │   │
│   │   ├── types/                         # TypeScript types (mirror Spring DTOs)
│   │   │   ├── auth.types.ts
│   │   │   ├── room.types.ts
│   │   │   └── signal.types.ts
│   │   │
│   │   ├── store/                         # Redux Toolkit
│   │   │   ├── index.ts                   # Store config + typed hooks
│   │   │   ├── auth.store.ts             # User + token + localStorage hydration
│   │   │   └── meeting.store.ts          # SFU token, chat, hand raise, status
│   │   │
│   │   ├── hooks/                         # Custom React Hooks
│   │   │   ├── useAuth.ts                # login/signup/logout actions
│   │   │   ├── useLiveKit.ts             # joinRoom/leaveRoom + SFU callbacks
│   │   │   └── useSignaling.ts           # STOMP WebSocket + chat/hand raise
│   │   │
│   │   ├── components/
│   │   │   ├── ui/                        # Shadcn/ui primitives
│   │   │   │   ├── button.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── dialog.tsx
│   │   │   │   ├── avatar.tsx
│   │   │   │   ├── label.tsx
│   │   │   │   ├── separator.tsx
│   │   │   │   └── tooltip.tsx
│   │   │   │
│   │   │   ├── layout/
│   │   │   │   ├── Navbar.tsx             # Top nav with auth state
│   │   │   │   └── PageTransition.tsx     # Framer Motion wrapper
│   │   │   │
│   │   │   ├── auth/
│   │   │   │   ├── AuthGuard.tsx          # Protected route wrapper
│   │   │   │   ├── AuthShell.tsx          # Shared split-screen auth layout
│   │   │   │   ├── LoginForm.tsx          # Username + password
│   │   │   │   └── SignupForm.tsx         # Full registration form
│   │   │   │
│   │   │   ├── landing/
│   │   │   │   └── HeroConstellation.tsx  # Animated hero background
│   │   │   │
│   │   │   ├── dashboard/
│   │   │   │   ├── CreateRoomDialog.tsx   # Create + auto-join flow
│   │   │   │   └── RoomCard.tsx           # Room display card
│   │   │   │
│   │   │   └── meeting/
│   │   │       ├── VideoStage.tsx         # LiveKitRoom provider wrapper
│   │   │       ├── ParticipantGrid.tsx    # Dynamic NxN video grid
│   │   │       ├── ControlBar.tsx         # Mic/Cam/Screen/Hand/Leave
│   │   │       ├── ChatPanel.tsx          # Slide-out right drawer
│   │   │       ├── ParticipantList.tsx    # People panel
│   │   │       └── ActiveSpeakerOverlay.tsx # Glow border on speaker
│   │   │
│   │   └── pages/
│   │       ├── Landing.tsx                # Hero + features + CTA
│   │       ├── Login.tsx
│   │       ├── Signup.tsx
│   │       ├── Dashboard.tsx              # Create/Join/Quick-join
│   │       └── Room.tsx                   # Meeting page orchestrator
│   │
│   ├── tailwind.config.ts
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── package.json
│
├── AI/                                  # Python transcription service
│   ├── transcribe.py                    # faster-whisper CLI → transcript JSON/text
│   ├── convert_audio.py                 # webm → wav helper
│   ├── requirements.txt                 # faster-whisper, requests
│   └── .venv/                           # local virtualenv (gitignored)
│
├── LiveKit/                             # Self-hosted SFU (optional)
│   ├── docker-compose.yml               # older LiveKit-only stack (root compose replaces it)
│   ├── livekit.yaml                     # SFU config (ports, keys, redis)
│   ├── egress-config/                   # unused (server-side recording was removed)
│   └── README-RECORDING.md              # old recording notes
│
├── docker-compose.yml                   # one command: livekit + redis + backend + frontend
├── Backend/Dockerfile                   # Maven build → JRE + Python/faster-whisper image
├── Frontend/Dockerfile                  # Vite build → nginx
└── README.md
```

---

## 📡 Backend API Reference

### Authentication (Public)

| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| `POST` | `/api/auth/signup` | `{username, email, password, displayName}` | `{token, username, displayName}` |
| `POST` | `/api/auth/login` | `{username, password}` | `{token, username, displayName}` |

### Room Management (Requires `Bearer <APP_JWT>`)

| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| `POST` | `/api/rooms/create` | `{title, maxParticipants}` | `{meetingId, title, status, maxParticipants, expiresAt}` |
| `POST` | `/api/rooms/{meetingId}/join` | — | `{meetingId, sfuToken, sfuUrl, role, participantCount}` |
| `POST` | `/api/rooms/{meetingId}/leave` | — | `200 OK` |
| `POST` | `/api/rooms/{meetingId}/close` | — | `200 OK` (host only) |

### AI Summaries & Recordings

| Method | Endpoint | Body | Response |
|--------|----------|------|----------|
| `POST` | `/api/recordings/upload` | `multipart: audio (file), meetingId, startedMsAgo` | Triggers async AI pipeline for this speaker's track |
| `GET` | `/api/meetings/{meetingId}/summary/status` | — | `{status, message}` — `PENDING / PROCESSING / COMPLETED / FAILED` |
| `GET` | `/api/meetings/{meetingId}/summary` | — | Structured summary JSON (when `COMPLETED`) |
| `POST` | `/api/ai/ask` | `{question, meetingId?, history?}` | `{answer, provider, sources: [{n, meetingId, title, date, snippet, score}]}` |

The summary JSON has the shape:

```json
{
  "executiveSummary": "…",
  "keyPoints": ["…"],
  "decisions": ["…"],
  "actionItems": [{"owner": "…", "task": "…", "deadline": "…"}],
  "risks": ["…"],
  "openQuestions": ["…"],
  "followUps": ["…"]
}
```

### WebSocket Signaling

| Direction | Destination | Payload |
|-----------|-------------|---------|
| Client → Server | `/app/signal` | `SignalMessage` |
| Server → Client | `/topic/room-{meetingId}` | `SignalMessage` (broadcast) |
| Server → Client | `/user/queue/signal` | `SignalMessage` (private) |

### Signal Types

```
USER_JOINED          — Broadcast when user connects via WebSocket
USER_LEFT            — Broadcast on WebSocket disconnect
CHAT_MESSAGE         — In-call text message (payload = string)
HAND_RAISED          — User raised their hand
HAND_LOWERED         — User lowered their hand
SCREEN_SHARE_STARTED — Screen sharing began
SCREEN_SHARE_STOPPED — Screen sharing ended
MUTE_REQUEST         — Host asks participant to mute
ROOM_CLOSED          — Host ended the meeting for everyone
```

---

## ⚛️ Frontend Component Architecture

```
App.tsx
├── AnimatePresence (page transitions)
│
├── / ─────────────────► Landing.tsx
│                         ├── Navbar
│                         ├── Hero section
│                         ├── Features grid
│                         └── CTA section
│
├── /login ────────────► Login.tsx
│                         ├── Navbar
│                         └── LoginForm
│                              └── useAuth().login()
│                                   └── POST /api/auth/login
│                                        └── Redux: loginSuccess()
│                                             └── localStorage.setItem("token")
│
├── /signup ───────────► Signup.tsx
│                         ├── Navbar
│                         └── SignupForm
│                              └── useAuth().signup()
│
├── /dashboard ────────► Dashboard.tsx (AuthGuard)
│                         ├── Navbar
│                         ├── CreateRoomDialog
│                         │    └── roomApi.create() → wait → useLiveKit.joinRoom()
│                         └── Quick Join input
│                              └── useLiveKit.joinRoom()
│
└── /room/:meetingId ──► Room.tsx (AuthGuard)
                          │
                          ├── [no token] → Loading spinner
                          ├── [error]    → Error + retry UI
                          ├── [disconnected] → Rejoin UI
                          │
                          └── [has token] → VideoStage.tsx
                                            │
                                            ├── <LiveKitRoom> provider
                                            │    ├── token={sfuToken}
                                            │    ├── serverUrl={sfuUrl}
                                            │    ├── onConnected → Redux
                                            │    └── onDisconnected → Redux
                                            │
                                            ├── <RoomAudioRenderer />
                                            │
                                            ├── Layout: flex row
                                            │    │
                                            │    ├── Main area (flex-1)
                                            │    │    ├── ParticipantGrid
                                            │    │    │    ├── useTracks()
                                            │    │    │    ├── Dynamic grid (1→16+)
                                            │    │    │    ├── <ParticipantTile>
                                            │    │    │    ├── ActiveSpeakerOverlay
                                            │    │    │    ├── Hand raised badge
                                            │    │    │    └── Name badge
                                            │    │    │         (local = mirrored)
                                            │    │    │
                                            │    │    └── ControlBar
                                            │    │         ├── 🎤 Mic toggle
                                            │    │         ├── 📹 Camera toggle
                                            │    │         ├── 🖥️ Screen share
                                            │    │         ├── ✋ Hand raise
                                            │    │         ├── 📞 Leave/End
                                            │    │         ├── 💬 Chat toggle
                                            │    │         └── 👥 People toggle
                                            │    │
                                            │    ├── ChatPanel (right drawer)
                                            │    │    ├── useSignaling().sendChatMessage()
                                            │    │    ├── Messages from Redux store
                                            │    │    └── Auto-scroll + timestamps
                                            │    │
                                            │    └── ParticipantList (right drawer)
                                            │         ├── useParticipants()
                                            │         ├── Mic/Cam status icons
                                            │         └── Hand raised indicator
                                            │
                                            └── useSignaling() hook
                                                 ├── STOMP connect to /ws
                                                 ├── Subscribe /topic/room-{id}
                                                 ├── Handle: USER_JOINED → toast
                                                 ├── Handle: USER_LEFT → toast
                                                 ├── Handle: CHAT_MESSAGE → Redux
                                                 ├── Handle: HAND_RAISED → Redux
                                                 ├── Handle: ROOM_CLOSED → redirect
                                                 └── Handle: MUTE_REQUEST → toast
```

---

## 🗄 Database Schema

```sql
┌─────────────────────────────────┐
│            users                │
├─────────────────────────────────┤
│ id            BIGINT PK AUTO    │
│ username      VARCHAR(50) UNIQUE│
│ email         VARCHAR UNIQUE    │
│ password_hash VARCHAR           │
│ display_name  VARCHAR(100)      │
│ created_at    DATETIME          │
└──────────────┬──────────────────┘
               │ 1
               │
               │ N
┌──────────────▼──────────────────┐          ┌─────────────────────────────┐
│        meeting_rooms            │          │       participants          │
├─────────────────────────────────┤          ├─────────────────────────────┤
│ id            BIGINT PK AUTO    │ 1      N │ id             BIGINT PK   │
│ meeting_id    VARCHAR(36) UNIQUE│◄─────────│ meeting_room_id BIGINT FK  │
│ title         VARCHAR(150)      │          │ user_id         BIGINT FK  │
│ host_user_id  BIGINT FK ────────┤          │ role    ENUM(HOST,CO_HOST, │
│ status  ENUM(ACTIVE,EXPIRED,    │          │               GUEST)       │
│              CLOSED)            │          │ joined_at       DATETIME   │
│ max_participants INT            │          │ left_at         DATETIME   │
│ current_participant_count INT   │          │ session_id      VARCHAR    │
│ expires_at    DATETIME          │          │                            │
│ created_at    DATETIME          │          │ UNIQUE(meeting_room_id,    │
│ closed_at     DATETIME          │          │        user_id, joined_at) │
└─────────────────────────────────┘          └─────────────────────────────┘
```

### AI Pipeline Tables

```sql
┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
│   meeting_recordings     │  │   meeting_transcripts    │  │   meeting_summaries      │
├──────────────────────────┤  ├──────────────────────────┤  ├──────────────────────────┤
│ id            BIGINT PK  │  │ id            BIGINT PK  │  │ id            BIGINT PK  │
│ meeting_id (one per user)│  │ meeting_id    UNIQUE     │  │ meeting_id    UNIQUE     │
│ user_id, speaker         │  │ transcript_text TEXT     │  │ summary_json  TEXT       │
│ started_at TIMESTAMPTZ   │  │ status        ENUM       │  │ model         VARCHAR    │
│ segments_json TEXT       │  │ error_message VARCHAR    │  │ status        ENUM       │
└──────────────────────────┘  │                          │  │                          │
                              └──────────────────────────┘  │ error_message VARCHAR    │
   status ENUM (JobStatus):                                  └──────────────────────────┘
   PENDING · PROCESSING · COMPLETED · FAILED

   rag.meeting_chunks — id, content, metadata (meetingId, title, date, chunk), embedding VECTOR(768), HNSW cosine index
```

---

## 🚀 Getting Started

MeetSpace runs as four services. For the full experience (including AI summaries and the chatbot) start all four; for a basic video call you only need the Backend, Frontend, and a LiveKit server.

### ⚡ Quick start: one command (Docker)

Needs Docker Desktop, Ollama running on your machine (`ollama pull qwen3:4b-instruct` and `ollama pull nomic-embed-text`), and `Backend/.env` filled in (see step 2 below).

```bash
docker compose up -d --build
```

Open **http://localhost:5173**. This starts LiveKit, Redis, the backend (with Whisper inside) and the frontend. Stop everything with `docker compose down`.

> Docker can't reach IPv6, so use Supabase's **Session pooler** connection string (`...pooler.supabase.com`) for `SUPABASE_DB_URL`, not the direct `db.<ref>.supabase.co` host.

The steps below run each service by hand instead.

### Prerequisites

- **Java 17+** + **Maven**
- **Node.js 20+** and npm
- A **Supabase** project (free tier is fine) — Postgres with the `vector` extension
- **Python 3.10+** (for the AI transcription service)
- **Docker + Docker Compose** (for self-hosted LiveKit) — *or* a **LiveKit Cloud account** ([livekit.io](https://livekit.io))
- **Ollama** ([ollama.com](https://ollama.com)) with `ollama pull qwen3:4b-instruct` and `ollama pull nomic-embed-text`
- Optional: a **Groq API key** ([console.groq.com](https://console.groq.com)) as the fallback LLM

### 0. Clone the repository

```bash
git clone <your-repo-url>
cd "video conferencing"
```

### 1. Start LiveKit (the SFU)

You can either self-host with Docker (recommended for local recording) or use LiveKit Cloud.

**Option A — Self-hosted (Docker):**

```bash
cd LiveKit
docker compose up -d livekit redis   # starts livekit (7880) and redis (6379)
```

This uses the dev credentials in `livekit.yaml` (`devkey` / `devsecret_…`). For other devices on your LAN, set `rtc.node_ip` in `livekit.yaml` to this machine's LAN IP.

**Option B — LiveKit Cloud:** create a project at [livekit.io](https://livekit.io) and grab your API key, secret, and `wss://` URL.

### 2. Setup the Backend

```bash
cd Backend
```

`application.properties` is already in the repo and reads secrets from environment variables. Copy `.env.example` to `Backend/.env` (loaded at startup by `DotenvInitializer`) and fill it in:

```env
# LiveKit (self-hosted dev defaults shown)
API_KEY=devkey
API_SECRET=devsecret_this_is_a_long_secret_key_for_livekit_server_32chars
API_URL=ws://localhost:7880

# Supabase: Project Settings → Database → connection string (URI)
SUPABASE_DB_URL=postgresql://postgres.xxxx:password@aws-0-region.pooler.supabase.com:5432/postgres

# Optional: cloud fallback LLM
GROQ_API_KEY=gsk_...

# Command that runs the transcriber (%s = audio file)
WHISPER_COMMAND="AI/.venv/Scripts/python.exe" "AI/transcribe.py" --input "%s" --model base --device cpu --compute_type int8
```

Flyway creates the `meetspace` schema on first start; the `rag` vector table is created automatically by Spring AI.

Run:

```bash
mvn clean install
mvn spring-boot:run
```

Backend starts at `http://localhost:8080`

### 3. Setup the AI service (transcription)

```bash
cd AI
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt   # faster-whisper, requests
```

You don't run this as a server — the backend invokes `transcribe.py` directly via `whisper.command`. Test it standalone with:

```bash
python transcribe.py --input path/to/audio.wav --model base
```

The first run downloads the Whisper model weights. Summaries and answers come from Ollama (local) or Groq, called by the backend through Spring AI.

### 4. Setup the Frontend

```bash
cd Frontend
npm install
```

Create `.env`:

```env
VITE_API_BASE_URL=http://localhost:8080
VITE_WS_URL=http://localhost:8080/ws
```

Run:

```bash
npm run dev
```

Frontend starts at `http://localhost:5173`

### 5. Open in browser

Navigate to `http://localhost:5173`, sign up, create a room, and start your meeting! When people leave, each one's audio is uploaded and the AI summary appears shortly after. Then open **Ask** to question your past meetings.

---

## ⚙️ Environment Variables

### Backend (`application.properties`)

| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_DB_URL` | Supabase Postgres URI (`postgresql://user:pass@host:port/db`) | from Supabase dashboard |
| `app.jwt.secret` | Secret for APP JWT signing (min 32 chars) | `my-super-secret-key-for-jwt-signing` |
| `app.jwt.expiration-ms` | APP JWT lifetime in ms | `86400000` (24 hours) |
| `API_KEY` / `API_SECRET` | LiveKit API key and secret | `devkey` / `devsecret_…` |
| `API_URL` | LiveKit server WebSocket URL | `ws://localhost:7880` / `wss://your-project.livekit.cloud` |
| `OLLAMA_BASE_URL` | Ollama server | `http://localhost:11434` |
| `GROQ_API_KEY` | Groq key for the fallback LLM (optional) | `gsk_…` |
| `rag.top-k` / `rag.min-score` | Chunks per answer / similarity cutoff | `6` / `0.56` |
| `RECORDING_DIR` | Where uploads wait for transcription (deleted after) | `./recordings` |
| `LIVEKIT_SERVER_URL` | LiveKit address the backend itself calls, if different from the browser's (Docker) | `http://livekit:7880` |
| `WHISPER_COMMAND` | Command to run the Python transcriber | `…python.exe AI/transcribe.py …` |

### Frontend (`.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Spring Boot backend URL | `http://localhost:8080` |
| `VITE_WS_URL` | WebSocket endpoint URL | `http://localhost:8080/ws` |

---

## ✨ Features

- [x] **User Authentication** — Signup/Login with JWT; WebSocket connections and room topics also check the JWT and membership
- [x] **Room Management** — Create, join, leave, close rooms
- [x] **Zoom-style Meeting IDs** — `abc-defg-hij` format
- [x] **HD Video Conferencing** — LiveKit SFU with simulcast
- [x] **Audio with Echo Cancellation** — Opus codec
- [x] **Screen Sharing** — Share screen, window, or tab
- [x] **Dynamic Video Grid** — Auto-adapts from 1 to 16+ participants
- [x] **Active Speaker Detection** — Glowing border on the speaking participant
- [x] **Mirrored Local Video** — Your camera view is mirrored, others see you normally
- [x] **In-call Chat** — Google Meet-style right drawer with timestamps
- [x] **Hand Raise** — Raise/lower hand with real-time broadcast
- [x] **Participant List** — See everyone's mic/camera status
- [x] **Role-based Controls** — Host can end meeting for all
- [x] **AI Meeting Summaries** — Local transcription (Whisper) + structured summary (Ollama, Groq fallback)
- [x] **Speaker Attribution** — One audio track per participant, merged by time, so the AI knows who said what
- [x] **Ask Your Meetings** — RAG chatbot over past meetings with numbered citations (Spring AI + pgvector)
- [x] **Action Items & Decisions** — Extracted automatically from the conversation
- [x] **Auto Recording Cleanup** — Recordings deleted after processing to save disk
- [x] **Unread Message Badge** — Chat notification counter
- [x] **Adaptive Streaming** — LiveKit selects quality per viewer's bandwidth
- [x] **Auto-expire Rooms** — Rooms expire after 4 hours
- [x] **Participant Cap** — Configurable max participants (default 100)
- [x] **Protected Routes** — AuthGuard on dashboard and room pages
- [x] **Page Transitions** — Framer Motion animations
- [x] **Dark Theme** — Full dark mode with glass morphism UI
- [x] **Responsive Design** — Works on desktop and tablet
- [x] **Toast Notifications** — Join/leave/error feedback
- [x] **Copy Meeting ID** — One-click copy to clipboard

---

<div align="center">

**Built by [Atharva Jagtap](https://github.com/atharvajagtap112)**

If this project helped you learn, give it a ⭐

</div>