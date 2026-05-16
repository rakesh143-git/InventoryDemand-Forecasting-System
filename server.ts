import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import db, { initDb } from "./database.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JWT_SECRET = process.env.JWT_SECRET || "zepto-inventory-secret-123";

import nodemailer from "nodemailer";
import { Parser } from 'json2csv';

import { GoogleGenAI } from "@google/genai";

// ... (existing imports)

const smtpHost = process.env.SMTP_HOST || "smtp.ethereal.email";
// Safeguard against unintentional email-as-host configuration
const validSmtpHost = (smtpHost.includes('@') || !smtpHost.includes('.')) ? "smtp.ethereal.email" : smtpHost;

const transporter = nodemailer.createTransport({
  host: validSmtpHost,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER || "ethereal.user@ethereal.email",
    pass: process.env.SMTP_PASS || "ethereal.pass",
  },
});

if (validSmtpHost !== smtpHost) {
  console.warn(`[WARN] Invalid SMTP_HOST detected ("${smtpHost}"). Falling back to "smtp.ethereal.email". Please check your environment variables.`);
}

// Helper for Email
async function sendAlertEmail(to: string, subject: string, text: string) {
  try {
    const info = await transporter.sendMail({
      from: '"Inventory Matrix Alert" <alerts@inventory.matrix>',
      to,
      subject,
      text,
      html: `
        <div style="font-family: sans-serif; padding: 25px; border: 1px solid #e5e7eb; border-radius: 16px; max-width: 600px; background-color: #ffffff;">
          <div style="margin-bottom: 20px;">
            <span style="background-color: #6366f1; color: white; padding: 4px 12px; rounded: 6px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em;">Matrix System Alert</span>
          </div>
          <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 20px; font-weight: 800;">Inventory Threshold Breach</h2>
          <p style="font-size: 15px; line-height: 1.6; color: #4b5563; margin: 0 0 24px 0;">${text}</p>
          <div style="padding: 15px; background-color: #f9fafb; border-radius: 12px; border-left: 4px solid #6366f1;">
             <p style="margin: 0; font-size: 12px; color: #6b7280; font-weight: 600;">ACTION REQUIRED: Please verify stock levels and initiate procurement if necessary.</p>
          </div>
          <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 25px 0;" />
          <p style="font-size: 11px; color: #9ca3af; margin: 0;">This is an automated operational signal. Do not reply directly to this message.</p>
          <p style="font-size: 11px; color: #9ca3af; margin: 4px 0 0 0;">&copy; 2026 Inventory Matrix v4.2 PRO</p>
        </div>
      `,
    });
    console.log(`[EMAIL] SENT -> ID: ${info.messageId} | Target: ${to}`);
  } catch (error) {
    console.error(`[EMAIL ERROR] FAILED -> Target: ${to} | Error:`, error);
  }
}

// Background Check
function checkStockAlerts() {
  const query = `
    SELECT i.*, p.name as product_name, l.name as location_name, p.reorder_point, p.safety_stock
    FROM inventory i 
    JOIN products p ON i.product_id = p.id
    JOIN locations l ON i.location_id = l.id
    WHERE i.quantity < (p.reorder_point + p.safety_stock)
  `;
  const items = db.prepare(query).all();
  items.forEach((item: any) => {
    // 1. Check for specific Reorder Point Breach
    if (item.quantity < item.reorder_point) {
      const existsReorder = db.prepare("SELECT id FROM alerts WHERE product_id = ? AND location_id = ? AND type = 'reorder_point_alert' AND created_at > datetime('now', '-1 hour')").get(item.product_id, item.location_id);
      if (!existsReorder) {
        db.prepare("INSERT INTO alerts (product_id, location_id, type, message) VALUES (?, ?, 'reorder_point_alert', ?)")
          .run(item.product_id, item.location_id, `Procurement Trigger: ${item.product_name} at ${item.location_name} has fallen below Reorder Point (${item.reorder_point}).`);
        
        const recipient = process.env.ALERT_RECIPIENT_PROCUREMENT || "procurement@inventory.com";
        sendAlertEmail(recipient, "REORDER REQUIRED", `${item.product_name} at ${item.location_name} has breached the Reorder Point (${item.reorder_point} units). Current stock: ${item.quantity}.`);
      }
    }

    // 2. Existing Buffer/Low Stock Breach
    const existsLow = db.prepare("SELECT id FROM alerts WHERE product_id = ? AND location_id = ? AND type = 'low_stock' AND created_at > datetime('now', '-1 hour')").get(item.product_id, item.location_id);
    if (!existsLow) {
      db.prepare("INSERT INTO alerts (product_id, location_id, type, message) VALUES (?, ?, 'low_stock', ?)")
        .run(item.product_id, item.location_id, `Alert: ${item.product_name} at ${item.location_name} is below buffer stock!`);
      
      const recipient = process.env.ALERT_RECIPIENT_MANAGER || "manager@inventory.com";
      sendAlertEmail(recipient, "CRITICAL INVENTORY ALERT", `${item.product_name} at ${item.location_name} is critically low (below safety stock buffer). Current level: ${item.quantity}. Threshold: ${item.safety_stock}.`);
    }
  });
}

setInterval(checkStockAlerts, 30000); // More frequent for "real-time" feel

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  initDb();

  // Migrations
  try {
    db.prepare("ALTER TABLE products ADD COLUMN image_url TEXT").run();
  } catch (e) {}
  try {
    db.prepare("ALTER TABLE locations ADD COLUMN address TEXT").run();
  } catch (e) {}

  // Export: Inventory CSV
  app.get("/api/export/inventory", (req, res) => {
    try {
      const query = `
        SELECT i.id, p.sku, p.name as product_name, l.name as location_name, i.quantity, i.last_updated
        FROM inventory i
        JOIN products p ON i.product_id = p.id
        JOIN locations l ON i.location_id = l.id
      `;
      const data = db.prepare(query).all();
      const fields = ['id', 'sku', 'product_name', 'location_name', 'quantity', 'last_updated'];
      const parser = new Parser({ fields });
      const csv = parser.parse(data);
      res.header('Content-Type', 'text/csv');
      res.attachment('inventory_export.csv');
      res.send(csv);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Export: Products CSV
  app.get("/api/export/products", (req, res) => {
    try {
      const data = db.prepare("SELECT id, sku, name, category, price, reorder_point, safety_stock FROM products").all();
      const fields = ['id', 'sku', 'name', 'category', 'price', 'reorder_point', 'safety_stock'];
      const parser = new Parser({ fields });
      const csv = parser.parse(data);
      res.header('Content-Type', 'text/csv');
      res.attachment('products_export.csv');
      res.send(csv);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- API ROUTES ---

  app.get("/api/locations", (req, res) => {
    try {
       const rows = db.prepare("SELECT * FROM locations").all();
       res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/locations/add", (req, res) => {
    const { name, city, address } = req.body;
    try {
      const info = db.prepare("INSERT INTO locations (name, city, address) VALUES (?, ?, ?)")
        .run(name, city, address);
      const locationId = info.lastInsertRowid;

      // Initialize inventory for all existing products
      const products = db.prepare("SELECT id FROM products").all();
      const insertInv = db.prepare("INSERT INTO inventory (product_id, location_id, quantity) VALUES (?, ?, ?)");
      products.forEach((p: any) => {
        insertInv.run(p.id, locationId, 0);
      });

      res.json({ success: true, id: locationId });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/locations/:id", (req, res) => {
    const { id } = req.params;
    try {
      // Check if it's the last location or if we should block deletion if there's inventory?
      // For now, simple cascade delete
      db.prepare("DELETE FROM locations WHERE id = ?").run(id);
      db.prepare("DELETE FROM inventory WHERE location_id = ?").run(id);
      db.prepare("DELETE FROM demand_history WHERE location_id = ?").run(id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/products/:id", (req, res) => {
    const { id } = req.params;
    try {
      db.prepare("DELETE FROM products WHERE id = ?").run(id);
      db.prepare("DELETE FROM inventory WHERE product_id = ?").run(id);
      db.prepare("DELETE FROM demand_history WHERE product_id = ?").run(id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/products/update-params", (req, res) => {
    const { id, reorder_point, safety_stock } = req.body;
    try {
      db.prepare("UPDATE products SET reorder_point = ?, safety_stock = ? WHERE id = ?")
        .run(reorder_point, safety_stock, id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/products/bulk-import", (req, res) => {
    const { items } = req.body; // Array of { sku, name, category, image_url, price, reorder_point, safety_stock, locationId, quantity }
    try {
      const insertProduct = db.prepare("INSERT INTO products (sku, name, category, image_url, price, reorder_point, safety_stock) VALUES (?, ?, ?, ?, ?, ?, ?)");
      const insertInventory = db.prepare("INSERT INTO inventory (product_id, location_id, quantity) VALUES (?, ?, ?)");
      const getProductBySku = db.prepare("SELECT id FROM products WHERE sku = ?");

      const transaction = db.transaction((data) => {
        for (const item of data) {
          let productId;
          const existing = getProductBySku.get(item.sku);
          if (existing) {
            productId = existing.id;
          } else {
            const info = insertProduct.run(item.sku, item.name, item.category, item.image_url || null, item.price || 0, item.reorder_point || 10, item.safety_stock || 5);
            productId = info.lastInsertRowid;
          }

          // Check if inventory entry exists for this location, if not insert, else update
          const invExists = db.prepare("SELECT id FROM inventory WHERE product_id = ? AND location_id = ?").get(productId, item.locationId);
          if (invExists) {
            db.prepare("UPDATE inventory SET quantity = quantity + ? WHERE id = ?").run(item.quantity || 0, invExists.id);
          } else {
            insertInventory.run(productId, item.locationId, item.quantity || 0);
          }
        }
      });

      transaction(items);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/products/add", (req, res) => {
    const { sku, name, category, image_url, price, reorder_point, safety_stock } = req.body;
    try {
      const info = db.prepare("INSERT INTO products (sku, name, category, image_url, price, reorder_point, safety_stock) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(sku, name, category, image_url || null, price, reorder_point || 20, safety_stock || 10);
      const productId = info.lastInsertRowid;

      // Initialize inventory for all locations
      const locations = db.prepare("SELECT id FROM locations").all();
      const insertInv = db.prepare("INSERT INTO inventory (product_id, location_id, quantity) VALUES (?, ?, ?)");
      locations.forEach((l: any) => {
        insertInv.run(productId, l.id, 0);
      });

      res.json({ success: true, id: productId });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/inventory/set", (req, res) => {
    const { product_id, location_id, quantity } = req.body;
    try {
      db.prepare("UPDATE inventory SET quantity = ?, last_updated = CURRENT_TIMESTAMP WHERE product_id = ? AND location_id = ?")
        .run(quantity, product_id, location_id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/inventory/update", (req, res) => {
    const { product_id, location_id, quantity } = req.body;
    try {
      db.prepare("UPDATE inventory SET quantity = ?, last_updated = CURRENT_TIMESTAMP WHERE product_id = ? AND location_id = ?")
        .run(quantity, product_id, location_id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/alerts/clear", (req, res) => {
    const { id } = req.body;
    try {
      db.prepare("UPDATE alerts SET status = 'read' WHERE id = ?").run(id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Login
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    try {
      const user: any = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
      if (!user) return res.status(404).json({ error: "User not found" });

      const valid = bcrypt.compareSync(password, user.password);
      if (!valid) return res.status(401).json({ error: "Invalid password" });

      const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET);
      res.json({ token, user: { id: user.id, username: user.username, role: user.role, email: user.email } });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Register
  app.post("/api/register", (req, res) => {
    const { username, password, email, role } = req.body;
    try {
      const hashed = bcrypt.hashSync(password, 10);
      const info = db.prepare("INSERT INTO users (username, password, email, role) VALUES (?, ?, ?, ?)").run(username, hashed, email, role || 'staff');
      res.json({ success: true, id: info.lastInsertRowid });
    } catch (err: any) {
      res.status(500).json({ error: "User already exists or DB Error" });
    }
  });

  // Products: Get All
  app.get("/api/products", (req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM products").all();
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Inventory: Get with Details
  app.get("/api/inventory", (req, res) => {
    try {
      const query = `
        SELECT i.*, p.name as product_name, p.sku, p.category, p.image_url, l.name as location_name, p.min_stock, p.reorder_point, p.safety_stock
        FROM inventory i
        JOIN products p ON i.product_id = p.id
        JOIN locations l ON i.location_id = l.id
      `;
      const rows = db.prepare(query).all();
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Analytics: Get History
  app.get("/api/demand-history", (req, res) => {
    const { product_id, location_id } = req.query;
    try {
      let query = "SELECT * FROM demand_history";
      const params = [];
      if (product_id && location_id) {
        query += " WHERE product_id = ? AND location_id = ? ORDER BY date DESC LIMIT 30";
        params.push(product_id, location_id);
        const rows = db.prepare(query).all(...params);
        res.json(rows);
      } else {
        query += " ORDER BY date DESC LIMIT 500";
        const rows = db.prepare(query).all();
        res.json(rows);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Alerts: Get Unread
  app.get("/api/alerts", (req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM alerts WHERE status = 'unread' ORDER BY created_at DESC").all();
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Chat: Save Message
  app.post("/api/chat/save", (req, res) => {
    const { role, text, user_id } = req.body;
    try {
      db.prepare("INSERT INTO chat_messages (role, text, user_id) VALUES (?, ?, ?)")
        .run(role, text, user_id || null);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Chat: Get History
  app.get("/api/chat/history", (req, res) => {
    const { user_id } = req.query;
    try {
      let query = "SELECT role, text FROM chat_messages";
      const params = [];
      if (user_id) {
        query += " WHERE user_id = ?";
        params.push(user_id);
      }
      query += " ORDER BY created_at ASC";
      const rows = db.prepare(query).all(...params);
      res.json(rows);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Chat: Clear History
  app.post("/api/chat/clear", (req, res) => {
    const { user_id } = req.body;
    try {
      if (user_id) {
        db.prepare("DELETE FROM chat_messages WHERE user_id = ?").run(user_id);
      } else {
        db.prepare("DELETE FROM chat_messages WHERE user_id IS NULL").run();
      }
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- VITE MIDDLEWARE ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
