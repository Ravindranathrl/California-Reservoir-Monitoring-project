// Chart configuration and update functions

// Initialize charts on document ready
document.addEventListener('DOMContentLoaded', () => {
  // Initialize the comparison chart
  initializeComparisonChart();
});

// Initialize the comparison chart
function initializeComparisonChart() {
  const ctx = document.getElementById('comparisonChart').getContext('2d');
  
  // Apply custom chart styling
  Chart.defaults.font.family = "'Inter', 'Segoe UI', sans-serif";
  
  charts.comparison = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Min Elevation',
          backgroundColor: 'rgba(37, 99, 235, 0.6)',
          borderColor: 'rgb(29, 78, 216)',
          borderWidth: 1,
          data: []
        },
        {
          label: 'Avg Elevation',
          backgroundColor: 'rgba(5, 150, 105, 0.6)',
          borderColor: 'rgb(4, 120, 87)',
          borderWidth: 1,
          data: []
        },
        {
          label: 'Max Elevation',
          backgroundColor: 'rgba(217, 119, 6, 0.6)',
          borderColor: 'rgb(180, 83, 9)',
          borderWidth: 1,
          data: []
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: 'Reservoir Elevation Comparison',
          font: {
            size: 16,
            weight: 'bold'
          },
          color: '#1e293b',
          padding: {
            top: 10,
            bottom: 20
          }
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          backgroundColor: 'rgba(255, 255, 255, 0.9)',
          titleColor: '#1e293b',
          bodyColor: '#475569',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          cornerRadius: 8,
          padding: 12,
          displayColors: true
        },
        legend: {
          position: 'top',
          labels: {
            padding: 16,
            usePointStyle: true,
            pointStyle: 'rectRounded'
          }
        }
      },
      scales: {
        x: {
          display: true,
          title: {
            display: true,
            text: 'Reservoir',
            color: '#64748b',
            font: {
              weight: 'bold'
            },
            padding: {
              top: 10,
              bottom: 0
            }
          },
          grid: {
            display: false
          },
          ticks: {
            color: '#64748b'
          }
        },
        y: {
          display: true,
          title: {
            display: true,
            text: 'Elevation (feet)',
            color: '#64748b',
            font: {
              weight: 'bold'
            },
            padding: {
              top: 0,
              bottom: 10
            }
          },
          grid: {
            color: 'rgba(226, 232, 240, 0.7)',
            tickColor: '#e2e8f0'
          },
          ticks: {
            color: '#64748b'
          }
        }
      },
      borderRadius: 6,
      maxBarThickness: 35
    }
  });
}

// Update the charts with new data
function updateCharts() {
  updateComparisonChart();
}

// Update the comparison chart
function updateComparisonChart() {
  // Fetch stats from API
  fetch('/api/stats')
    .then(response => response.json())
    .then(data => {
      if (data.length === 0) return;
      
      // Sort reservoirs alphabetically
      data.sort((a, b) => {
        const nameA = a.reservoir_name || '';
        const nameB = b.reservoir_name || '';
        return nameA.localeCompare(nameB);
      });
      
      // Extract data for chart
      const labels = data.map(item => formatReservoirName(item.reservoir_name || ''));
      const minValues = data.map(item => item.min_elevation || 0);
      const avgValues = data.map(item => item.avg_elevation || 0);
      const maxValues = data.map(item => item.max_elevation || 0);
      
      // Update chart data
      charts.comparison.data.labels = labels;
      charts.comparison.data.datasets[0].data = minValues;
      charts.comparison.data.datasets[1].data = avgValues;
      charts.comparison.data.datasets[2].data = maxValues;
      
      // Update chart
      charts.comparison.update();
    })
    .catch(error => console.error('Error fetching stats for comparison chart:', error));
} 