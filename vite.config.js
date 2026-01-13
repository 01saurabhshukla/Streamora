import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

export default defineConfig({
    root: 'client',
    server: {
        https: {
            key: fs.readFileSync(path.resolve(__dirname, 'certs/key.pem')),
            cert: fs.readFileSync(path.resolve(__dirname, 'certs/cert.pem')),
        },
        proxy: {
            '/socket.io': {
                target: 'https://localhost:3000',
                secure: false, // Self-signed certs
                ws: true,
            },
        },
    },
});
