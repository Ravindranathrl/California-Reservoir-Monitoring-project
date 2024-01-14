// Connect to Socket.IO
const socket = io();

// Global variables
let reservoirs = [];
let selectedReservoir = '';
let reservoirData = {};
let charts = {};
// Reservoir color mapping for consistent colors across charts
const reservoirColors = {
  // Vibrant, accessible color palette
  colorPalette: [
    '#2563eb', // Blue
    '#059669', // Green
    '#d97706', // Amber
    '#7c3aed', // Purple
    '#db2777', // Pink
    '#dc2626', // Red
    '#0891b2', // Cyan
    '#4f46e5', // Indigo
    '#65a30d', // Lime
    '#9f1239', // Rose
    '#1e40af', // Dark Blue
    '#065f46', // Dark Green
  ],
  // Map to store reservoir id -> color
  mapping: {},
  // Get color for a reservoir ID
  getColor: function(reservoirId) {
    if (!this.mapping[reservoirId]) {
      // Assign a color if not already assigned
      const colorIndex = Object.keys(this.mapping).length % this.colorPalette.length;
      this.mapping[reservoirId] = this.colorPalette[colorIndex];
    }
    return this.mapping[reservoirId];
  },
  // Get lighter version of the color (for backgrounds)
  getLightColor: function(reservoirId) {
    const color = this.getColor(reservoirId);
    return this.adjustColorBrightness(color, 40); // Make it 40% lighter
  },
  // Get darker version of the color (for borders)
  getDarkColor: function(reservoirId) {
    const color = this.getColor(reservoirId);
    return this.adjustColorBrightness(color, -20); // Make it 20% darker
  },
  // Adjust color brightness
  adjustColorBrightness: function(hex, percent) {
    hex = hex.replace(/^\s*#|\s*$/g, '');
    
    // Convert to RGB
    let r = parseInt(hex.substr(0, 2), 16);
    let g = parseInt(hex.substr(2, 2), 16);
    let b = parseInt(hex.substr(4, 2), 16);
    
    // Adjust brightness
    r = Math.max(0, Math.min(255, r + Math.floor(r * percent / 100)));
    g = Math.max(0, Math.min(255, g + Math.floor(g * percent / 100)));
    b = Math.max(0, Math.min(255, b + Math.floor(b * percent / 100)));
    
    // Convert back to hex
    const rHex = ('0' + r.toString(16)).slice(-2);
    const gHex = ('0' + g.toString(16)).slice(-2);
    const bHex = ('0' + b.toString(16)).slice(-2);
    
    return `#${rHex}${gHex}${bHex}`;
  }
};

// Initialize the dashboard when document is ready
document.addEventListener('DOMContentLoaded', () => {
  // Initialize UI elements
  initializeUI();
  
  // Set up event listeners
  setupEventListeners();
  
  // Initialize Socket.IO event handlers
  setupSocketHandlers();
  
  // Load initial data
  loadInitialData();
  
  // Setup navigation highlighting
  setupNavigation();
});

// Initialize UI elements
function initializeUI() {
  // Initialize the reservoir select dropdown
  const reservoirSelect = document.getElementById('reservoirSelect');
  reservoirSelect.innerHTML = '<option value="">All Reservoirs</option>';
  
  // Initialize stats cards
  updateStatsCards([]);
  
  // Add real-time indicator to the header only if it doesn't already exist
  if (!document.getElementById('liveIndicator')) {
    const liveIndicator = document.createElement('div');
    liveIndicator.id = 'liveIndicator';
    liveIndicator.className = 'badge bg-success px-3 py-2 rounded-pill';
    liveIndicator.textContent = 'Live Data';
    
    const existingBadge = document.querySelector('.card-header .badge');
    if (existingBadge) {
      // If there's already a badge, replace it with our indicator
      existingBadge.id = 'liveIndicator';
      existingBadge.className = 'badge bg-success px-3 py-2 rounded-pill';
      // Add the pulse animation
      existingBadge.style.display = 'inline-flex';
      existingBadge.style.alignItems = 'center';
    } else {
      // Otherwise add a new one
      document.querySelector('.card-header').appendChild(liveIndicator);
    }
  }
}

// Set up navigation highlighting
function setupNavigation() {
  // Highlight the active section based on scroll position
  const navLinks = document.querySelectorAll('.navbar-nav .nav-link');
  const sections = document.querySelectorAll('.section');
  
  // Highlight the current section on page load
  highlightCurrentSection();
  
  // Highlight the current section on scroll
  window.addEventListener('scroll', highlightCurrentSection);
  
  // Handle nav link clicks
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      // Update active link
      navLinks.forEach(navLink => navLink.classList.remove('active'));
      link.classList.add('active');
    });
  });
  
  function highlightCurrentSection() {
    let current = '';
    
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.clientHeight;
      
      if (pageYOffset >= sectionTop - 100) {
        current = section.getAttribute('id');
      }
    });
    
    navLinks.forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('href') === `#${current}`) {
        link.classList.add('active');
      }
    });
  }
}

// Set up event listeners
function setupEventListeners() {
  // Reservoir selection change
  document.getElementById('reservoirSelect').addEventListener('change', (e) => {
    selectedReservoir = e.target.value;
    console.log('Reservoir selected:', selectedReservoir);
    updateDashboard();
  });
}

// Set up Socket.IO event handlers
function setupSocketHandlers() {
  // Receive reservoir list
  socket.on('reservoirs', (data) => {
    reservoirs = data;
    updateReservoirSelect(data);
  });
  
  // Receive statistics
  socket.on('stats', (data) => {
    console.log('Received updated stats', new Date().toLocaleTimeString());
    updateStatsCards(data);
    updateDataTable(data);
    
    // Update chart data if we have it
    if (typeof updateCharts === 'function') {
      updateCharts();
    }
    
    // Flash the live indicator
    flashLiveIndicator();
  });
  
  // Handle reservoir-specific updates
  socket.on('reservoir-update', (update) => {
    console.log(`Received update for reservoir ${update.id} at ${update.timestamp}`);
    
    // Flash the live indicator
    flashLiveIndicator();
    
    // If this is the currently selected reservoir, highlight its row in the table
    if (selectedReservoir === update.id || !selectedReservoir) {
      highlightReservoirInTable(update.id);
    }
    
    // Show a notification for the update
    showUpdateNotification(update.id);
  });
  
  // Receive configuration updates
  socket.on('config', (config) => {
    if (config.reservoirs) {
      // Log the configuration update to the MQTT messages panel
      appendMQTTMessage('Configuration update received', config);
    }
  });
  
  // Handle connection/disconnection
  socket.on('connect', () => {
    console.log('Connected to server');
    document.querySelector('.navbar-brand').innerHTML = 'Reservoir Monitoring Dashboard <span class="badge bg-success">Connected</span>';
  });
  
  socket.on('disconnect', () => {
    console.log('Disconnected from server');
    document.querySelector('.navbar-brand').innerHTML = 'Reservoir Monitoring Dashboard <span class="badge bg-danger">Disconnected</span>';
  });
}

// Flash the live indicator to show data was updated
function flashLiveIndicator() {
  const indicator = document.getElementById('liveIndicator');
  if (!indicator) return;
  
  // Add flashing animation
  indicator.classList.add('flash-update');
  indicator.textContent = 'Data Updated';
  
  // Remove the animation class after it completes
  setTimeout(() => {
    indicator.classList.remove('flash-update');
    indicator.textContent = 'Live Data';
  }, 2000);
}

// Highlight a reservoir row in the table when it's updated
function highlightReservoirInTable(reservoirId) {
  const tableBody = document.getElementById('dataTableBody');
  if (!tableBody) return;
  
  // Find the reservoir name to match in the table
  const reservoir = reservoirs.find(r => r.id === reservoirId);
  if (!reservoir) return;
  
  // Find the row with this reservoir name
  const rows = tableBody.querySelectorAll('tr');
  for (const row of rows) {
    const firstCell = row.querySelector('td:first-child');
    if (firstCell && firstCell.textContent === formatReservoirName(reservoir.name)) {
      // Add highlighting class
      row.classList.add('highlight-update');
      
      // Remove the class after animation completes
      setTimeout(() => {
        row.classList.remove('highlight-update');
      }, 2000);
      
      break;
    }
  }
}

// Show a notification when data is updated
function showUpdateNotification(reservoirId) {
  // Find the reservoir name
  const reservoir = reservoirs.find(r => r.id === reservoirId);
  if (!reservoir) return;
  
  // Create toast container if it doesn't exist
  let toastContainer = document.getElementById('toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    toastContainer.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    document.body.appendChild(toastContainer);
  }
  
  // Create a toast
  const toastId = `toast-${Date.now()}`;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.id = toastId;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');
  toast.setAttribute('aria-atomic', 'true');
  
  // Create toast content
  toast.innerHTML = `
    <div class="toast-header">
      <strong class="me-auto">Data Updated</strong>
      <small>${new Date().toLocaleTimeString()}</small>
      <button type="button" class="btn-close" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
    <div class="toast-body">
      New data received for ${formatReservoirName(reservoir.name)}
    </div>
  `;
  
  // Add the toast to the container
  toastContainer.appendChild(toast);
  
  // Initialize and show the toast with Bootstrap
  const bsToast = new bootstrap.Toast(toast);
  bsToast.show();
  
  // Remove the toast after it's hidden
  toast.addEventListener('hidden.bs.toast', () => {
    toast.remove();
  });
}

// Load initial data
function loadInitialData() {
  // Fetch all reservoirs
  fetch('/api/reservoirs')
    .then(response => response.json())
    .then(data => {
      reservoirs = data;
      updateReservoirSelect(data);
    })
    .catch(error => console.error('Error fetching reservoirs:', error));
  
  // Fetch all stats
  fetch('/api/stats')
    .then(response => response.json())
    .then(data => {
      updateStatsCards(data);
      updateDataTable(data);
    })
    .catch(error => console.error('Error fetching stats:', error));
}

// Update the dashboard with selected filters
function updateDashboard() {
  if (selectedReservoir) {
    // Fetch stats for a specific reservoir
    fetch(`/api/reservoirs/${selectedReservoir}/stats`)
      .then(response => response.json())
      .then(data => {
        updateStatsCards(data);
      })
      .catch(error => console.error(`Error fetching stats for reservoir ${selectedReservoir}:`, error));
  } else {
    // Fetch all stats
    fetch('/api/stats')
      .then(response => response.json())
      .then(data => {
        updateStatsCards(data);
        updateDataTable(data);
      })
      .catch(error => console.error('Error fetching stats:', error));
  }
  
  // Always update the comparison chart
  updateCharts();
}

// Update the reservoir selection dropdown
function updateReservoirSelect(data) {
  const reservoirSelect = document.getElementById('reservoirSelect');
  
  // Keep the "All Reservoirs" option
  reservoirSelect.innerHTML = '<option value="">All Reservoirs</option>';
  
  // Add options for each reservoir
  data.forEach(reservoir => {
    const option = document.createElement('option');
    option.value = reservoir.id;
    option.textContent = formatReservoirName(reservoir.name);
    reservoirSelect.appendChild(option);
  });
}

// Update the stats cards
function updateStatsCards(data) {
  const statsCards = document.getElementById('statsCards');
  
  // Clear existing cards
  statsCards.innerHTML = '';
  
  if (data.length === 0) {
    statsCards.innerHTML = '<div class="col-12 text-center">No data available</div>';
    return;
  }
  
  // Create cards for the stats
  if (selectedReservoir) {
    // Show detailed stats for the selected reservoir
    const reservoir = data.find(stat => stat.reservoir_id == selectedReservoir) || data[0];
    
    // Min elevation
    createStatCard(statsCards, 'Min Elevation', 
                  formatElevation(reservoir.min_elevation || 0), 'ft');
    
    // Max elevation
    createStatCard(statsCards, 'Max Elevation', 
                  formatElevation(reservoir.max_elevation || 0), 'ft');
    
    // Average elevation
    createStatCard(statsCards, 'Avg Elevation', 
                  formatElevation(reservoir.avg_elevation || 0), 'ft');
    
    // Sample count
    createStatCard(statsCards, 'Data Points', 
                  reservoir.sample_count || 0);
    
    // Date range
    const startDate = formatDate(reservoir.start_date || '');
    const endDate = formatDate(reservoir.end_date || '');
    createStatCard(statsCards, 'Date Range', 
                  `${startDate} - ${endDate}`);
  } else {
    // Show summary stats for all reservoirs
    
    // Total reservoirs
    createStatCard(statsCards, 'Total Reservoirs', reservoirs.length);
    
    // Average min elevation
    const avgMin = data.reduce((sum, stat) => sum + (stat.min_elevation || 0), 0) / data.length;
    createStatCard(statsCards, 'Avg Min Elevation', formatElevation(avgMin), 'ft');
    
    // Average max elevation
    const avgMax = data.reduce((sum, stat) => sum + (stat.max_elevation || 0), 0) / data.length;
    createStatCard(statsCards, 'Avg Max Elevation', formatElevation(avgMax), 'ft');
    
    // Average of averages
    const avgAvg = data.reduce((sum, stat) => sum + (stat.avg_elevation || 0), 0) / data.length;
    createStatCard(statsCards, 'Overall Avg Elevation', formatElevation(avgAvg), 'ft');
    
    // Total data points
    const totalPoints = data.reduce((sum, stat) => sum + (stat.sample_count || 0), 0);
    createStatCard(statsCards, 'Total Data Points', totalPoints);
  }
}

// Create a stat card
function createStatCard(container, label, value, unit = '') {
  const col = document.createElement('div');
  col.className = 'col-md-4 col-lg-2 mb-3';
  
  const card = document.createElement('div');
  card.className = 'card h-100';
  
  const cardBody = document.createElement('div');
  cardBody.className = 'card-body stat-card';
  
  // Add colored border if we have a selected reservoir
  if (selectedReservoir) {
    const color = reservoirColors.getColor(selectedReservoir);
    cardBody.style.borderLeftColor = color;
  }
  
  const statValue = document.createElement('div');
  statValue.className = 'stat-value';
  statValue.textContent = value + (unit ? ` ${unit}` : '');
  
  // Color the stat value if we have a selected reservoir
  if (selectedReservoir) {
    statValue.style.color = reservoirColors.getColor(selectedReservoir);
  }
  
  const statLabel = document.createElement('div');
  statLabel.className = 'stat-label';
  statLabel.textContent = label;
  
  cardBody.appendChild(statValue);
  cardBody.appendChild(statLabel);
  card.appendChild(cardBody);
  col.appendChild(card);
  
  container.appendChild(col);
}

// Update the data table
function updateDataTable(data) {
  const tableBody = document.getElementById('dataTableBody');
  
  // Clear existing rows
  tableBody.innerHTML = '';
  
  if (data.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 7;
    cell.textContent = 'No data available';
    cell.className = 'text-center';
    row.appendChild(cell);
    tableBody.appendChild(row);
    return;
  }
  
  // Create a row for each reservoir
  data.forEach(stat => {
    const row = document.createElement('tr');
    
    // Reservoir name
    const nameCell = document.createElement('td');
    nameCell.textContent = formatReservoirName(stat.reservoir_name || '');
    row.appendChild(nameCell);
    
    // Min elevation
    const minCell = document.createElement('td');
    minCell.textContent = formatElevation(stat.min_elevation || 0);
    row.appendChild(minCell);
    
    // Max elevation
    const maxCell = document.createElement('td');
    maxCell.textContent = formatElevation(stat.max_elevation || 0);
    row.appendChild(maxCell);
    
    // Average elevation
    const avgCell = document.createElement('td');
    avgCell.textContent = formatElevation(stat.avg_elevation || 0);
    row.appendChild(avgCell);
    
    // Sample count
    const countCell = document.createElement('td');
    countCell.textContent = stat.sample_count || 0;
    row.appendChild(countCell);
    
    // Start date
    const startCell = document.createElement('td');
    startCell.textContent = formatDate(stat.start_date || '');
    row.appendChild(startCell);
    
    // End date
    const endCell = document.createElement('td');
    endCell.textContent = formatDate(stat.end_date || '');
    row.appendChild(endCell);
    
    tableBody.appendChild(row);
  });
}

// Format a reservoir name
function formatReservoirName(name) {
  return name
    .replace(/_/g, ' ')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

// Format an elevation number
function formatElevation(elevation) {
  return Number(elevation).toFixed(2);
}

// Format a date string
function formatDate(dateStr) {
  if (!dateStr) return '';
  
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch (e) {
    return dateStr;
  }
}

// Append a message to the MQTT messages panel
function appendMQTTMessage(title, data) {
  const messagesDiv = document.getElementById('mqttMessages');
  const timestamp = new Date().toLocaleTimeString();
  
  let message = `[${timestamp}] ${title}\n`;
  
  if (data) {
    if (typeof data === 'object') {
      message += JSON.stringify(data, null, 2);
    } else {
      message += data;
    }
  }
  
  messagesDiv.innerHTML = message + '\n\n' + messagesDiv.innerHTML;
} 