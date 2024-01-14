const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs-extra');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Database path
const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/reservoir_data.db');

// Ensure the data directory exists
fs.ensureDirSync(path.dirname(dbPath));

// Create database connection
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error connecting to database:', err);
    process.exit(1);
  }
  console.log(`Connected to SQLite database at ${dbPath}`);
});

// Initialize the database schema
function initializeDatabase() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Create reservoirs table
      db.run(`
        CREATE TABLE IF NOT EXISTS reservoirs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          topic TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `, (err) => {
        if (err) return reject(err);
      });
      
      // Create reservoir_data table - Fix: Allow NULL elevations
      db.run(`
        CREATE TABLE IF NOT EXISTS reservoir_data (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          reservoir_id INTEGER NOT NULL,
          date TEXT NOT NULL,
          elevation REAL DEFAULT NULL,
          processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (reservoir_id) REFERENCES reservoirs (id),
          UNIQUE(reservoir_id, date)
        )
      `, (err) => {
        if (err) return reject(err);
      });
      
      // Create statistics table
      db.run(`
        CREATE TABLE IF NOT EXISTS reservoir_stats (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          reservoir_id INTEGER NOT NULL,
          min_elevation REAL NOT NULL,
          max_elevation REAL NOT NULL,
          avg_elevation REAL NOT NULL,
          sample_count INTEGER NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (reservoir_id) REFERENCES reservoirs (id)
        )
      `, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  });
}

// Get or create a reservoir entry
function getOrCreateReservoir(name, topic) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM reservoirs WHERE name = ?', [name], (err, row) => {
      if (err) return reject(err);
      
      if (row) {
        // Update the topic if it has changed
        db.run('UPDATE reservoirs SET topic = ? WHERE id = ?', [topic, row.id], (err) => {
          if (err) return reject(err);
          resolve(row);
        });
      } else {
        // Insert new reservoir
        db.run('INSERT INTO reservoirs (name, topic) VALUES (?, ?)', [name, topic], function(err) {
          if (err) return reject(err);
          
          // Get the inserted reservoir
          db.get('SELECT * FROM reservoirs WHERE id = ?', [this.lastID], (err, row) => {
            if (err) return reject(err);
            resolve(row);
          });
        });
      }
    });
  });
}

// Store reservoir data
function storeReservoirData(reservoirId, data) {
  return new Promise((resolve, reject) => {
    // Create a transaction
    db.serialize(() => {
      db.run('BEGIN TRANSACTION');
      
      // Prepare statement for inserting data
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO reservoir_data (reservoir_id, date, elevation) 
        VALUES (?, ?, ?)
      `);
      
      // Insert each data point
      let insertCount = 0;
      data.forEach(item => {
        if (item.date) {
          // Allow undefined or NaN values to be inserted as NULL
          const elevation = !isNaN(item.elevation) ? item.elevation : null;
          stmt.run(reservoirId, item.date, elevation);
          insertCount++;
        }
      });
      
      // Finalize statement
      stmt.finalize();
      
      // Commit transaction
      db.run('COMMIT', (err) => {
        if (err) {
          db.run('ROLLBACK');
          return reject(err);
        }
        resolve(insertCount);
      });
    });
  });
}

// Store reservoir statistics
function storeReservoirStats(reservoirId, stats) {
  return new Promise((resolve, reject) => {
    db.run(`
      INSERT INTO reservoir_stats 
      (reservoir_id, min_elevation, max_elevation, avg_elevation, sample_count, start_date, end_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      reservoirId,
      stats.min,
      stats.max,
      stats.avg,
      stats.count,
      stats.firstDate,
      stats.lastDate
    ], function(err) {
      if (err) return reject(err);
      resolve(this.lastID);
    });
  });
}

// Get all reservoirs
function getAllReservoirs() {
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM reservoirs ORDER BY name', (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Get reservoir by ID
function getReservoirById(id) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM reservoirs WHERE id = ?', [id], (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

// Get reservoir data
function getReservoirData(reservoirId, limit = 1000) {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM reservoir_data 
      WHERE reservoir_id = ? 
      ORDER BY date 
      LIMIT ?
    `, [reservoirId, limit], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Get latest statistics for all reservoirs
function getLatestStats() {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT rs.*, r.name as reservoir_name 
      FROM reservoir_stats rs
      JOIN reservoirs r ON rs.reservoir_id = r.id
      WHERE rs.id IN (
        SELECT MAX(id) 
        FROM reservoir_stats 
        GROUP BY reservoir_id
      )
      ORDER BY r.name
    `, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Get statistics for a specific reservoir
function getReservoirStats(reservoirId, limit = 10) {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM reservoir_stats 
      WHERE reservoir_id = ? 
      ORDER BY calculated_at DESC 
      LIMIT ?
    `, [reservoirId, limit], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Close the database connection
function closeDatabase() {
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) return reject(err);
      console.log('Database connection closed');
      resolve();
    });
  });
}

module.exports = {
  initializeDatabase,
  getOrCreateReservoir,
  storeReservoirData,
  storeReservoirStats,
  getAllReservoirs,
  getReservoirById,
  getReservoirData,
  getLatestStats,
  getReservoirStats,
  closeDatabase
}; 