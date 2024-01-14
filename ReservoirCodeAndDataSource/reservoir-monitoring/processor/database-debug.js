const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs-extra');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Database path
const dbPath = process.env.DB_PATH || path.resolve(__dirname, '../data/reservoir_data.db');

// Ensure the data directory exists
fs.ensureDirSync(path.dirname(dbPath));
console.log(`Database path: ${dbPath}`);
console.log(`Directory exists: ${fs.existsSync(path.dirname(dbPath))}`);

// Create database connection
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error connecting to database:', err);
    process.exit(1);
  }
  console.log(`Connected to SQLite database at ${dbPath}`);
});

// Enable verbose logging
db.on('trace', (sql) => {
  console.log(`[SQL] ${sql}`);
});

// Initialize the database schema
function initializeDatabase() {
  console.log('Initializing database schema...');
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
        if (err) {
          console.error('Error creating reservoirs table:', err);
          return reject(err);
        }
        console.log('Reservoirs table created or already exists');
      });
      
      // Create reservoir_data table with nullable elevation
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
        if (err) {
          console.error('Error creating reservoir_data table:', err);
          return reject(err);
        }
        console.log('Reservoir_data table created or already exists');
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
        if (err) {
          console.error('Error creating reservoir_stats table:', err);
          return reject(err);
        }
        console.log('Reservoir_stats table created or already exists');
        resolve();
      });
    });
  });
}

// Get or create a reservoir entry
function getOrCreateReservoir(name, topic) {
  console.log(`Getting or creating reservoir: ${name} with topic: ${topic}`);
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM reservoirs WHERE name = ?', [name], (err, row) => {
      if (err) {
        console.error(`Error querying reservoir ${name}:`, err);
        return reject(err);
      }
      
      if (row) {
        console.log(`Found existing reservoir: ${row.id} - ${row.name}`);
        // Update the topic if it has changed
        db.run('UPDATE reservoirs SET topic = ? WHERE id = ?', [topic, row.id], (err) => {
          if (err) {
            console.error(`Error updating topic for reservoir ${name}:`, err);
            return reject(err);
          }
          console.log(`Updated topic for reservoir ${row.id} to ${topic}`);
          resolve(row);
        });
      } else {
        console.log(`Creating new reservoir: ${name}`);
        // Insert new reservoir
        db.run('INSERT INTO reservoirs (name, topic) VALUES (?, ?)', [name, topic], function(err) {
          if (err) {
            console.error(`Error inserting reservoir ${name}:`, err);
            return reject(err);
          }
          
          console.log(`Inserted new reservoir with ID: ${this.lastID}`);
          
          // Get the inserted reservoir
          db.get('SELECT * FROM reservoirs WHERE id = ?', [this.lastID], (err, row) => {
            if (err) {
              console.error(`Error retrieving new reservoir ${this.lastID}:`, err);
              return reject(err);
            }
            console.log(`Retrieved new reservoir: ${row.id} - ${row.name}`);
            resolve(row);
          });
        });
      }
    });
  });
}

// Store reservoir data
function storeReservoirData(reservoirId, data) {
  console.log(`Storing ${data.length} data points for reservoir ID: ${reservoirId}`);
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
      let errorCount = 0;
      
      data.forEach(item => {
        if (item.date) {
          // Allow undefined or NaN values to be inserted as NULL
          const elevation = !isNaN(item.elevation) ? item.elevation : null;
          
          try {
            stmt.run(reservoirId, item.date, elevation);
            insertCount++;
          } catch (err) {
            console.error(`Error inserting data for date ${item.date}:`, err);
            errorCount++;
          }
        } else {
          console.warn('Data item without date field:', item);
        }
      });
      
      console.log(`Inserted ${insertCount} data points, encountered ${errorCount} errors`);
      
      // Finalize statement
      stmt.finalize();
      
      // Commit transaction
      db.run('COMMIT', (err) => {
        if (err) {
          console.error('Error committing transaction:', err);
          db.run('ROLLBACK');
          return reject(err);
        }
        console.log(`Transaction committed, inserted ${insertCount} data points`);
        resolve(insertCount);
      });
    });
  });
}

// Store reservoir statistics
function storeReservoirStats(reservoirId, stats) {
  console.log(`Storing stats for reservoir ID: ${reservoirId}`, stats);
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
      if (err) {
        console.error(`Error inserting stats for reservoir ${reservoirId}:`, err);
        return reject(err);
      }
      console.log(`Inserted stats with ID: ${this.lastID} for reservoir ${reservoirId}`);
      resolve(this.lastID);
    });
  });
}

// Get all reservoirs
function getAllReservoirs() {
  console.log('Getting all reservoirs');
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM reservoirs ORDER BY name', (err, rows) => {
      if (err) {
        console.error('Error getting all reservoirs:', err);
        return reject(err);
      }
      console.log(`Found ${rows.length} reservoirs`);
      resolve(rows);
    });
  });
}

// Get reservoir by ID
function getReservoirById(id) {
  console.log(`Getting reservoir by ID: ${id}`);
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM reservoirs WHERE id = ?', [id], (err, row) => {
      if (err) {
        console.error(`Error getting reservoir ${id}:`, err);
        return reject(err);
      }
      console.log(`Reservoir ${id}:`, row ? row.name : 'not found');
      resolve(row);
    });
  });
}

// Get reservoir data
function getReservoirData(reservoirId, limit = 1000) {
  console.log(`Getting data for reservoir ID: ${reservoirId}, limit: ${limit}`);
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM reservoir_data 
      WHERE reservoir_id = ? 
      ORDER BY date 
      LIMIT ?
    `, [reservoirId, limit], (err, rows) => {
      if (err) {
        console.error(`Error getting data for reservoir ${reservoirId}:`, err);
        return reject(err);
      }
      console.log(`Found ${rows.length} data points for reservoir ${reservoirId}`);
      if (rows.length > 0) {
        console.log(`Date range: ${rows[0].date} to ${rows[rows.length-1].date}`);
      }
      resolve(rows);
    });
  });
}

// Get latest statistics for all reservoirs
function getLatestStats() {
  console.log('Getting latest stats for all reservoirs');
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
      if (err) {
        console.error('Error getting latest stats:', err);
        return reject(err);
      }
      console.log(`Found stats for ${rows.length} reservoirs`);
      resolve(rows);
    });
  });
}

// Get statistics for a specific reservoir
function getReservoirStats(reservoirId, limit = 10) {
  console.log(`Getting stats for reservoir ID: ${reservoirId}, limit: ${limit}`);
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT * FROM reservoir_stats 
      WHERE reservoir_id = ? 
      ORDER BY calculated_at DESC 
      LIMIT ?
    `, [reservoirId, limit], (err, rows) => {
      if (err) {
        console.error(`Error getting stats for reservoir ${reservoirId}:`, err);
        return reject(err);
      }
      console.log(`Found ${rows.length} stats entries for reservoir ${reservoirId}`);
      resolve(rows);
    });
  });
}

// Get table row counts for debugging
function getTableCounts() {
  console.log('Getting table row counts');
  return new Promise((resolve, reject) => {
    const counts = {};
    
    db.get('SELECT COUNT(*) as count FROM reservoirs', (err, row) => {
      if (err) {
        console.error('Error counting reservoirs:', err);
        return reject(err);
      }
      counts.reservoirs = row.count;
      
      db.get('SELECT COUNT(*) as count FROM reservoir_data', (err, row) => {
        if (err) {
          console.error('Error counting reservoir_data:', err);
          return reject(err);
        }
        counts.reservoir_data = row.count;
        
        db.get('SELECT COUNT(*) as count FROM reservoir_stats', (err, row) => {
          if (err) {
            console.error('Error counting reservoir_stats:', err);
            return reject(err);
          }
          counts.reservoir_stats = row.count;
          
          console.log('Table counts:', counts);
          resolve(counts);
        });
      });
    });
  });
}

// Close the database connection
function closeDatabase() {
  console.log('Closing database connection');
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
        return reject(err);
      }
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
  getTableCounts,
  closeDatabase
}; 