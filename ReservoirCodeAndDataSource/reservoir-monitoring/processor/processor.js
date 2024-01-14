const mqtt = require('mqtt');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const db = require('./database');

// MQTT connection settings
const brokerUrl = `mqtt://${process.env.MQTT_BROKER_HOST}:${process.env.MQTT_BROKER_PORT}`;
const topicPrefix = process.env.MQTT_TOPIC_PREFIX || 'reservoirs';
const configTopic = process.env.MQTT_CONFIG_TOPIC || 'reservoirs/config';

// Connect to MQTT broker
const client = mqtt.connect(brokerUrl, {
  clientId: `processor-${Math.random().toString(16).slice(2, 8)}`,
  clean: true
});

// Store reservoir topic subscriptions
const subscriptions = new Set();

// Initialize the processor
async function initialize() {
  try {
    // Initialize database
    await db.initializeDatabase();
    console.log('Database initialized');
    
    // Connect to MQTT broker
    client.on('connect', () => {
      console.log('Connected to MQTT broker');
      
      // Subscribe to config topic
      client.subscribe(configTopic, (err) => {
        if (err) {
          console.error(`Error subscribing to ${configTopic}:`, err);
        } else {
          console.log(`Subscribed to ${configTopic}`);
        }
      });
    });
    
    // Handle incoming messages
    client.on('message', handleMessage);
    
    // Handle errors
    client.on('error', (err) => {
      console.error('MQTT connection error:', err);
    });
  } catch (err) {
    console.error('Initialization error:', err);
    process.exit(1);
  }
}

// Handle incoming MQTT messages
async function handleMessage(topic, message) {
  try {
    const payload = JSON.parse(message.toString());
    
    // Handle config messages
    if (topic === configTopic) {
      await handleConfigMessage(payload);
      return;
    }
    
    // Handle data messages
    await handleDataMessage(topic, payload);
  } catch (err) {
    console.error(`Error handling message on topic ${topic}:`, err);
  }
}

// Handle configuration messages
async function handleConfigMessage(payload) {
  console.log('Received configuration update');
  
  if (!payload.reservoirs || !Array.isArray(payload.reservoirs)) {
    console.warn('Invalid configuration message format');
    return;
  }
  
  // Subscribe to all reservoir topics
  for (const reservoir of payload.reservoirs) {
    if (reservoir.topic && !subscriptions.has(reservoir.topic)) {
      client.subscribe(reservoir.topic, (err) => {
        if (err) {
          console.error(`Error subscribing to ${reservoir.topic}:`, err);
        } else {
          console.log(`Subscribed to ${reservoir.topic}`);
          subscriptions.add(reservoir.topic);
        }
      });
    }
  }
}

// Handle data messages
async function handleDataMessage(topic, payload) {
  try {
    if (!payload.reservoir || !payload.data || !Array.isArray(payload.data)) {
      console.warn(`Invalid data message format on topic ${topic}`);
      return;
    }
    
    console.log(`Processing data for ${payload.reservoir} (${payload.data.length} records)`);
    
    // Get or create reservoir in database
    const reservoir = await db.getOrCreateReservoir(payload.reservoir, topic);
    
    // Store data in database
    const insertCount = await db.storeReservoirData(reservoir.id, payload.data);
    console.log(`Stored ${insertCount} data points for ${payload.reservoir}`);
    
    // Store statistics in database
    if (payload.stats) {
      await db.storeReservoirStats(reservoir.id, payload.stats);
      console.log(`Stored statistics for ${payload.reservoir}`);
    }
  } catch (err) {
    console.error(`Error processing data message on topic ${topic}:`, err);
  }
}

// Graceful shutdown
async function shutdown() {
  console.log('Shutting down processor...');
  
  try {
    // Unsubscribe from all topics
    if (subscriptions.size > 0) {
      await new Promise((resolve, reject) => {
        client.unsubscribe([...subscriptions], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    
    // Disconnect from MQTT broker
    await new Promise((resolve) => {
      client.end(true, resolve);
    });
    console.log('Disconnected from MQTT broker');
    
    // Close database connection
    await db.closeDatabase();
  } catch (err) {
    console.error('Error during shutdown:', err);
  }
  
  process.exit(0);
}

// Start the processor
initialize();

// Handle process termination
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown); 