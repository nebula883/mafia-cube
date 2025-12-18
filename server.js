const express = require('express');
const http = require('http');
const path = require('path');

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3001;

// Serve static files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

server.listen(PORT, function () {
    console.log('>> SERVER RUNNING: http://localhost:' + PORT);
});