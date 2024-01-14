# Reservoir Monitoring System

An MQTT-based architecture for processing and visualizing reservoir data from CSV files.

## Architecture Overview

The system follows a publish-subscribe pattern using MQTT for message exchange:

- **MQTT Broker**: Central hub for message routing
- **Data Publisher**: Reads CSV files and publishes to MQTT topics by reservoir
- **Data Processor**: Subscribes to topics, processes data, and stores in database
- **Web Dashboard**: Visualizes data with min/max/avg statistics and charts

![Architecture Diagram](architecture-diagram.png)

## Features

- Separate MQTT topics for each reservoir
- Real-time data processing and visualization
- Historical data analysis and charting
- Statistical analytics (min, max, average elevation)
- Responsive web dashboard
- Data filtering by date range

## Prerequisites

- Node.js (v14+)
- npm (v6+)

## Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd reservoir-monitoring
```

2. Install dependencies:

```bash
npm install
```

3. Configure environment settings in `.env` file (if needed)

## Usage

### Running the Components

1. Start the MQTT broker:

```bash
npm run start:broker
```

2. Start the data processor:

```bash
npm run start:processor
```

3. Start the publisher to load CSV data:

```bash
npm run start:publisher
```

4. Start the web dashboard:

```bash
npm run start:dashboard
```

5. Access the dashboard at http://localhost:3000

### CSV Data Format

The system expects CSV files with the following format:

```
"DATE","RES ELE FEET",""
"MM/DD/YYYY","1234.56",""
```

- `DATE`: Date in MM/DD/YYYY format
- `RES ELE FEET`: Reservoir elevation in feet

CSV files should be placed in the root directory with reservoir names as filenames (e.g., `SHASTA_DAM.csv`).

## MQTT Topics

The system uses the following MQTT topics:

- `reservoirs/<reservoir_name>/data`: Reservoir-specific data
- `reservoirs/config`: Configuration information about available reservoirs

## Dashboard

The web dashboard provides:

- Overview of all reservoirs
- Statistical analysis (min, max, average elevations)
- Time-series charts
- Comparative analysis between reservoirs
- Data filtering by date range

## Development

### Project Structure

```
reservoir-monitoring/
├── mqtt/                # MQTT broker
├── publisher/           # Data publisher
├── processor/           # Data processor and storage
├── dashboard/           # Web dashboard
│   ├── public/          # Static web assets
│   └── server.js        # API server
├── data/                # Database and storage
└── package.json         # Project configuration
```

## License

This project is licensed under the MIT License. 