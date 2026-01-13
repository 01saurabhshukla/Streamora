const https = require('https');
const fs = require('fs');
const express = require('express');
const { Server } = require('socket.io');
const mediasoup = require('mediasoup');
const config = require('./config');
const path = require('path');

const app = express();

const options = {
    key: fs.readFileSync(config.https.tls.key),
    cert: fs.readFileSync(config.https.tls.cert),
};

const httpsServer = https.createServer(options, app);
const io = new Server(httpsServer, {
    cors: {
        origin: '*',
    },
});

app.use(express.static('public'));

// Global variables
let worker;
let router;

// Peers storage
// Key: socket.id
// Value: { 
//   socket,
//   transports: [transport1, ...], 
//   producers: [producer1, ...], 
//   consumers: [consumer1, ...]
// }
const peers = {};

// --- Mediasoup Startup ---

async function runMediasoupWorker() {
    worker = await mediasoup.createWorker({
        logLevel: config.mediasoup.worker.logLevel,
        logTags: config.mediasoup.worker.logTags,
        rtcMinPort: config.mediasoup.worker.rtcMinPort,
        rtcMaxPort: config.mediasoup.worker.rtcMaxPort,
    });

    worker.on('died', () => {
        console.error('mediasoup worker died, exiting in 2 seconds... [pid:%d]', worker.pid);
        setTimeout(() => process.exit(1), 2000);
    });

    const mediaCodecs = config.mediasoup.router.mediaCodecs;
    router = await worker.createRouter({ mediaCodecs });

    console.log('Mediasoup Worker & Router started');
}

// --- WebSocket Handling ---

io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    peers[socket.id] = {
        socket,
        transports: [],
        producers: [],
        consumers: [],
        peerDetails: {
            name: `User ${socket.id.substring(0, 5)}` // Default Name
        }
    };

    socket.emit('connection-success', {
        socketId: socket.id,
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
        // Clean up
        const peer = peers[socket.id];
        if (peer) {
            peer.consumers.forEach(consumer => consumer.close());
            peer.producers.forEach(producer => producer.close());
            peer.transports.forEach(transport => transport.close());
            delete peers[socket.id];
        }
    });

    socket.on('getRouterRtpCapabilities', (callback) => {
        callback(router.rtpCapabilities);
    });

    socket.on('createWebRtcTransport', async ({ consumer }, callback) => {
        const transport = await createWebRtcTransport(router);
        addTransport(transport, peers[socket.id]);

        callback({
            params: {
                id: transport.id,
                iceParameters: transport.iceParameters,
                iceCandidates: transport.iceCandidates,
                dtlsParameters: transport.dtlsParameters,
            }
        });
    });

    socket.on('transport-connect', async ({ dtlsParameters, transportId }) => {
        console.log(`DTLS Connect for transport ${transportId}`);
        const transport = getTransport(socket.id, transportId);
        if (transport) {
            await transport.connect({ dtlsParameters });
        }
    });

    socket.on('transport-produce', async ({ kind, rtpParameters, appData, transportId }, callback) => {
        const transport = getTransport(socket.id, transportId);
        if (transport) {
            const producer = await transport.produce({ kind, rtpParameters });

            peers[socket.id].producers.push(producer);

            producer.on('transportclose', () => {
                console.log('Producer transport closed');
                producer.close();
            });

            producer.on('close', () => {
                console.log('Producer closed');
            });

            console.log(`Producer created: ${producer.id}, Kind: ${kind}`);

            // Notify other peers about this new producer
            socket.broadcast.emit('new-producer', {
                producerId: producer.id,
                producerSocketId: socket.id
            });

            callback({ id: producer.id, producersExist: false /* unused for now */ });
        }
    });

    socket.on('transport-recv-connect', async ({ dtlsParameters, transportId }) => {
        // Legacy event name match, often same as transport-connect
        console.log(`DTLS Connect (Recv) for transport ${transportId}`);
        const transport = getTransport(socket.id, transportId);
        if (transport) {
            await transport.connect({ dtlsParameters });
        }
    });

    socket.on('consume', async ({ rtpCapabilities, remoteProducerId, serverConsumerTransportId }, callback) => {
        try {
            const peer = peers[socket.id];
            const transport = getTransport(socket.id, serverConsumerTransportId);

            if (!router.canConsume({
                producerId: remoteProducerId,
                rtpCapabilities,
            })) {
                console.error('Cannot consume');
                return;
            }

            const consumer = await transport.consume({
                producerId: remoteProducerId,
                rtpCapabilities,
                paused: true, // Start paused, we will resume after client is ready
            });

            consumer.on('transportclose', () => {
                consumer.close();
            });

            consumer.on('producerclose', () => {
                console.log('Producer of consumer closed');
                socket.emit('producer-closed', { remoteProducerId });
                consumer.close();
                // remove from peers storage
                peer.consumers = peer.consumers.filter(c => c.id !== consumer.id);
            });

            peer.consumers.push(consumer);

            // Respond with consumer parameters
            callback({
                params: {
                    id: consumer.id,
                    producerId: remoteProducerId,
                    kind: consumer.kind,
                    rtpParameters: consumer.rtpParameters,
                    serverConsumerId: consumer.id,
                }
            });
        } catch (error) {
            console.error('Consume error', error);
            callback({
                params: {
                    error: error
                }
            });
        }
    });

    socket.on('consumer-resume', async ({ serverConsumerId }) => {
        console.log('Consumer resume', serverConsumerId);
        const peer = peers[socket.id];
        const consumer = peer.consumers.find(c => c.id === serverConsumerId);
        if (consumer) {
            await consumer.resume();
        }
    });

    // Get existing producers when joining
    socket.on('get-producers', (callback) => {
        // Return a list of all producers from other peers
        const producerList = [];
        for (const peerId in peers) {
            if (peerId === socket.id) continue;
            peers[peerId].producers.forEach(producer => {
                producerList.push({
                    producerId: producer.id,
                    producerSocketId: peerId
                });
            });
        }
        callback(producerList);
    });
});

async function createWebRtcTransport(router) {
    return await router.createWebRtcTransport({
        listenIps: config.mediasoup.webRtcTransport.listenIps,
        enableUdp: true,
        enableTcp: true,
        preferUdp: true,
        initialAvailableOutgoingBitrate: config.mediasoup.webRtcTransport.initialAvailableOutgoingBitrate,
    });
}

function addTransport(transport, peer) {
    peer.transports.push(transport);
}

function getTransport(socketId, transportId) {
    const peer = peers[socketId];
    if (!peer) return null;
    return peer.transports.find(t => t.id === transportId);
}

async function main() {
    await runMediasoupWorker();
    httpsServer.listen(config.https.listenPort, () => {
        console.log(`listening on https://${config.domain}:${config.https.listenPort}`);
    });
}

main();
