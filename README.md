# Inventory Matrix PRO v4.2

A specialized inventory management and demand forecasting system designed for high-velocity retail and hub-based distribution.

## Features

- **Dynamic Inventory Matrix**: Real-time tracking of stock levels across multiple hub locations.
- **Visual Stock Health Indicators**: 
  - **Healthy (Green)**: Stock level is well above safety buffer.
  - **Low Stock (Yellow)**: Stock level has dipped below reorder point.
  - **Critical (Red)**: Stock level is near zero or below 40% of safety buffer.
- **Perishable & Warranty Tracking**: 
  - Automatically identifies perishable items (Dairy, Bakery, Produce, etc.) and tracks Expiry Dates.
  - Tracks Warranty Dates for electronics and non-perishable goods.
- **Demand Forecasting**: Uses historical demand patterns to predict future stock needs.
- **Smart Operations Assistant**: Integrated AI (powered by Gemini) for operational analysis and inventory optimization suggestions.
- **Direct Stock Management**: Quick-edit quantities directly from the inventory table with automatic audit timestamps.
- **Hub Analytics**: Drill-down analysis of specific hub performance and stock distribution.
- **Export Capabilities**: CSV exports for products and inventory data for external auditing.

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons, Recharts, Framer Motion.
- **Backend**: Node.js, Express.
- **Database**: SQLite (better-sqlite3) for low-latency, reliable storage.
- **AI**: Google Gemini API for intelligent inventory insights.

## Project Structure

- `src/`: React frontend source code.
- `server.ts`: Express API server and Vite middleware integration.
- `database.ts`: SQLite schema and connection initialization.
- `scripts/generate_data.ts`: Synthetic data generation script for simulating demand and initial stock.

## Getting Started

1. Set up environment variables in `.env`.
2. Run `npm install` to install dependencies.
3. Run `npm run dev` to start the development server.
4. The application will be available on `http://localhost:3000`.
