import { createObjectCsvWriter } from 'csv-writer';
import path from 'path';
import { fileURLToPath } from 'url';
import db, { initDb } from '../database.js';
import { format, addDays, isWeekend, getMonth } from 'date-fns';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRODUCTS_TEMPLATE = [
  { category: 'Dairy & Eggs', items: ['Organic Milk 1L', 'Greek Yogurt 500g', 'Cheddar Cheese 200g', 'Free Range Eggs (12pk)', 'Almond Milk 1L', 'Butter 500g', 'Cream Cheese 250g', 'Whey Protein 1kg', 'Soy Milk 1L', 'Cottage Cheese 200g'] },
  { category: 'Bakery & Snacks', items: ['Whole Wheat Bread', 'Croissants (4pk)', 'Chocolate Chip Cookies', 'Potato Chips Classic', 'Trail Mix 500g', 'Multigrain Crackers', 'Baguette', 'Oatmeal Raisin Cookies', 'Quinoa Chips', 'Granola Bars (6pk)'] },
  { category: 'Groceries', items: ['Basmati Rice 5kg', 'Pink Salt 1kg', 'Extra Virgin Olive Oil', 'Red Lentils 1kg', 'Pasta Penne 500g', 'Tomato Puree', 'Quinoa 1kg', 'Honey Organic 500g', 'Canned Chickpeas', 'Spaghetti 500g'] },
  { category: 'Fresh Produce', items: ['Hass Avocado (2pk)', 'Baby Spinach 250g', 'Blueberries 125g', 'Bell Peppers Trio', 'Sweet Potatoes 1kg', 'Cherry Tomatoes', 'Kiwi (3pk)', 'Broccoli Florets', 'Pomegranate Arils', 'Asparagus 250g'] },
  { category: 'Beverages', items: ['Cold Brew Coffee 500ml', 'Sparkling Water 1L', 'Matcha Powder 50g', 'Coconut Water 1L', 'Earl Grey Tea (50pk)', 'Cold Pressed Orange Juice', 'Kombucha Ginger', 'Apple Cider 1L', 'Iced Tea Mix', 'Energy Drink Zero'] },
  { category: 'Personal Care', items: ['Charcoal Face Wash', 'Bamboo Toothbrush', 'Argon Oil Shampoo', 'Mineral Sunscreen SPF50', 'Eucalyptus Body Wash', 'Hand Sanitizer 500ml', 'Hydrating Moisturizer', 'Aloe Vera Gel', 'Dental Floss Silk', 'Conditioner 250ml'] },
  { category: 'Home Essentials', items: ['Recycled Paper Towels', 'Eco Dish Soap', 'Lavender Floor Cleaner', 'Glass Cleaner Spray', 'Soy Wax Candle', 'Microfiber Cloths', 'Trash Bags (30pk)', 'Room Freshener Citrus', 'Laundry Pods (20pk)', 'Fabric Softener'] },
  { category: 'Electronics', items: ['USB-C Fast Charger', 'Bluetooth Earbuds', 'Wireless Mouse', 'Laptop Stand', 'HDMI Cable 2m', 'Portable Power Bank', 'Screen Protector', 'LED Desk Lamp', 'Stylus Pen', 'USB Hub 4-Port'] },
  { category: 'Fitness', items: ['Yoga Mat Pro', 'Resistance Bands', 'Foam Roller', 'Stainless Steel Bottle', 'Jump Rope', 'Hand Grip Strengthener', 'Gym Towel', 'Massage Ball', 'Exercise Ball', 'Shaker Bottle'] },
  { category: 'Stationery', items: ['Hardcover Notebook', 'Gel Pen Set (12pk)', 'Sticky Notes Pack', 'Desk Organizer', 'Highlighter Pastel Set', 'Dotted Journal', 'Metal Paper Clips', 'Stapler & Pins', 'Writing Pad A4', 'File Folder Set'] },
  { category: 'Pet Care', items: ['Organic Dog Food', 'Cat Nip Treats', 'Silica Litter 5kg', 'Pet Shampoo', 'Chew Toys Pack', 'Bird Seed Mix', 'Fish Flakes', 'Pet Grooming Brush', 'Collar & Leash Set', 'Portable Pet Bowl'] }
];

// Generate 220 items by adding variations/brands to the templates
const PRODUCTS: {name: string, category: string, price: number, isStaple: boolean}[] = [];
PRODUCTS_TEMPLATE.forEach(cat => {
  cat.items.forEach(item => {
    // Add "Premium" and "Value" versions for each template item
    PRODUCTS.push({
      name: `Premium ${item}`,
      category: cat.category,
      price: Math.floor(Math.random() * 500) + 300,
      isStaple: Math.random() < 0.3
    });
    PRODUCTS.push({
      name: `Value ${item}`,
      category: cat.category,
      price: Math.floor(Math.random() * 100) + 30,
      isStaple: Math.random() < 0.4
    });
  });
});

const BENGALURU_AREAS = [
  'Indiranagar', 'Koramangala', 'Whitefield', 'HSR Layout', 'Jayanagar',
  'JP Nagar', 'BTM Layout', 'Malleshwaram', 'Hebbal', 'Yelahanka',
  'Rajajinagar', 'Basavanagudi', 'Electronic City', 'Marathahalli', 'Sarjapur Road',
  'Bannerghatta Road', 'Ulsoor', 'Frazer Town', 'Banaswadi', 'Kammanahalli',
  'Kalyan Nagar', 'RT Nagar', 'Sadashivnagar', 'Vasanth Nagar', 'Richmond Town',
  'Lavelle Road', 'MG Road', 'Brigade Road', 'Domlur', 'CV Raman Nagar',
  'Kaggadasapura', 'Mahadevapura', 'Bellandur', 'Kasavanahalli', 'Devanahalli',
  'Yeshwanthpur', 'Peenya', 'Kengeri', 'RR Nagar', 'Banashankari'
];

const LOCATIONS = BENGALURU_AREAS.map((area, i) => ({
  name: `${area.toUpperCase()} Hub`,
  city: 'Bengaluru',
  manager_name: ['Arjun Sharma', 'Priya Rao', 'Suresh Kumar', 'Anjali Gupta', 'Vikram Singh'][i % 5],
  manager_contact: `+91 9886${Math.floor(100000 + Math.random() * 900000)}`,
  manager_details: `Senior Logistics Lead with ${5 + (i % 5)} years experience in ${area} grid management.`
}));

const generateData = async () => {
  db.exec('DROP TABLE IF EXISTS demand_history; DROP TABLE IF EXISTS inventory; DROP TABLE IF EXISTS alerts; DROP TABLE IF EXISTS products; DROP TABLE IF EXISTS locations;');
  initDb();
  
  console.log(`Generating expanded synthetic dataset (220 products, ${LOCATIONS.length} locations)...`);

  // 1. Insert Products
  const productIds: number[] = [];
  const productIdMap: Record<number, any> = {};
  const insertProduct = db.prepare('INSERT INTO products (sku, name, category, price, min_stock, reorder_point, safety_stock, eoq) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    const sku = `SKU-${p.category.slice(0,3).toUpperCase()}-${1000 + i}`;
    
    // Varied stock parameters
    const baseMin = p.isStaple ? 30 : 10;
    const min_stock = baseMin + Math.floor(Math.random() * 20);
    const safety_stock = Math.floor(min_stock * 0.3) + 5;
    const reorder_point = min_stock + safety_stock + Math.floor(Math.random() * 10);
    const eoq = Math.max(reorder_point * 2, 50 + Math.floor(Math.random() * 100));

    const info = insertProduct.run(sku, p.name, p.category, p.price, min_stock, reorder_point, safety_stock, eoq);
    const id = info.lastInsertRowid as number;
    productIds.push(id);
    productIdMap[id] = { ...p, min_stock, reorder_point, safety_stock, eoq };
  }

  // 2. Insert Locations
  const locationIds: number[] = [];
  const insertLocation = db.prepare('INSERT INTO locations (name, city, manager_name, manager_contact, manager_details) VALUES (?, ?, ?, ?, ?)');
  for (const l of LOCATIONS) {
    const info = insertLocation.run(l.name, l.city, l.manager_name, l.manager_contact, l.manager_details);
    locationIds.push(info.lastInsertRowid as number);
  }

  // 3. Generate Daily Demand History (1 Year for performance at scale)
  const startDate = new Date(2023, 0, 1);
  const totalDays = 365;
  const csvData = [];

  const insertDemand = db.prepare(`INSERT INTO demand_history (date, product_id, location_id, demand, price_at_time, is_promotion, reason_for_hike) 
                VALUES (?, ?, ?, ?, ?, ?, ?)`);

  // Map to store which products are in which hubs
  const hubInventoryMap: Record<number, number[]> = {};
  locationIds.forEach(lid => {
    hubInventoryMap[lid] = productIds.filter(pid => {
      const p = productIdMap[pid];
      // Staples have 90% chance, others 30%
      return p.isStaple ? Math.random() < 0.9 : Math.random() < 0.3;
    });
    // Ensure every hub has at least some products
    if (hubInventoryMap[lid].length === 0) {
      hubInventoryMap[lid] = productIds.slice(0, 10);
    }
  });

  // Using a transaction for speed
  const trans = db.transaction((days: number) => {
    for (let d = 0; d < days; d++) {
      const currentDate = addDays(startDate, d);
      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const month = getMonth(currentDate);

      for (const locationId of locationIds) {
        const assignedProducts = hubInventoryMap[locationId];
        for (const productId of assignedProducts) {
          const product = productIdMap[productId];
          
          let demand = Math.floor(Math.random() * 20) + 5;
          if (isWeekend(currentDate)) demand = Math.ceil(demand * 1.5);
          if (month >= 9 && month <= 11) demand = Math.ceil(demand * 1.3);

          const isPromotion = Math.random() < 0.05 ? 1 : 0;
          if (isPromotion) demand = Math.ceil(demand * 1.8);

          demand += Math.floor(Math.random() * 5) - 2;
          if (demand < 0) demand = 0;

          const reason = isPromotion ? 'Promotion Campaign' : (isWeekend(currentDate) ? 'Weekend Surge' : (month >= 9 ? 'Festive Season' : 'Organic Growth'));

          csvData.push({
            date: dateStr,
            product_id: productId,
            location_id: locationId,
            demand: demand,
            price: product.price,
            is_promotion: isPromotion,
            reason: reason
          });

          insertDemand.run(dateStr, productId, locationId, demand, product.price, isPromotion, reason);
        }
      }
      if (d % 100 === 0) console.log(`Simulated ${d} days...`);
    }
  });

  trans(totalDays);

  // Initial Inventory Setup
  const PERISHABLE_CATEGORIES = ['Dairy & Eggs', 'Bakery & Snacks', 'Groceries', 'Fresh Produce', 'Beverages', 'Pet Care', 'Personal Care'];
  const insertInv = db.prepare('INSERT INTO inventory (product_id, location_id, quantity, expiry_date) VALUES (?, ?, ?, ?)');
  for (const locationId of locationIds) {
    const assignedProducts = hubInventoryMap[locationId];
    for (const productId of assignedProducts) {
      const product = productIdMap[productId];
      const isPerishable = PERISHABLE_CATEGORIES.includes(product.category);
      
      let expiryDate = null;
      if (isPerishable) {
        // Expiry in 30-330 days
        const daysToExpiry = Math.floor(Math.random() * 300) + 30;
        expiryDate = format(addDays(new Date(), daysToExpiry), 'yyyy-MM-dd');
      } else {
        // Warranty in 1-3 years
        const daysToWarranty = Math.floor(Math.random() * 730) + 365;
        expiryDate = format(addDays(new Date(), daysToWarranty), 'yyyy-MM-dd');
      }
      
      insertInv.run(productId, locationId, Math.floor(Math.random() * 50) + 5, expiryDate);
    }
  }

  // Save to CSV
  const csvWriter = createObjectCsvWriter({
    path: path.resolve(__dirname, '../sample_inventory_data.csv'),
    header: [
      { id: 'date', title: 'Date' },
      { id: 'product_id', title: 'Product_ID' },
      { id: 'location_id', title: 'Location_ID' },
      { id: 'demand', title: 'Demand' },
      { id: 'price', title: 'Price' },
      { id: 'is_promotion', title: 'Promotion' },
      { id: 'reason', title: 'Growth_Reason' }
    ]
  });

  await csvWriter.writeRecords(csvData);
  console.log('Dataset generation complete. Saved to database and sample_inventory_data.csv');
};

generateData().catch(console.error);

