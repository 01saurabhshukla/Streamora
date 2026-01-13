import { io } from 'socket.io-client';
import * as mediasoupClient from 'mediasoup-client';

const socket = io();

let device;
let producerTransport;
let consumerTransport;
let audioProducer;
let videoProducer;
let consumers = []; // { id, producerId, kind, track, consumer }

const localResult = document.getElementById('connection-status');
const statusDot = localResult.querySelector('.status-dot');
const remoteVideoContainer = document.getElementById('video-grid');
const localVideo = document.getElementById('local-video');

// Media Controls
const btnAudio = document.getElementById('btn-audio');
const btnVideo = document.getElementById('btn-video');

// Initial State
let isAudioEnabled = true;
let isVideoEnabled = true;

socket.on('connect', () => {
    console.log('Socket connected');
    statusDot.className = 'status-dot connected';
    localResult.innerHTML = '<span class="status-dot connected"></span> Connected';

    // Start the mediasoup flow
    joinRoom();
});

socket.on('disconnect', () => {
    console.log('Socket disconnected');
    statusDot.className = 'status-dot disconnected';
    localResult.innerHTML = '<span class="status-dot disconnected"></span> Disconnected';
});

socket.on('connection-success', ({ socketId }) => {
    console.log('My Socket ID:', socketId);
});

// Notifications from server
socket.on('new-producer', ({ producerId, producerSocketId }) => {
    console.log('New remote producer available:', producerId);
    consumeProducer(producerId);
});

socket.on('producer-closed', ({ remoteProducerId }) => {
    const consumerEntry = consumers.find(c => c.producerId === remoteProducerId);
    if (consumerEntry) {
        consumerEntry.consumer.close();
        consumers = consumers.filter(c => c.producerId !== remoteProducerId);

        // Remove from DOM
        const elem = document.getElementById(`container-${remoteProducerId}`);
        if (elem) elem.remove();
    }
});

async function joinRoom() {
    try {
        // 1. Get Router RTP Capabilities
        const rtpCapabilities = await new Promise((resolve) => {
            socket.emit('getRouterRtpCapabilities', (data) => resolve(data));
        });
        console.log('Router RTP Capabilities:', rtpCapabilities);

        // 2. Load Device
        device = new mediasoupClient.Device();
        await device.load({ routerRtpCapabilities: rtpCapabilities });
        console.log('Device loaded:', device.handlerName);

        // 3. Create Producer Transport (Send)
        await createProducerTransport();

        // 4. Create Consumer Transport (Recv)
        await createConsumerTransport();

        // 5. Produce Media (Start Camera/Mic)
        await startProducing();

        // 6. Check for existing producers and consume them
        socket.emit('get-producers', (producers) => {
            producers.forEach(p => consumeProducer(p.producerId));
        });

    } catch (err) {
        console.error('Error joining room:', err);
    }
}

async function createProducerTransport() {
    return new Promise((resolve) => {
        socket.emit('createWebRtcTransport', { sender: true }, ({ params }) => {
            if (params.error) {
                console.error(params.error);
                return;
            }

            producerTransport = device.createSendTransport(params);

            producerTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
                try {
                    socket.emit('transport-connect', {
                        transportId: producerTransport.id,
                        dtlsParameters,
                    });
                    callback();
                } catch (error) {
                    errback(error);
                }
            });

            producerTransport.on('produce', async ({ kind, rtpParameters, appData }, callback, errback) => {
                try {
                    socket.emit('transport-produce', {
                        transportId: producerTransport.id,
                        kind,
                        rtpParameters,
                        appData,
                    }, ({ id }) => {
                        callback({ id });
                    });
                } catch (error) {
                    errback(error);
                }
            });

            console.log('Producer Transport created');
            resolve();
        });
    });
}

async function createConsumerTransport() {
    return new Promise((resolve) => {
        socket.emit('createWebRtcTransport', { sender: false }, ({ params }) => {
            if (params.error) {
                console.error(params.error);
                return;
            }

            consumerTransport = device.createRecvTransport(params);

            consumerTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
                try {
                    socket.emit('transport-recv-connect', {
                        transportId: consumerTransport.id,
                        dtlsParameters,
                    });
                    callback();
                } catch (error) {
                    errback(error);
                }
            });

            console.log('Consumer Transport created');
            resolve();
        });
    });
}

async function startProducing() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });

        const audioTrack = stream.getAudioTracks()[0];
        const videoTrack = stream.getVideoTracks()[0];

        // Ensure we handle track ending (e.g. user stops cam permission)
        // audioTrack.onended = ...

        if (audioTrack) {
            audioProducer = await producerTransport.produce({ track: audioTrack });
        }

        if (videoTrack) {
            videoProducer = await producerTransport.produce({ track: videoTrack });
        }

        // Show local video
        localVideo.srcObject = new MediaStream([videoTrack]);

        console.log('Producing audio/video');
    } catch (err) {
        console.error('Error getting user media:', err);
    }
}

async function consumeProducer(remoteProducerId) {
    try {
        const { rtpCapabilities } = device;

        socket.emit('consume', {
            rtpCapabilities,
            remoteProducerId,
            serverConsumerTransportId: consumerTransport.id,
        }, async ({ params }) => {
            if (params.error) {
                console.error('Consume error:', params.error);
                return;
            }

            const consumer = await consumerTransport.consume({
                id: params.id,
                producerId: params.producerId,
                kind: params.kind,
                rtpParameters: params.rtpParameters,
            });

            consumers.push({
                id: consumer.id,
                producerId: remoteProducerId,
                kind: params.kind,
                consumer,
            });

            // Create UI for this consumer
            // Note: We get separate consumers for audio and video from the same user.
            // We need to group them (ideally by user ID transmitted in appData, but simpler for this demo:
            // Just create a video element for video kind, and audio element for audio kind).
            // Actually, best UX is to combine them if possible, but without userData, hard to match.
            // For this mvp, we render them as separate or attach audio to the video element.

            // Simpler approach:
            // When we get a video consumer, create a TIle.
            // When we get an audio consumer, attach it to a hidden audio element (or same tile if we could match).
            // Since we don't have user mapping in this simple signaling, let's just make a tile for every VIDEO consumer.
            // Audio consumers -> just play them.

            const { track } = consumer;

            socket.emit('consumer-resume', { serverConsumerId: params.serverConsumerId });

            if (params.kind === 'video') {
                const wrapper = document.createElement('div');
                wrapper.className = 'video-tile';
                wrapper.id = `container-${remoteProducerId}`;

                const videoElem = document.createElement('video');
                videoElem.playsInline = true;
                videoElem.autoplay = true;
                videoElem.srcObject = new MediaStream([track]);

                const label = document.createElement('div');
                label.className = 'user-label';
                label.innerText = `User ${remoteProducerId.substring(0, 4)}`;

                wrapper.appendChild(videoElem);
                wrapper.appendChild(label);

                remoteVideoContainer.appendChild(wrapper);
            } else {
                // Audio
                const audioElem = document.createElement('audio');
                audioElem.playsInline = true;
                audioElem.autoplay = true;
                audioElem.id = `container-${remoteProducerId}`; // reuse ID pattern for easy removal
                audioElem.srcObject = new MediaStream([track]);
                // document.body.appendChild(audioElem);
                // Actually, browsers might block autoplay audio if not interacting. 
                // But since we are in a call context (initialized by user gesture), it should be fine.
                // We should append to grid but hidden.
                audioElem.style.display = 'none';
                remoteVideoContainer.appendChild(audioElem);
            }
        });

    } catch (err) {
        console.error('Error consuming:', err);
    }
}

// Controls
btnAudio.onclick = () => {
    isAudioEnabled = !isAudioEnabled;
    if (audioProducer) {
        isAudioEnabled ? audioProducer.resume() : audioProducer.pause();
        btnAudio.classList.toggle('active', isAudioEnabled);
        btnAudio.innerHTML = isAudioEnabled ? '<i class="fas fa-microphone"></i>' : '<i class="fas fa-microphone-slash"></i>';
    }
};

btnVideo.onclick = () => {
    isVideoEnabled = !isVideoEnabled;
    if (videoProducer) {
        // Pausing video producer usually stops sending RTP
        isVideoEnabled ? videoProducer.resume() : videoProducer.pause();
        btnVideo.classList.toggle('active', isVideoEnabled);
        btnVideo.innerHTML = isVideoEnabled ? '<i class="fas fa-video"></i>' : '<i class="fas fa-video-slash"></i>';
    }
};
