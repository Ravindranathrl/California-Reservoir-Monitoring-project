const mqtt = require('mqtt');
const path = require('path');
const fs = require('fs-extra');
const chokidar = require('chokidar');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { 
  getReservoirFiles, 
  parseCSVFile, 
  getReservoirName, 
  getReservoirTopic 
} = require('./utils');

// MQTT connection settings
const brokerUrl = `mqtt://${process.env.MQTT_BROKER_HOST}:${process.env.MQTT_BROKER_PORT}`;
const topicPrefix = process.env.MQTT_TOPIC_PREFIX || 'reservoirs';
const configTopic = process.env.MQTT_CONFIG_TOPIC || 'reservoirs/config';

// Directory containing CSV files - default to root of project
const dataDir = path.resolve(__dirname, '../../');

// Connect to MQTT broker
const client = mqtt.connect(brokerUrl, {
  clientId: `publisher-${Math.random().toString(16).slice(2, 8)}`,
  clean: true
});

// Handle connection events
client.on('connect', () => {
  console.log('Connected to MQTT broker');
  startPublishing();
});

client.on('error', (err) => {
  console.error('MQTT connection error:', err);
});

// Publish reservoir data to MQTT topics
async function publishReservoirData() {
  try {
    // Get list of CSV files
    const files = await getReservoirFiles(dataDir);
    console.log(`Found ${files.length} reservoir data files`);
    
    if (files.length === 0) {
      console.warn('No CSV files found in the specified directory');
      return;
    }

    // Publish metadata about available reservoirs
    const reservoirList = files.map(file => {
      const name = getReservoirName(file);
      return {
        id: name.replace(/ /g, '_').toLowerCase(),
        name: name,
        topic: getReservoirTopic(name, topicPrefix),
        file: path.basename(file)
      };
    });

    // Publish reservoir list to config topic
    client.publish(configTopic, JSON.stringify({
      reservoirs: reservoirList,
      timestamp: new Date().toISOString(),
      count: reservoirList.length
    }), { retain: true });
    
    console.log(`Published reservoir list to ${configTopic}`);

    // Process each file and publish data
    for (const file of files) {
      await publishSingleReservoirData(file);
    }
  } catch (err) {
    console.error('Error publishing reservoir data:', err);
  }
}

// Process and publish data for a single reservoir
async function publishSingleReservoirData(file) {
  const reservoirName = getReservoirName(file);
  const topic = getReservoirTopic(reservoirName, topicPrefix);
  
  console.log(`Processing ${reservoirName} from ${path.basename(file)}`);
  
  try {
    // Parse CSV file
    const data = await parseCSVFile(file);
    
    // Calculate statistics
    const elevations = data.map(item => item.elevation).filter(e => !isNaN(e));
    const stats = {
      min: Math.min(...elevations),
      max: Math.max(...elevations),
      avg: elevations.reduce((sum, val) => sum + val, 0) / elevations.length,
      count: elevations.length,
      firstDate: data[0]?.date,
      lastDate: data[data.length - 1]?.date
    };
    
    // Prepare message payload
    const payload = {
      reservoir: reservoirName,
      data: data,
      stats: stats,
      timestamp: new Date().toISOString()
    };
    
    // Publish data to reservoir topic
    client.publish(topic, JSON.stringify(payload), { retain: true });
    console.log(`Published data for ${reservoirName} to ${topic}`);
  } catch (err) {
    console.error(`Error processing ${file}:`, err);
  }
}

// Start file watcher to monitor for CSV changes
function startFileWatcher() {
  console.log(`Starting file watcher for CSV files in ${dataDir}`);
  
  // Initialize watcher
  const watcher = chokidar.watch('*.csv', {
    cwd: dataDir,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: 2000,
      pollInterval: 100
    }
  });
  
  // Handle file changes
  watcher.on('change', async (changedFile) => {
    console.log(`Change detected in file: ${changedFile}`);
    const fullPath = path.join(dataDir, changedFile);
    
    // Republish data for the changed file
    await publishSingleReservoirData(fullPath);
  });
  
  // Handle new files
  watcher.on('add', async (newFile) => {
    console.log(`New file detected: ${newFile}`);
    // Republish all data to update the reservoir list
    await publishReservoirData();
  });
  
  // Handle file deletions
  watcher.on('unlink', async (deletedFile) => {
    console.log(`File removed: ${deletedFile}`);
    // Republish all data to update the reservoir list
    await publishReservoirData();
  });
  
  watcher.on('error', (error) => {
    console.error(`Watcher error: ${error}`);
  });
  
  console.log('File watcher started successfully');
  return watcher;
}

// Start the publishing process
function startPublishing() {
  console.log('Starting data publishing process...');
  
  // Publish initially
  publishReservoirData();
  
  // Start watching CSV files for changes
  const watcher = startFileWatcher();
  
  // Ensure watcher is closed on shutdown
  process.on('SIGINT', () => {
    shutdown(watcher);
  });
  
  process.on('SIGTERM', () => {
    shutdown(watcher);
  });
}

// Graceful shutdown
function shutdown(watcher) {
  console.log('Shutting down publisher...');
  
  if (watcher) {
    console.log('Closing file watcher...');
    watcher.close();
  }
  
  client.end(true, () => {
    console.log('Disconnected from MQTT broker');
    process.exit(0);
  });
}

// Handle process termination
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown); 