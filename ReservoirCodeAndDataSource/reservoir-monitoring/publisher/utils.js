const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const moment = require('moment');

/**
 * Get list of available CSV files
 * @param {string} dir - Directory containing CSV files
 * @returns {Promise<Array<string>>} - Array of CSV file paths
 */
const getReservoirFiles = (dir) => {
  return new Promise((resolve, reject) => {
    fs.readdir(dir, (err, files) => {
      if (err) return reject(err);
      
      const csvFiles = files.filter(file => 
        file.endsWith('.csv') && fs.statSync(path.join(dir, file)).isFile()
      );
      
      resolve(csvFiles.map(file => path.join(dir, file)));
    });
  });
};

/**
 * Parse CSV file content into structured data
 * @param {string} filePath - Path to CSV file
 * @returns {Promise<Array<Object>>} - Array of data objects
 */
const parseCSVFile = (filePath) => {
  const results = [];
  const fileName = path.basename(filePath);
  
  // Define base elevations for reservoirs that need simulation
  const baseElevations = {
    'TRINITY_LAKE': 2370,
    'NEW_MELONES_RESERVOIR': 1088
  };
  
  // Determine if this reservoir needs simulated elevation
  const reservoirName = path.basename(filePath, '.csv');
  let needsSimulation = reservoirName in baseElevations;
  let baseElevation = baseElevations[reservoirName] || 0;
  
  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => {
        // Convert date strings to standard format
        if (data.DATE) {
          // Assuming date is in MM/DD/YYYY format
          const formattedDate = moment(data.DATE, 'MM/DD/YYYY').format('YYYY-MM-DD');
          
          let elevation;
          
          // Check if this reservoir needs elevation simulation (has RES CHG AF but not RES ELE FEET)
          if (needsSimulation && !data['RES ELE FEET'] && data['RES CHG AF']) {
            // For these reservoirs, we'll use change in acre-feet to simulate elevation
            // Remove commas and handle '--' notation
            const changeValue = data['RES CHG AF'].replace(/,/g, '');
            const change = changeValue === '--' ? 0 : parseFloat(changeValue);
            
            // Apply the change to a running simulation of elevation
            // This is just a simple approximation for visualization purposes
            baseElevation += (change / 1000); // Scale the change appropriately
            elevation = baseElevation;
          } else {
            // Regular format with RES ELE FEET
            elevation = parseFloat(data['RES ELE FEET'] || 0);
          }
          
          results.push({
            date: formattedDate,
            elevation: elevation,
            timestamp: new Date().toISOString() // Add processing timestamp
          });
        }
      })
      .on('end', () => {
        resolve(results);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
};

/**
 * Extract reservoir name from file path
 * @param {string} filePath - CSV file path
 * @returns {string} - Reservoir name
 */
const getReservoirName = (filePath) => {
  const fileName = path.basename(filePath, '.csv');
  return fileName.replace(/_/g, ' ').toLowerCase();
};

/**
 * Convert reservoir name to MQTT topic
 * @param {string} name - Reservoir name
 * @param {string} prefix - Topic prefix
 * @returns {string} - MQTT topic
 */
const getReservoirTopic = (name, prefix = 'reservoirs') => {
  return `${prefix}/${name.replace(/ /g, '_').toLowerCase()}/data`;
};

module.exports = {
  getReservoirFiles,
  parseCSVFile,
  getReservoirName,
  getReservoirTopic
}; 