const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const mqtt = require('mqtt');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const db = require('../processor/database');

// Create Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// MQTT connection settings
const brokerUrl = `mqtt://${process.env.MQTT_BROKER_HOST}:${process.env.MQTT_BROKER_PORT}`;
const configTopic = process.env.MQTT_CONFIG_TOPIC || 'reservoirs/config';
const topicPrefix = process.env.MQTT_TOPIC_PREFIX || 'reservoirs';

// Connect to MQTT broker
const mqttClient = mqtt.connect(brokerUrl, {
  clientId: `dashboard-${Math.random().toString(16).slice(2, 8)}`,
  clean: true
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.get('/api/reservoirs', async (req, res) => {
  try {
    const reservoirs = await db.getAllReservoirs();
    res.json(reservoirs);
  } catch (err) {
    console.error('Error fetching reservoirs:', err);
    res.status(500).json({ error: 'Failed to fetch reservoirs' });
  }
});

app.get('/api/reservoirs/:id', async (req, res) => {
  try {
    const reservoir = await db.getReservoirById(req.params.id);
    if (!reservoir) {
      return res.status(404).json({ error: 'Reservoir not found' });
    }
    res.json(reservoir);
  } catch (err) {
    console.error('Error fetching reservoir:', err);
    res.status(500).json({ error: 'Failed to fetch reservoir' });
  }
});

app.get('/api/reservoirs/:id/data', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 1000;
    const data = await db.getReservoirData(req.params.id, limit);
    res.json(data);
  } catch (err) {
    console.error('Error fetching reservoir data:', err);
    res.status(500).json({ error: 'Failed to fetch reservoir data' });
  }
});

app.get('/api/reservoirs/:id/stats', async (req, res) => {
  try {
    const stats = await db.getReservoirStats(req.params.id);
    res.json(stats);
  } catch (err) {
    console.error('Error fetching reservoir stats:', err);
    res.status(500).json({ error: 'Failed to fetch reservoir statistics' });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const stats = await db.getLatestStats();
    res.json(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// Serve the main HTML page for any other route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Set up Socket.IO
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  // Send initial data to the client
  sendInitialData(socket);
  
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Send initial data to the client
async function sendInitialData(socket) {
  try {
    // Send reservoir list
    const reservoirs = await db.getAllReservoirs();
    socket.emit('reservoirs', reservoirs);
    
    // Send latest stats
    const stats = await db.getLatestStats();
    socket.emit('stats', stats);
  } catch (err) {
    console.error('Error sending initial data:', err);
  }
}

// Subscribe to all reservoir data topics
function subscribeToReservoirTopics(config) {
  if (!config || !config.reservoirs || !Array.isArray(config.reservoirs)) {
    console.error('Invalid config format for subscribing to topics');
    return;
  }
  
  // Subscribe to each reservoir data topic
  config.reservoirs.forEach(reservoir => {
    const topic = `${topicPrefix}/${reservoir.id}/data`;
    mqttClient.subscribe(topic, (err) => {
      if (err) {
        console.error(`Error subscribing to ${topic}:`, err);
      } else {
        console.log(`Subscribed to ${topic}`);
      }
    });
  });
}

// Handle MQTT messages
mqttClient.on('connect', () => {
  console.log('Connected to MQTT broker');
  
  // Subscribe to the config topic
  mqttClient.subscribe(configTopic, (err) => {
    if (err) {
      console.error(`Error subscribing to ${configTopic}:`, err);
    } else {
      console.log(`Subscribed to ${configTopic}`);
    }
  });
});

mqttClient.on('message', async (topic, message) => {
  try {
    if (topic === configTopic) {
      const config = JSON.parse(message.toString());
      // Forward config to clients
      io.emit('config', config);
      
      // Subscribe to all reservoir topics
      subscribeToReservoirTopics(config);
    } else if (topic.includes(`${topicPrefix}/`) && topic.endsWith('/data')) {
      // This is a reservoir data topic
      const reservoirData = JSON.parse(message.toString());
      
      // Wait for the processor to store the data, then fetch updated stats
      // Give the processor a moment to process the data
      setTimeout(async () => {
        try {
          // Get the updated stats for all reservoirs
          const stats = await db.getLatestStats();
          
          // Send the updated stats to all connected clients
          io.emit('stats', stats);
          
          // Extract reservoir ID from the topic
          const topicParts = topic.split('/');
          const reservoirId = topicParts[1]; // Assuming format 'reservoirs/ID/data'
          
          // Send targeted update for just this reservoir
          io.emit('reservoir-update', {
            id: reservoirId,
            timestamp: new Date().toISOString()
          });
        } catch (err) {
          console.error('Error fetching updated stats:', err);
        }
      }, 500); // Half-second delay to allow processor to store data
    }
  } catch (err) {
    console.error(`Error handling MQTT message on topic ${topic}:`, err);
  }
});

mqttClient.on('error', (err) => {
  console.error('MQTT connection error:', err);
});

// Start the server
const port = process.env.WEB_SERVER_PORT || 3000;
server.listen(port, () => {
  console.log(`Dashboard web server running on http://localhost:${port}`);
});

// Graceful shutdown
function shutdown() {
  console.log('Shutting down dashboard server...');
  
  // Close MQTT connection
  mqttClient.end(true, () => {
    console.log('Disconnected from MQTT broker');
    
    // Close HTTP server
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown); 