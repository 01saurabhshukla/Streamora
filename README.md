# Antigravity Meet - WebRTC SFU with Mediasoup

A real-time multi-party video conferencing application built with Node.js, Mediasoup, and Vanilla JS.

## Features
- **Multi-party Support**: SFU architecture allows many participants in a single room.
- **RTP Capabilities**: Automatic negotiation of codecs (VP8/Opus).
- **Simulcast**: (Partial support in config) for adapting to bandwidth.
- **Responsive UI**: Clean grid layout for video tiles.

## Architecture

```mermaid
graph TD
    ClientA[Client A] <-->|Signaling (WebSocket)| Server[Node.js Server]
    ClientB[Client B] <-->|Signaling (WebSocket)| Server
    
    ClientA -->|WebRTC Send Transport| MediasoupRouter
    MediasoupRouter -->|WebRTC Recv Transport| ClientB
    
    ClientB -->|WebRTC Send Transport| MediasoupRouter
    MediasoupRouter -->|WebRTC Recv Transport| ClientA
```

- **Backend**: Node.js + Express + Socket.IO + Mediasoup (C++ Worker).
- **Frontend**: Vanilla JS (bundled with Vite).

## Prerequisites
- Node.js v16+
- Python 3 (for compiling Mediasoup worker)
- gcc/g++ (build tools)

## Installation

1. **Clone the repository**
2. **Install Dependencies**
   ```bash
   npm install
   ```
3. **Generate SSL Certificates** (Required for WebRTC)
   ```bash
   mkdir certs
   openssl req -new -newkey rsa:2048 -days 365 -nodes -x509 -keyout certs/key.pem -out certs/cert.pem
   ```
   *Note: Defaults are configured in `server/config.js`*

## Running the App

Run both server and client:
```bash
npm run dev
```

- **Frontend**: https://localhost:5173
- **Backend**: https://localhost:3000

## Deployment Guide

### VPS (Ubuntu)
1. Install Node.js, Python3, Build Essentials.
2. Clone repo.
3. Update `server/config.js`:
   - Set `domain` to your domain/IP.
   - Set `mediasoup.webRtcTransport.listenIps[0].announcedIp` to your **Public IP**.
4. Run `npm install`.
5. Run `npm run server` (or use PM2).
6. Build frontend: `npm run build` -> Serve `dist/` folder via Nginx or Express.

### Firewall
Open UDP ports defined in `server/config.js` (`10000-10100`).

## Documentation
See code comments in `server/server.js` and `client/client.js` for detailed flow.
