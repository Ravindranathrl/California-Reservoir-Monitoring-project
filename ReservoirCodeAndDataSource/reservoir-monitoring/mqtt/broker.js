const aedes = require('aedes')();
const { createServer } = require('net');
const ws = require('websocket-stream');
const http = require('http');
require('dotenv').config({ path: '../.env' });

// Create TCP server for MQTT
const port = process.env.MQTT_BROKER_PORT || 1883;
const server = createServer(aedes.handle);

// Create WebSocket server for MQTT over WebSockets
const httpServer = http.createServer();
ws.createServer({ server: httpServer }, aedes.handle);

// Start the servers
server.listen(port, function () {
  console.log(`MQTT Broker running on port ${port}`);
});

const wsPort = parseInt(port) + 1;
httpServer.listen(wsPort, function () {
  console.log(`MQTT WebSocket server running on port ${wsPort}`);
});

// Handle client connections
aedes.on('client', function (client) {
  console.log(`Client connected: ${client.id}`);
});

// Handle client disconnections
aedes.on('clientDisconnect', function (client) {
  console.log(`Client disconnected: ${client.id}`);
});

// Handle published messages
aedes.on('publish', function (packet, client) {
  if (client) {
    console.log(`Message published on ${packet.topic} by ${client.id}`);
  }
});

// Handle subscriptions
aedes.on('subscribe', function (subscriptions, client) {
  console.log(`Client ${client.id} subscribed to topics: ${subscriptions.map(s => s.topic).join(', ')}`);
});

// Graceful shutdown
const shutdown = () => {
  console.log('Shutting down MQTT broker...');
  server.close(() => {
    httpServer.close(() => {
      console.log('MQTT broker stopped');
      process.exit(0);
    });
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown); 