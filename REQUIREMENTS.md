# Project Requirements: Inventory Matrix

## 1. Functional Requirements

### 1.1 Inventory Management
- Track stock quantity for each product at each location.
- Support for "Safety Stock", "Reorder Point", and "Min Stock" thresholds.
- Direct quantity editing in the management interface.
- Automatic recording of `last_updated` timestamps for all stock changes.

### 1.2 Product Catalog
- Maintain a product database with SKU, Name, Category, Price, and Image URL.
- Differentiate between perishable (EXP) and non-perishable (WRNTY) items based on category.

### 1.3 Hub & Location Management
- Multi-location support (Hubs, Dark Stores, Distribution Centers).
- Manager details for each location.

### 1.4 Smart Operations (AI)
- AI-driven analysis of stock levels and demand trends.
- Natural language query interface for inventory questions.
- Automated reorder alerts via email simulation and system notifications.

### 1.5 Analytics & Reporting
- Visual demand history charts using Recharts.
- Demand forecasting based on historical trends.
- Export inventory and product data to CSV.

## 2. Technical Requirements

### 2.1 Performance
- Real-time stock status updates.
- Fast filtering and searching in the product catalog and inventory lists.

### 2.2 Security & Data Integrity
- JWT-based authentication for system access.
- Role-based access control (Admin vs Staff).
- Backend validation of stock updates.

### 2.3 User Interface
- Mobile-responsive design using Tailwind CSS.
- Distinct visual cues for critical inventory states (Red/Amber/Green).
- Polished, professional dashboard aesthetic.
