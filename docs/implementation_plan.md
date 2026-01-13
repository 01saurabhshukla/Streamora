# WebRTC Debugging Plan

## Goal
Resolve the "black screen" issue where remote media is not visible on connected devices in the LAN environment.

## Diagnosis Steps
1.  **Config Verification**: Ensure `announcedIp` is set to the LAN IP (`192.168.1.56`) and not `127.0.0.1` or `localhost`.
    *   Target File: `server/config.js`
2.  **Firewall Check**: Verify if the host machine's firewall is blocking the Mediasoup RTP ports (UDP 10000-10100).
    *   Action: Check `ufw status` or `iptables`.
3.  **Client-Side Logic**: Ensure the client correctly subscribes to and renders remote tracks.
    *   Target File: `client/client.js`
4.  **Network Reachability**: Confirm the mobile device can reach the laptop on the specified ports.

## Proposed Changes
*   **If Config Incorrect**: Update `server/config.js`.
*   **If Firewall Blocking**: Provide commands to open ports.
*   **If Client Logic Issues**: Refactor `client/client.js` to potentially handle auto-play policies or track attachment better.

## Verification
*   User will test with two devices (Laptop + Phone) on the same Wi-Fi.
*   Video should appear on both screens.
