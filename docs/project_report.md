# WebRTC Mediasoup Project Report

## 🔄 Application Flow & Mechanism

This application uses a **Selective Forwarding Unit (SFU)** architecture with **Mediasoup**. Unlike Mesh (P2P), clients send media to the server *once*, and the server forwards it to other participants.

### 1. Connection & Signaling (Socket.io)
*   **Client**: Connects via WebSocket (`io()`).
*   **Server**: Acknowledges connection and creates a `peer` object in memory to track transports and producers.

### 2. Mediasoup Initialization
*   **Get Router Capabilities**: Client asks server for `router.rtpCapabilities` (codecs supported like VP8, Opus).
*   **Load Device**: Client initializes `mediasoup-client.Device`. If server capabilities match browser capabilities, the device is "loaded".

### 3. Transport Setup
Tw connections (Transports) are established via WebRTC (ICE/DTLS):
*   **Producer Transport (Send)**: For sending the user's Camera/Mic to the server.
*   **Consumer Transport (Recv)**: For receiving other users' streams from the server.
*   *Mechanism*: Client requests transport -> Server creates WebRtcTransport -> Returns ICE parameters -> Client connects.

### 4. Media Production (Publishing)
*   **Client**: calls `producerTransport.produce({ track })`.
*   **Server**: Handling `transport-produce` event, creates a `Producer` on the Router.
*   **Signaling**: Server broadcasts `new-producer` event to all other clients.

### 5. Media Consumption (Subscribing)
*   **Signal**: Client receives `new-producer`.
*   **Client**: Requests to `consume` that specific Producer ID.
*   **Server**:
    1.  Checks if Router can consume.
    2.  Creates a `Consumer` on the Client's Consumer Transport.
    3.  Returns RTP parameters to Client.
*   **Flow**: Media packets flow: `Publisher -> Server Producer -> Server Consumer -> Subscriber`.

---

## ⚡ Latency Reduction & Efficiency Guide

Optimizing for multiple people (N-way calls) requires reducing bandwidth and CPU usage.

### 1. Enable Simulcast (Critical)
*   **Concept**: Send 3 versions of video (Low, Medium, High). The Server automatically sends the *Low* version to users with bad internet or small screens.
*   **Implementation**:
    ```javascript
    // Client produce
    producerTransport.produce({ 
        track, 
        encodings: [
            { maxBitrate: 100000, scaleResolutionDownBy: 4 }, // Low
            { maxBitrate: 300000, scaleResolutionDownBy: 2 }, // Medium
            { maxBitrate: 900000, scaleResolutionDownBy: 1 }  // High
        ]
    });
    ```

### 2. Active Speaker Detection
*   **Problem**: Downloading 20 video streams kills bandwidth.
*   **Solution**: Only start the Consumer for the top 4-5 active speakers. Pause (`consumer.pause()`) video for silent users. Mediasoup has an `AudioLevelObserver` to detect speaking volume.

### 3. Use DTX (Discontinuous Transmission)
*   **Concept**: Don't send audio packets when silent.
*   **Config**: Enable `enableDtx: true` in Opus codec settings. This saves massive bandwidth.

### 4. Server-Side Optimization
*   **Worker Load Balancing**: Use multiple Mediasoup Workers (CPUs). Assign new rooms to the least loaded worker.
*   **PipeTransport**: If scaling beyond one server, use `PipeTransport` to forward media between servers.

### 5. Latency Tuning
*   **Buffer**: Mediasoup is very fast, but bad network adds jitter.
*   **TCP vs UDP**: Always prefer UDP (`preferUdp: true` in config). TCP causes "Head-of-Line" blocking (one lost packet delays everything).
*   **Congestion Control**: Tweaking `webRtcTransport.initialAvailableOutgoingBitrate` helps faster start, but too high causes packet loss immediately.

### 6. Client UI Logic
*   **Pagination**: Only subscribe to videos on the current "Page". If user 10-20 are off-screen, do NOT consume their video (or consume only audio).
