const os = require('os');

module.exports = {
    // Listening Host connection
    // Note: '0.0.0.0' binds to all interfaces. 
    // For local development, you can use the local IP or '127.0.0.1'
    domain: '0.0.0.0',
    https: {
        listenIp: '0.0.0.0',
        listenPort: 3000,
        tls: {
            cert: 'certs/cert.pem',
            key: 'certs/key.pem',
        },
    },
    // Mediasoup settings
    mediasoup: {
        // Number of mediasoup workers to launch
        numWorkers: Object.keys(os.cpus()).length,
        // Mediasoup Worker settings
        worker: {
            rtcMinPort: 10000,
            rtcMaxPort: 10100,
            logLevel: 'warn',
            logTags: [
                'info',
                'ice',
                'dtls',
                'rtp',
                'srtp',
                'rtcp',
                // 'rtx',
                // 'bwe',
                // 'score',
                // 'simulcast',
                // 'svc'
            ],
        },
        // Mediasoup Router settings
        router: {
            mediaCodecs: [
                {
                    kind: 'audio',
                    mimeType: 'audio/opus',
                    clockRate: 48000,
                    channels: 2,
                },
                {
                    kind: 'video',
                    mimeType: 'video/VP8',
                    clockRate: 90000,
                    parameters: {
                        'x-google-start-bitrate': 1000,
                    },
                },
            ],
        },
        // Mediasoup WebRtcTransport settings
        webRtcTransport: {
            listenIps: [
                {
                    ip: '0.0.0.0', // Listen on all interfaces
                    announcedIp: '192.168.1.56', // Announced IP (replace with public IP in production)
                },
            ],
            initialAvailableOutgoingBitrate: 1000000,
            minimumAvailableOutgoingBitrate: 600000,
            maxSctpMessageSize: 262144,
            // maxIncomingBitrate: 1500000,
        },
    },
};
