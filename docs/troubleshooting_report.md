# WebRTC Black Screen Troubleshooting Report

## 🚨 Issue Summary
Users are experiencing a "Black Screen" where local video is visible, but remote video is not. This typically indicates that **Signaling** (connection setup) is working, but **Media Transport** (WebRTC/RTP) is failing.

## 🔍 Root Cause Analysis

### 1. `announcedIp` Configuration (Primary Cause)
The Mediasoup server must announce its **LAN IP** (`192.168.1.56`) to remote clients.
- **Problem**: If set to `127.0.0.1` (Localhost), the phone tries to connect to *itself* for video, resulting in a black screen.
- **Status**: ✅ The configuration at `server/config.js` has been updated to `192.168.1.56`.

### 2. Firewall Blocking UDP Ports
WebRTC media uses UDP ports. Mediasoup is configured to use ports `10000-10100`.
- **Problem**: If the host machine's firewall blocks these ports, media packets are dropped.
- **Troubleshooting**:
    *   **Linux**: Run `sudo ufw allow 10000:10100/udp`
    *   **Windows/Mac**: Ensure "Node.js" is allowed through the firewall.

### 3. Server Startup
The server loads the configuration **only at startup**.
- **Action Required**: You **MUST** restart the server (`npm run server`) *after* any configuration change.

---

## 🛠️ Resolution Steps

### Step 1: Verify Configuration
Ensure `/home/user/Desktop/WebRtc/server/config.js` looks like this:
```javascript
webRtcTransport: {
    listenIps: [
        {
            ip: '0.0.0.0',
            announcedIp: '192.168.1.56', // Must matching your LAN IP
        },
    ],
    // ...
```

### Step 2: Restart Server
Stop any running terminals and run:
**Terminal 1:**
```bash
npm run server
```

**Terminal 2:**
```bash
npm run client -- --host
```

### Step 3: Clear Cache & Test
1.  Open Chrome on your **Laptop**: `https://localhost:5173`
2.  Open Chrome on your **Phone**: `https://192.168.1.56:5173`
    *   *Note: Accept the security warning.*
3.  **Result**: You should see video from the phone on the laptop, and vice versa.

---

## ❓ Still seeing Black Screen?

If the above doesn't work, check the following:
1.  **Browser Console on Phone**:
    *   Connect your phone to the computer via USB.
    *   Open `chrome://inspect` on your desktop Chrome.
    *   Look for red errors in the console. Common errors:
        *   `ICE Connection Failed`: Network blocked (Firewall).
        *   `Certificate Error`: TLS handshake failed.
2.  **Muted Autoplay**:
    *   Mobile browsers sometimes block videos with audio from auto-playing.
    *   We added `playsInline` and `autoplay`, but user interaction might be needed. Use the "Enable Video/Audio" buttons.
