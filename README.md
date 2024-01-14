# Reservoir Monitoring Project

A comprehensive system for monitoring and analyzing reservoir data from multiple California reservoirs using MQTT architecture, real-time data processing, and interactive web dashboards.

## 🏗️ Project Overview

This project provides a complete solution for:
- **Data Collection**: Processing historical reservoir data from CSV files
- **Real-time Monitoring**: MQTT-based data streaming and processing
- **Data Visualization**: Interactive web dashboard with charts and analytics
- **Data Storage**: SQLite database for historical data management

## 📁 Project Structure

```
Hackathon_Reservoir_Project/
├── ReservoirCodeAndDataSource/
│   ├── data/                           # Database files
│   ├── reservoir-monitoring/           # Main monitoring system
│   │   ├── dashboard/                  # Web dashboard application
│   │   ├── mqtt/                      # MQTT broker
│   │   ├── processor/                  # Data processing engine
│   │   ├── publisher/                  # Data publishing service
│   │   └── package.json               # Dependencies
│   ├── *.csv                          # Reservoir data files
│   └── README.md                      # Detailed system documentation
└── README.md                          # This file
```

## 🗃️ Data Sources

The project includes historical data for 10 major California reservoirs:

- **Berryessa** (`BERRYESSA.csv`)
- **Don Pedro Reservoir** (`DON_PEDRO_RESERVOIR.csv`)
- **Folsom Lake** (`FOLSOM_LAKE.csv`)
- **New Bullards Bar** (`NEW_BULLARDS_BAR.csv`)
- **New Melones Reservoir** (`NEW_MELONES_RESERVOIR.csv`)
- **Oroville Dam** (`OROVILLE_DAM.csv`)
- **Pine Flat Dam** (`PINE_FLAT_DAM.csv`)
- **San Luis Reservoir** (`SAN_LUIS_RESERVOIR.csv`)
- **Shasta Dam** (`SHASTA_DAM.csv`)
- **Trinity Lake** (`TRINITY_LAKE.csv`)

### Data Format
Each CSV file contains:
- `DATE`: Date in MM/DD/YYYY format
- `RES ELE FEET`: Reservoir elevation in feet
- Empty third column (reserved for future use)

## 🚀 Quick Start

### Prerequisites
- **Node.js** (v14 or higher)
- **npm** (v6 or higher)

### Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd Hackathon_Reservoir_Project/ReservoirCodeAndDataSource/reservoir-monitoring
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the system components:**

   **Start MQTT Broker:**
   ```bash
   npm run start:broker
   ```

   **Start Data Processor:**
   ```bash
   npm run start:processor
   ```

   **Start Data Publisher:**
   ```bash
   npm run start:publisher
   ```

   **Start Web Dashboard:**
   ```bash
   npm run start:dashboard
   ```

4. **Access the dashboard:**
   Open your browser and navigate to `http://localhost:3000`

## 🏛️ System Architecture

The system follows a publish-subscribe pattern using MQTT:

```
CSV Files → Publisher → MQTT Broker → Processor → Database
                                    ↓
                              Web Dashboard ← Server
```

### Components

- **MQTT Broker**: Central message routing hub using Aedes
- **Data Publisher**: Reads CSV files and publishes to MQTT topics
- **Data Processor**: Subscribes to topics, processes data, stores in SQLite
- **Web Dashboard**: Express.js server with Socket.IO for real-time updates
- **Frontend**: HTML/CSS/JavaScript with Chart.js for data visualization

## 📊 Features

### Real-time Monitoring
- Live data streaming via MQTT
- WebSocket-based real-time updates
- Separate MQTT topics for each reservoir

### Data Analytics
- Statistical analysis (min, max, average elevations)
- Time-series charting with Chart.js
- Historical data comparison
- Date range filtering

### Web Dashboard
- Responsive design for all devices
- Interactive charts and graphs
- Reservoir overview and comparison views
- Real-time data updates

## 🔧 Configuration

### Environment Variables
Create a `.env` file in the `reservoir-monitoring` directory:
```env
PORT=3000
MQTT_PORT=1883
DB_PATH=./data/reservoir_data.db
```

### MQTT Topics
- `reservoirs/<reservoir_name>/data`: Reservoir-specific data
- `reservoirs/config`: Configuration information

## 📈 Usage Examples

### Viewing Reservoir Data
1. Start all system components
2. Open the web dashboard
3. Select reservoirs to compare
4. Choose date ranges for analysis
5. View statistical summaries and charts

### Adding New Data
1. Place new CSV files in the root directory
2. Restart the publisher service
3. Data will automatically be processed and available

## 🛠️ Development

### Project Structure Details
```
reservoir-monitoring/
├── mqtt/
│   └── broker.js           # MQTT broker implementation
├── publisher/
│   ├── publisher.js        # CSV data publisher
│   └── utils.js           # Utility functions
├── processor/
│   ├── processor.js        # Data processing engine
│   ├── database.js         # Database operations
│   └── database-debug.js   # Debug utilities
├── dashboard/
│   ├── public/             # Static web assets
│   │   ├── css/styles.css  # Dashboard styling
│   │   ├── js/
│   │   │   ├── charts.js   # Chart.js configurations
│   │   │   └── dashboard.js # Frontend logic
│   │   └── index.html      # Main dashboard page
│   └── server.js           # Express.js API server
└── data/                   # SQLite database files
```

### Available Scripts
- `npm run start:broker`: Start MQTT broker
- `npm run start:publisher`: Start data publisher
- `npm run start:processor`: Start data processor
- `npm run start:dashboard`: Start web dashboard

## 🔍 Troubleshooting

### Common Issues

1. **Port conflicts**: Ensure ports 3000 and 1883 are available
2. **Database errors**: Check file permissions for the data directory
3. **MQTT connection issues**: Verify broker is running before other services
4. **CSV parsing errors**: Ensure CSV files follow the expected format

### Debug Mode
Run the database debug utility:
```bash
node processor/database-debug.js
```

## 📚 Dependencies

### Core Dependencies
- **aedes**: MQTT broker implementation
- **express**: Web server framework
- **socket.io**: Real-time communication
- **sqlite3**: Database engine
- **chart.js**: Data visualization
- **csv-parser**: CSV file processing
- **mqtt**: MQTT client library

### Development Dependencies
- **chokidar**: File watching for development
- **fs-extra**: Enhanced file system operations
- **moment**: Date/time manipulation

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

For issues and questions:
1. Check the troubleshooting section
2. Review the detailed README in `ReservoirCodeAndDataSource/reservoir-monitoring/`
3. Open an issue in the repository

## 🎯 Future Enhancements

- Additional data sources (API integrations)
- Advanced analytics and machine learning
- Mobile application
- Alert system for critical levels
- Data export functionality
- User authentication and roles

---

**Built with ❤️ for reservoir monitoring and water resource management**
