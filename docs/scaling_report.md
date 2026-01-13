# Scaling WebRTC & Mediasoup

Scaling a WebRTC application involves overcoming two main bottlenecks: **CPU** (encryption/decryption) and **Bandwidth**.

## 1. Vertical Scaling (Single Server Optimization)
Before adding more servers, maximize the current one.
*   **Multiple Workers**: Mediasoup is single-threaded. By default, it runs one "Worker" (C++ process). Use one Worker per CPU Core.
    *   *Implementation*: In `config.js`, set `numWorkers: os.cpus().length`.
    *   *Strategy*: When creating a new Room, assign it to the Worker with the least load (fewest routers/transports).

## 2. Horizontal Scaling phase 1: Room Sharding
The easiest way to scale is to distribute **Rooms** across different servers.
*   **Concept**: Room A lives entirely on Server 1. Room B lives entirely on Server 2.
*   **Signaling**: Use a load balancer (Nginx) to route "create room" requests. Store "RoomID -> ServerIP" mapping in a database (Redis).
*   **Pros**: Simple. No communication needed between media servers.
*   **Cons**: Maximum participants in one room is limited by a single server's capacity (~500 consumers usually).

## 3. Horizontal Scaling phase 2: Distributed Rooms (PipeTransport)
If you need massive rooms (broadcasts) or users are in different regions (US & EU), you must bridge servers.
*   **Feature**: `PipeTransport`.
*   **Mechanism**:
    1.  User A connects to Server US.
    2.  User B connects to Server EU.
    3.  Server US creates a `PipeTransport` to Server EU.
    4.  Server US "pipes" User A's Producer to Server EU.
    5.  Server EU creates a local "Replica Producer" so User B can consume it.
*   **Result**: User A sends video ONCE to Server US. Server US forwards it ONCE to Server EU. Server EU distributes to 1000 users.

## 4. Scaling the Signaling Layer
Socket.io also needs to scale.
*   **Redis Adapter**: Use `@socket.io/redis-adapter`. This allows multiple Node.js instances to broadcast events to each other.
*   **Sticky Sessions**: Ensure your Load Balancer uses Sticky Sessions (Cookie-based), or WebSockets will fail during the handshake.

## 5. Deployment Architecture (AWS/Cloud)
*   **Networking**: WebRTC on Docker/K8s is hard because of NAT.
*   **Best Practice**: run containers with `network_mode: "host"` so they can manage UDP ports directly.
*   **Public IPs**: Each server needs a static Public IP or a 1:1 NAT mapping configuration.
