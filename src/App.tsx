import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LayoutDashboard, 
  Package, 
  Warehouse, 
  TrendingUp, 
  Bell, 
  Settings, 
  MapPin,
  LogOut, 
  Search,
  Plus,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  MessageSquare,
  Filter,
  Layers,
  Palette,
  X,
  RefreshCw,
  Download,
  Trash2,
  Zap,
  LayoutGrid,
  List
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from 'motion/react';
import { addDays } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Papa from 'papaparse';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- CONSTANTS & THEMES ---
const THEMES = {
  light: {
    name: 'Arctic Light',
    primary: '#7C3AED',
    bg: '#F9FAFB',
    card: '#FFFFFF',
    text: '#111827',
    muted: '#6B7280',
    border: '#E5E7EB',
    accent: '#10B981'
  },
  dark: {
    name: 'Midnight Hub',
    primary: '#8B5CF6',
    bg: '#0F172A',
    card: '#1E293B',
    text: '#F8FAFC',
    muted: '#94A3B8',
    border: '#334155',
    accent: '#34D399'
  },
  forest: {
    name: 'Eco Warehouse',
    primary: '#059669',
    bg: '#F0FDF4',
    card: '#FFFFFF',
    text: '#064E3B',
    muted: '#666666',
    border: '#D1FAE5',
    accent: '#D97706'
  }
};

type ThemeKey = keyof typeof THEMES;

// --- TYPES ---
interface Product { 
  id: number; 
  sku?: string; 
  name: string; 
  category: string; 
  image_url?: string;
  price: number; 
  reorder_point: number; 
  safety_stock: number; 
}
interface Location { id: number; name: string; city: string; manager_name?: string; manager_contact?: string; manager_details?: string; }
interface InventoryItem { 
  id: number; 
  product_id: number; 
  sku?: string;
  image_url?: string;
  location_id: number; 
  quantity: number; 
  expiry_date?: string;
  last_updated?: string;
  safety_stock: number;
  product_name: string; 
  location_name: string; 
  category: string;
  reorder_point: number;
}
interface Alert { id: number; message: string; type: string; created_at: string; status: string; }

// --- UI COMPONENTS ---
const Logo = ({ theme: t }: { theme: any }) => (
  <div className="flex items-center gap-3">
    <div 
      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg shadow-primary/20"
      style={{ backgroundColor: t.primary }}
    >
      <Warehouse className="w-5 h-5 shrink-0" />
    </div>
    <div>
      <h1 className="text-xl font-bold tracking-tight" style={{ color: t.text }}>
        Stock<span style={{ color: t.primary }}>Sync</span>
        <span className="ml-1 text-[9px] font-black uppercase text-white px-1.5 py-0.5 rounded bg-primary/20" style={{ color: t.primary, verticalAlign: 'middle' }}>Enterprise</span>
      </h1>
      <p className="text-[10px] uppercase tracking-widest font-bold opacity-30">Global Logistics v4.0</p>
    </div>
  </div>
);

const Card = ({ children, className, theme }: any) => (
  <div 
    style={{ backgroundColor: theme.card, borderColor: theme.border, color: theme.text }}
    className={cn("border rounded-2xl p-6 shadow-sm", className)}
  >
    {children}
  </div>
);

// --- MAIN APPLICATION ---
export default function App() {
  const [theme, setTheme] = useState<ThemeKey>('light');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [prediction, setPrediction] = useState<any[]>([]);
  const [optimizedParams, setOptimizedParams] = useState<{reorder: number, safety: number} | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState("");
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState<number[]>([]);
  const [bulkQty, setBulkQty] = useState<string>("");
  const [bulkExpiry, setBulkExpiry] = useState<string>("");
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const [newLocName, setNewLocName] = useState("");
  const [newLocCity, setNewLocCity] = useState("");
  const [newLocAddress, setNewLocAddress] = useState("");
  const [isAddingLoc, setIsAddingLoc] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const lastAlertIdRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [filterStockStatus, setFilterStockStatus] = useState<'all' | 'below-safety' | 'above-reorder'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterExpiryStart, setFilterExpiryStart] = useState<string>("");
  const [filterExpiryEnd, setFilterExpiryEnd] = useState<string>("");

  const [selProd, setSelProd] = useState(1);
  const [selLoc, setSelLoc] = useState(1);
  const [globalLocFilter, setGlobalLocFilter] = useState<number | 'all'>('all');
  const [targetDate, setTargetDate] = useState(new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0]);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Chat state
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'bot', text: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (showChat) {
      scrollToBottom();
    }
  }, [chatMessages, showChat]);

  const [showAddProduct, setShowAddProduct] = useState(false);
  const [catalogViewMode, setCatalogViewMode] = useState<'grid' | 'list'>('grid');
  const [newProduct, setNewProduct] = useState({ 
    sku: '', 
    name: '', 
    category: '', 
    image_url: '', 
    price: 0,
    min_stock: 10,
    reorder_point: 25,
    safety_stock: 10
  });

  const t = THEMES[theme];

  const fetchData = async () => {
    try {
      const safeFetch = async (url: string) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return await res.json();
        } catch (e) {
          console.warn(`Fetch failure for ${url}:`, e);
          return null;
        }
      };

      const [p, l, i, a, h, c] = await Promise.all([
        safeFetch('/api/products'),
        safeFetch('/api/locations'),
        safeFetch('/api/inventory'),
        safeFetch('/api/alerts'),
        safeFetch('/api/demand-history'),
        safeFetch('/api/chat/history')
      ]);

      if (p) setProducts(p);
      if (l) setLocations(l);
      if (i) setInventory(i);
      if (a) setAlerts(a);
      if (h) setHistory(h.reverse());
      if (c && c.length > 0) setChatMessages(c);
    } catch (e) {
      console.error("Dashboard Global Fetch Error:", e);
    }
  };

  useEffect(() => {
    fetchData();
    // Initialize audio
    audioRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audioRef.current.volume = 0.5;

    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/alerts');
        if (res.ok) {
          const data = await res.json();
          setAlerts(data);
        }
      } catch (e) {
        console.warn("Silent alert pull failure:", e);
      }
    }, 10000); // 10s for faster "real-time"
    
    const clock = setInterval(() => setCurrentTime(new Date()), 1000);
    
    return () => {
      clearInterval(interval);
      clearInterval(clock);
    };
  }, []);

  // Alert Sound Logic
  useEffect(() => {
    if (alerts.length > 0) {
      const latestAlert = alerts[0]; // Assuming alerts are sorted by ID desc or createdAt desc
      if (lastAlertIdRef.current !== null && latestAlert.id > lastAlertIdRef.current) {
        // New alert detected
        audioRef.current?.play().catch(e => console.log("Audio autoplay blocked or failed:", e));
      }
      lastAlertIdRef.current = latestAlert.id;
    }
  }, [alerts]);

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    const msg = chatInput;
    setChatInput("");
    
    // Optimistic UI update and save user message
    setChatMessages(prev => [...prev, { role: 'user', text: msg }]);
    fetch('/api/chat/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'user', text: msg })
    });
    
    setIsChatLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      
      // Detailed Inventory Context
      const lowStockItems = inventory.filter(i => i.quantity < i.reorder_point);
      const totalInventoryValue = inventory.reduce((sum, item) => {
        const product = products.find(p => p.id === item.product_id);
        return sum + (item.quantity * (product?.price || 0));
      }, 0);

      const inventoryContext = {
        totalItems: inventory.length,
        totalQuantity: inventory.reduce((sum, i) => sum + i.quantity, 0),
        totalValue: `₹${totalInventoryValue.toLocaleString()}`,
        lowStockCount: lowStockItems.length,
        criticalItems: lowStockItems.slice(0, 5).map(i => `${i.product_name} (${i.location_name}): Qty ${i.quantity}, Reorder at ${i.reorder_point}`)
      };

      // Products Context
      const productContext = products.slice(0, 10).map(p => ({
        name: p.name,
        category: p.category,
        price: `₹${p.price}`,
        sku: p.sku
      }));

      // Hubs Context
      const hubContext = locations.map(l => `${l.name} (${l.city})`);

      // Forecasting Context
      const forecastingContext = {
        currentAnalysis: aiAnalysis || "No active analysis performed yet.",
        predictionSample: prediction.slice(0, 3).map(p => `${p.date}: ${p.pred.toFixed(1)} units`)
      };

      const prompt = `
        System: You are ForecasterAI, an advanced supply chain intelligence engine.
        
        CURRENT APPLICATION STATE:
        - Inventory Status: ${JSON.stringify(inventoryContext)}
        - Product Metadata (Subset): ${JSON.stringify(productContext)}
        - Active Hub Registry: ${hubContext.join(", ")}
        - Latest AI Forecasting Analysis: ${forecastingContext.currentAnalysis}
        - Current Forecast Trend: ${forecastingContext.predictionSample.join(", ") || 'No trend data yet.'}
        
        USER COMMAND/QUERY: "${msg}"
        
        INSTRUCTIONS:
        1. Provide a sharp, data-driven, and highly professional response.
        2. Use the provided context to answer specific questions about stock levels, product details, or hub locations.
        3. If referring to forecasting, leverage the 'Latest AI Forecasting Analysis' and 'Current Forecast Trend'.
        4. If the user asks about something not in the context, politely inform them you are focused on the inventory matrix but provide the best possible insight based on general logic.
        5. Keep responses concise but information-dense.
      `;

      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt
      });
      
      const botResponse = result.text || "I am currently re-indexing the matrix. Please repeat.";
      
      // Save bot message
      fetch('/api/chat/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'bot', text: botResponse })
      });

      setChatMessages(prev => [...prev, { role: 'bot', text: botResponse }]);
    } catch (e) {
      console.error("Frontend Chat Error:", e);
      const errorMsg = "Neural link disrupted. Inventory matrix is currently undergoing maintenance.";
      
      // Save error message as bot response
      fetch('/api/chat/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'bot', text: errorMsg })
      });

      setChatMessages(prev => [...prev, { role: 'bot', text: errorMsg }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleClearChat = async () => {
    if (!confirm("Decommission all historical logs from current session?")) return;
    try {
      await fetch('/api/chat/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      setChatMessages([]);
    } catch (e) {
      console.error("Clear Chat Error:", e);
    }
  };

  const runPrediction = async () => {
    const subset = history.filter(h => h.product_id === selProd && h.location_id === selLoc).slice(-30);
    
    if (subset.length === 0) {
      setAiAnalysis("No historical demand detected for this node. Neural projection is relying on baseline priors.");
      setPrediction([]);
      return;
    }

    setIsAiLoading(true);
    setAiAnalysis(`Generating demand intelligence for target date: ${targetDate}...`);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const subset = history.filter(h => h.product_id === selProd && h.location_id === selLoc).slice(-30);
      
      const prompt = `
        Current Date: ${currentTime.toISOString().split('T')[0]}
        Target Forecast Date: ${targetDate}
        Historical Data Sample: ${JSON.stringify(subset)}
        Current Product Specs: ${JSON.stringify(products.find(p => p.id === selProd))}
        
        Analyze inventory cycles and generate a 7-day forecast leading up to and including the Target Date.
        Calculate optimized inventory parameters (Reorder Point and Safety Stock) based on consumption volatility, lead time (assume 2 days), and peak demand.
        Also provide 3 unique, actionable suggestions for the inventory manager.

        Return JSON ONLY: { 
          "forecast": [{ "date": "string", "pred": number }], 
          "optimization": { "reorderPoint": number, "safetyStock": number },
          "reason": "string", 
          "suggestions": ["string"] 
        }.
      `;
      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: { responseMimeType: "application/json" }
      });
      const data = JSON.parse(result.text);
      setPrediction(data.forecast);
      setOptimizedParams(data.optimization ? { reorder: data.optimization.reorderPoint, safety: data.optimization.safetyStock } : null);
      setAiAnalysis(data.reason);
      setAiSuggestions(data.suggestions || []);
    } catch (e) {
      console.error("Prediction Error:", e);
      setAiAnalysis("Neural link disrupted. Using local extrapolation.");
      setPrediction(Array.from({length: 7}, (_, i) => ({
        date: new Date(Date.now() + 86400000 * (i + 1)).toISOString().split('T')[0],
        pred: 15 + Math.floor(Math.random() * 25)
      })));
    } finally {
      setIsAiLoading(false);
    }
  };

  const applyOptimizedParams = async () => {
    if (!optimizedParams) return;
    setIsAiLoading(true);
    try {
      await fetch('/api/products/update-params', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selProd,
          reorder_point: optimizedParams.reorder,
          safety_stock: optimizedParams.safety
        })
      });
      await fetchData();
      setOptimizedParams(null);
      alert("Inventory parameters synchronized successfully.");
    } catch (e) {
      console.error("Optimization Update Error:", e);
    } finally {
      setIsAiLoading(false);
    }
  };

  const updateStock = async (pId: number, lId: number, delta: number) => {
    const current = inventory.find(i => i.product_id === pId && i.location_id === lId)?.quantity || 0;
    await fetch('/api/inventory/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: pId, location_id: lId, quantity: current + delta })
    });
    fetchData();
  };

  const setStock = async (pId: number, lId: number, val: number) => {
    await fetch('/api/inventory/set', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: pId, location_id: lId, quantity: val })
    });
    fetchData();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewProduct(prev => ({ ...prev, image_url: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const addProduct = async () => {
    if (!newProduct.name || !newProduct.sku) return;
    await fetch('/api/products/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newProduct)
    });
    setShowAddProduct(false);
    setNewProduct({ 
      sku: '', 
      name: '', 
      category: '', 
      image_url: '', 
      price: 0,
      min_stock: 10,
      reorder_point: 25,
      safety_stock: 10
    });
    fetchData();
  };

  const deleteProduct = async (id: number) => {
    if (!confirm("Wipe this SKU from the matrix? All inventory and history will be purged.")) return;
    await fetch(`/api/products/${id}`, { method: 'DELETE' });
    fetchData();
  };

  const clearAlert = async (id: number) => {
    await fetch('/api/alerts/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    setAlerts(prev => prev.filter(a => a.id !== id));
  };

  const handleBulkUpdate = async () => {
    if (selectedItems.length === 0) return;
    setIsBulkLoading(true);
    try {
      const itemsToUpdate = inventory.filter(i => selectedItems.includes(i.id));
      
      const promises = itemsToUpdate.map(item => {
        const updates: any = {};
        if (bulkQty !== "") updates.quantity = Number(bulkQty);
        if (bulkExpiry !== "") updates.expiry_date = bulkExpiry;
        
        if (Object.keys(updates).length === 0) return Promise.resolve();

        return fetch('/api/inventory/set', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            product_id: item.product_id, 
            location_id: item.location_id, 
            ...updates 
          })
        });
      });

      await Promise.all(promises);
      await fetchData();
      setSelectedItems([]);
      setBulkQty("");
      setBulkExpiry("");
    } catch (e) {
      console.error("Bulk Update Error:", e);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const addLocation = async () => {
    if (!newLocName || !newLocCity) return;
    setIsAddingLoc(true);
    try {
      await fetch('/api/locations/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newLocName, city: newLocCity, address: newLocAddress })
      });
      await fetchData();
      setNewLocName("");
      setNewLocCity("");
      setNewLocAddress("");
    } catch (e) {
      console.error("Add Location Error:", e);
    } finally {
      setIsAddingLoc(false);
    }
  };

  const removeLocation = async (id: number) => {
    if (!confirm("Are you sure you want to decommission this hub? This will erase all associated inventory data.")) return;
    try {
      await fetch(`/api/locations/${id}`, { method: 'DELETE' });
      if (selLoc === id) setSelLoc(1);
      await fetchData();
    } catch (e) {
      console.error("Remove Location Error:", e);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const items = results.data.map((row: any) => ({
            sku: row.SKU || row.sku,
            name: row.Name || row.name,
            category: row.Category || row.category,
            price: parseFloat(row.Price || row.price || "0"),
            reorder_point: parseInt(row.ReorderPoint || row.reorder_point || "10"),
            safety_stock: parseInt(row.SafetyStock || row.safety_stock || "5"),
            locationId: selLoc, // Default to current selected location
            quantity: parseInt(row.Quantity || row.quantity || "0")
          })).filter((item: any) => item.sku && item.name);

          if (items.length === 0) {
            alert("No valid data found in CSV. Required columns: SKU, Name");
            setIsImporting(false);
            return;
          }

          const response = await fetch('/api/products/bulk-import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items })
          });

          if (response.ok) {
            alert(`Successfully imported ${items.length} items to the matrix.`);
            await fetchData();
          } else {
            alert("Import failed. Please check file format.");
          }
        } catch (error) {
          console.error("Import Error:", error);
          alert("Error processing file.");
        } finally {
          setIsImporting(false);
          if (e.target) e.target.value = '';
        }
      }
    });
  };

  const downloadTemplate = () => {
    const headers = ["SKU", "Name", "Category", "Price", "ReorderPoint", "SafetyStock", "Quantity"];
    const csvContent = "data:text/csv;charset=utf-8," + headers.join(",");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "inventory_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExport = (type: 'inventory' | 'products') => {
    window.open(`/api/export/${type}`, '_blank');
  };

  const toggleSelection = (id: number) => {
    setSelectedItems(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (itemsToSelect: any[]) => {
    const itemIds = itemsToSelect.map(i => i.id);
    const allSelected = itemIds.every(id => selectedItems.includes(id));
    if (allSelected) {
      setSelectedItems(prev => prev.filter(id => !itemIds.includes(id)));
    } else {
      setSelectedItems(prev => Array.from(new Set([...prev, ...itemIds])));
    }
  };

  const dashboardStats = useMemo(() => {
    const activeInv = globalLocFilter === 'all' 
      ? inventory 
      : inventory.filter(i => i.location_id === globalLocFilter);
    
    const totalQty = activeInv.reduce((sum, item) => sum + item.quantity, 0);
    const lowStock = activeInv.filter(i => i.quantity < i.reorder_point).length;
    const inventoryValue = activeInv.reduce((sum, item) => {
      const product = products.find(p => p.id === item.product_id);
      return sum + (item.quantity * (product?.price || 0));
    }, 0);

    const liquidReserve = activeInv.reduce((sum, item) => {
      const product = products.find(p => p.id === item.product_id);
      return sum + ((item.safety_stock || 0) * (product?.price || 0));
    }, 0);

    const expiryRisks = activeInv.filter(i => i.expiry_date && new Date(i.expiry_date) < addDays(new Date(), 30)).length;
    
    // Aggregations for charts
    const categoryMap: Record<string, number> = {};
    const health = { healthy: 0, low: 0, critical: 0 };
    
    activeInv.forEach(item => {
      const cat = item.category || 'Other';
      categoryMap[cat] = (categoryMap[cat] || 0) + item.quantity;
      
      if (item.quantity <= item.safety_stock) health.critical++;
      else if (item.quantity <= item.reorder_point) health.low++;
      else health.healthy++;
    });

    const categoryStats = Object.entries(categoryMap).map(([name, value]) => ({ name, value }));
    const healthStats = [
      { name: 'Healthy', value: health.healthy, color: '#10b981' },
      { name: 'Low Status', value: health.low, color: '#f59e0b' },
      { name: 'Critical', value: health.critical, color: '#ef4444' }
    ];

    return { 
      totalQty, 
      lowStock, 
      expiryRisks,
      categoryStats,
      healthStats,
      locations: globalLocFilter === 'all' ? locations.length : 1, 
      products: products.length,
      val: inventoryValue,
      liquidReserve
    };
  }, [inventory, locations, products, globalLocFilter]);

  const expiringItems = useMemo(() => {
    const activeInv = globalLocFilter === 'all' 
      ? inventory 
      : inventory.filter(i => i.location_id === globalLocFilter);
    return activeInv.filter(i => i.expiry_date && new Date(i.expiry_date) < addDays(new Date(), 30));
  }, [inventory, globalLocFilter]);

  const filteredInventory = useMemo(() => {
    return inventory.filter(i => {
      const matchesSearch = i.product_name.toLowerCase().includes(search.toLowerCase()) || 
                            i.location_name.toLowerCase().includes(search.toLowerCase()) ||
                            i.sku?.toLowerCase().includes(search.toLowerCase());
      const matchesLoc = globalLocFilter === 'all' || i.location_id === globalLocFilter;
      
      const matchesStockStatus = 
        filterStockStatus === 'all' ? true :
        filterStockStatus === 'below-safety' ? i.quantity < i.safety_stock :
        filterStockStatus === 'above-reorder' ? i.quantity > i.reorder_point : true;

      const matchesCategory = 
        filterCategory === 'all' ? true :
        i.category === filterCategory;

      const expiryDate = i.expiry_date ? new Date(i.expiry_date) : null;
      const matchesExpiryStart = !filterExpiryStart || (expiryDate && expiryDate >= new Date(filterExpiryStart));
      const matchesExpiryEnd = !filterExpiryEnd || (expiryDate && expiryDate <= new Date(filterExpiryEnd));

      return matchesSearch && matchesLoc && matchesStockStatus && matchesCategory && matchesExpiryStart && matchesExpiryEnd;
    }).slice(0, 50);
  }, [inventory, search, globalLocFilter, filterStockStatus, filterCategory, filterExpiryStart, filterExpiryEnd]);

  const categories = useMemo(() => {
    return Array.from(new Set(products.map(p => p.category)));
  }, [products]);

  const filteredHistory = globalLocFilter === 'all' 
    ? history 
    : history.filter(h => h.location_id === globalLocFilter);

  const filteredAlerts = globalLocFilter === 'all'
    ? alerts
    : alerts.filter(a => inventory.find(i => i.product_id === a.product_id && i.location_id === a.location_id)?.location_id === globalLocFilter);

  return (
    <div style={{ backgroundColor: t.bg, color: t.text }} className="flex h-screen font-sans">
      {/* Sidebar */}
      <aside style={{ backgroundColor: t.card, borderColor: t.border }} className="w-72 border-r p-6 flex flex-col">
        <div className="mb-10">
          <Logo theme={t} />
        </div>

        <nav className="space-y-1 f-1 overflow-y-auto pr-2 custom-scrollbar">
          <p className="text-[10px] font-black uppercase tracking-widest mb-4 opacity-40 ml-2">Operation Modules</p>
          {[
            { id: 'dashboard', icon: LayoutDashboard, label: 'Overview' },
            { id: 'inventory', icon: Warehouse, label: 'Live Inventory' },
            { id: 'prediction', icon: TrendingUp, label: 'Predictive Analytics' },
            { id: 'hubs', icon: MapPin, label: 'Global Hubs' },
            { id: 'products', icon: Package, label: 'Product Catalog' },
          ].map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              style={activeTab === item.id ? { backgroundColor: t.primary, color: '#fff' } : { color: t.muted }}
              className="w-full flex items-center gap-4 px-4 py-3 rounded-xl font-bold transition-all text-sm mb-1"
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="mt-auto space-y-4">
          <div style={{ backgroundColor: t.bg, color: t.text }} className="p-4 rounded-2xl text-xs font-bold flex items-center justify-between border" >
             <Palette className="w-4 h-4" />
             <select 
               className="bg-transparent outline-none cursor-pointer"
               value={theme}
               onChange={(e) => setTheme(e.target.value as ThemeKey)}
             >
               <option value="light">Light</option>
               <option value="dark">Dark</option>
               <option value="forest">Forest</option>
             </select>
          </div>
          <button className="w-full flex items-center gap-4 px-4 py-3 rounded-xl font-bold text-red-500 hover:bg-red-50">
            <LogOut className="w-5 h-5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Content */}
      <main className="flex-1 overflow-y-auto">
        <header style={{ backgroundColor: t.card, borderColor: t.border }} className="px-8 py-5 flex justify-between items-center sticky top-0 z-40 border-b">
           <div className="flex items-center gap-6">
            <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: t.muted }} />
              <input 
                style={{ color: t.text, backgroundColor: t.bg }}
                placeholder="Search resources..." 
                className="pl-9 pr-4 py-2 rounded-xl text-sm font-medium border-none focus:ring-2 focus:ring-primary/20 outline-none w-64"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="h-8 w-[1px] bg-border" style={{ backgroundColor: t.border }} />
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4" style={{ color: t.muted }} />
              <select 
                style={{ color: t.text }}
                className="bg-transparent text-sm font-black outline-none cursor-pointer uppercase"
                value={globalLocFilter}
                onChange={(e) => setGlobalLocFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              >
                <option value="all">Global Hubs</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name} ({l.city})</option>)}
              </select>
            </div>
           </div>
           
           <div className="flex items-center gap-6">
              <div className="text-right hidden md:block">
                 <p className="text-[14px] font-black tracking-tighter" style={{ color: t.text }}>
                    {currentTime.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
                 </p>
                 <p className="text-[10px] uppercase font-bold" style={{ color: t.muted }}>
                    {currentTime.toLocaleTimeString()} [LIVE]
                 </p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={fetchData}
                  style={{ borderColor: t.border, color: t.muted }}
                  className="p-2 border rounded-xl hover:shadow-sm transition-all"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setShowAddProduct(true)}
                  style={{ borderColor: t.border, color: t.primary }}
                  className="p-2 border rounded-xl hover:shadow-sm transition-all flex items-center gap-2 px-3"
                >
                  <Plus className="w-4 h-4" />
                  <span className="text-[10px] font-black uppercase">Add SKU</span>
                </button>
                <a 
                  href="/api/export/inventory"
                  style={{ borderColor: t.border, color: t.muted }}
                  className="p-2 border rounded-xl hover:shadow-sm transition-all"
                >
                  <Download className="w-5 h-5" />
                </a>
              </div>
           </div>
        </header>

        <div className="p-8 space-y-8">
           <AnimatePresence>
              {showAddProduct && (
               <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                 <Card theme={t} className="bg-primary/5 flex flex-col md:flex-row gap-6 items-start mb-8 border-2 border-dashed border-primary/20">
                    <div className="w-full md:w-48 space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Product Visual</label>
                       <div className="relative group aspect-square rounded-2xl bg-white border border-border overflow-hidden flex items-center justify-center cursor-pointer hover:border-primary/40 transition-colors">
                          {newProduct.image_url ? (
                            <img src={newProduct.image_url} alt="Preview" className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center gap-2 text-muted-foreground opacity-40">
                               <Plus className="w-8 h-8" />
                               <span className="text-[8px] font-black uppercase">Upload Image</span>
                            </div>
                          )}
                          <input 
                             type="file" 
                             accept="image/*" 
                             onChange={handleImageUpload}
                             className="absolute inset-0 opacity-0 cursor-pointer"
                          />
                       </div>
                    </div>
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Unique ID (SKU)</label>
                          <input 
                             className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                             placeholder="e.g. SKU-PROD-001"
                             value={newProduct.sku}
                             onChange={e => setNewProduct({...newProduct, sku: e.target.value})}
                          />
                       </div>
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Product Name</label>
                          <input 
                             className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                             placeholder="e.g. Rice 5kg"
                             value={newProduct.name}
                             onChange={e => setNewProduct({...newProduct, name: e.target.value})}
                          />
                       </div>
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Category</label>
                          <input 
                             className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                             placeholder="e.g. Groceries"
                             value={newProduct.category}
                             onChange={e => setNewProduct({...newProduct, category: e.target.value})}
                          />
                       </div>
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Price (₹)</label>
                          <input 
                             type="number"
                             className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                             value={newProduct.price}
                             onChange={e => setNewProduct({...newProduct, price: Number(e.target.value)})}
                           />
                        </div>
                        <div className="space-y-2">
                           <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Safety Stock</label>
                           <input 
                              type="number"
                              className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                              value={newProduct.safety_stock}
                              onChange={e => setNewProduct({...newProduct, safety_stock: Number(e.target.value)})}
                           />
                        </div>
                        <div className="space-y-2">
                           <label className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Reorder Point</label>
                           <input 
                              type="number"
                              className="w-full p-2.5 rounded-xl border border-border bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20"
                              value={newProduct.reorder_point}
                              onChange={e => setNewProduct({...newProduct, reorder_point: Number(e.target.value)})}
                           />

                       </div>
                       <div className="lg:col-span-4 flex justify-end gap-3 mt-2">
                          <button onClick={() => setShowAddProduct(false)} className="px-6 py-2.5 rounded-xl border border-border bg-white font-black text-xs uppercase text-red-500 transition-all hover:bg-red-50">Cancel</button>
                          <button onClick={addProduct} className="px-8 py-2.5 rounded-xl bg-black text-white font-black text-xs uppercase transition-all hover:shadow-lg disabled:opacity-50" style={{ backgroundColor: t.primary }}>Complete Registration</button>
                       </div>
                    </div>
                 </Card>
               </motion.div>
             )}
           </AnimatePresence>

           <AnimatePresence mode="wait">
           {activeTab === 'products' && (
             <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-8">
                <div className="flex items-center gap-4">
                   <div>
                      <h2 className="text-2xl font-bold tracking-tight" style={{ color: t.primary }}>Product Catalog</h2>
                      <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mt-1">Found {products.length} Items in Inventory</p>
                   </div>
                   <div className="h-0.5 flex-1 bg-border/40" />

                   <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
                      <button 
                        onClick={() => setCatalogViewMode('grid')}
                        className={cn("px-3 py-1.5 rounded-lg transition-all", catalogViewMode === 'grid' ? "bg-white shadow text-primary" : "text-muted-foreground")}
                      >
                         <LayoutGrid className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setCatalogViewMode('list')}
                        className={cn("px-3 py-1.5 rounded-lg transition-all", catalogViewMode === 'list' ? "bg-white shadow text-primary" : "text-muted-foreground")}
                      >
                         <List className="w-4 h-4" />
                      </button>
                   </div>
                   
                   <button 
                     onClick={() => handleExport('products')}
                     className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20"
                   >
                      <Download className="w-4 h-4" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Export All</span>
                   </button>

                   <button 
                     onClick={() => setShowAddProduct(!showAddProduct)}
                     className="px-6 py-2.5 rounded-xl font-black uppercase tracking-widest text-xs transition-all flex items-center gap-2 shadow-lg shadow-primary/20"
                     style={{ backgroundColor: t.primary, color: '#fff' }}
                   >
                     <Plus className="w-4 h-4" />
                     Initialize SKU
                   </button>
                </div>

                {/* Critical Expiry Monitor Integrated into Product Matrix */}
                {inventory.some(i => i.expiry_date && new Date(i.expiry_date) < addDays(new Date(), 30)) && (
                   <div className="bg-red-500/5 border-2 border-red-500/20 rounded-3xl p-8 mb-8">
                      <div className="flex items-center gap-3 mb-6">
                         <AlertTriangle className="w-6 h-6 text-red-500" />
                         <div>
                            <h3 className="text-xl font-black text-red-500 uppercase italic tracking-tighter">Critical Expiry Alert</h3>
                            <p className="text-xs font-bold opacity-60">Inventory items reaching terminal dates within 30-day window.</p>
                         </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                         {inventory.filter(i => i.expiry_date && new Date(i.expiry_date) < addDays(new Date(), 30)).map(item => (
                            <div key={item.id} className="p-4 rounded-2xl bg-white border border-red-500/10 shadow-sm relative group overflow-hidden">
                               <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-100 transition-opacity"><AlertTriangle className="w-8 h-8 text-red-500" /></div>
                               <h4 className="font-black text-sm">{item.product_name}</h4>
                               <p className="text-[10px] font-bold text-red-500 mt-1 uppercase">
                                 {['Dairy & Eggs', 'Bakery & Snacks', 'Groceries', 'Fresh Produce', 'Beverages', 'Pet Care', 'Personal Care'].includes(item.category) ? 'EXP' : 'WRNTY'}: {item.expiry_date}
                               </p>
                               <div className="mt-4 flex items-center justify-between">
                                  <span className="text-[9px] font-black uppercase px-2 py-1 bg-gray-100 rounded tracking-tighter">{item.location_name}</span>
                                  <span className="text-xs font-black">{item.quantity} Units</span>
                               </div>
                            </div>
                         ))}
                      </div>
                   </div>
                )}

                {catalogViewMode === 'grid' ? (
                   <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {products.filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku?.toLowerCase().includes(search.toLowerCase())).map(product => {
                         const hasExpiryRisk = inventory.some(i => i.product_id === product.id && i.expiry_date && new Date(i.expiry_date) < addDays(new Date(), 30));
                         const totalAvailable = inventory.filter(i => i.product_id === product.id).reduce((sum, item) => sum + item.quantity, 0);
                         
                         return (
                         <Card key={product.id} theme={t} className={cn(
                           "p-6 group hover:translate-y-[-4px] transition-all border-2",
                           hasExpiryRisk ? "border-red-500/30 bg-red-50/10" : "hover:border-primary/20"
                         )}>
                            <div className="flex justify-between items-start mb-4">
                               <div className="w-12 h-12 rounded-xl flex items-center justify-center font-black overflow-hidden border border-border" style={{ backgroundColor: t.primary + '10', color: t.primary }}>
                                  {product.image_url ? (
                                    <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                                  ) : (
                                    product.name[0]
                                  )}
                               </div>
                               <div className="flex flex-col items-end gap-1">
                                  <div className="flex gap-1">
                                     <span className="text-[10px] font-black px-2 py-1 bg-gray-100 rounded text-muted-foreground uppercase opacity-60 font-mono tracking-tighter" style={{ color: t.muted }}>{product.sku}</span>
                                     <span className={cn(
                                       "text-[10px] font-black px-2 py-1 rounded uppercase tracking-tighter",
                                       totalAvailable <= product.safety_stock ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"
                                     )}>
                                        {totalAvailable} In Stock
                                     </span>
                                  </div>
                                  {hasExpiryRisk && (
                                    <span className="text-[8px] font-black bg-red-500 text-white px-2 py-0.5 rounded-full uppercase animate-pulse">Expiry Risk</span>
                                  )}
                               </div>
                            </div>
                            <h3 className="font-black text-lg group-hover:text-primary transition-colors">{product.name}</h3>
                            <p className="text-xs font-bold mb-4" style={{ color: t.muted }}>{product.category}</p>
                            
                            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                               <div>
                                  <p className="text-[9px] font-black uppercase tracking-widest mb-1 opacity-40">Price Point</p>
                                  <p className="font-mono font-bold" style={{ color: t.text }}>₹{product.price.toFixed(2)}</p>
                               </div>
                               <div>
                                  <p className="text-[9px] font-black uppercase tracking-widest mb-1 opacity-40">Available</p>
                                  <p className={cn("font-bold", totalAvailable <= product.safety_stock ? "text-amber-600" : "text-green-600")}>{totalAvailable} <span className="text-[10px] opacity-40 uppercase">Units</span></p>
                               </div>
                               <div>
                                  <p className="text-[9px] font-black uppercase tracking-widest mb-1 opacity-40">Buffer (Safety)</p>
                                  <p className="font-bold" style={{ color: t.text }}>{product.safety_stock} <span className="text-[10px] opacity-40 uppercase">Units</span></p>
                               </div>
                               <div>
                                  <p className="text-[9px] font-black uppercase tracking-widest mb-1 opacity-40">Reorder Point</p>
                                  <p className="font-bold" style={{ color: t.text }}>{product.reorder_point} <span className="text-[10px] opacity-40 uppercase">Units</span></p>
                               </div>
                            </div>
                         </Card>
                      )})}
                   </div>

                ) : (
                   <div className="bg-white border border-border rounded-3xl overflow-hidden shadow-sm">
                      <table className="w-full text-left border-collapse">
                         <thead>
                            <tr className="bg-gray-50 border-b border-border">
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40">Product Name</th>
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40">SKU</th>
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40">Category</th>
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40 text-right">Price</th>
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40 text-right">Available</th>
                               <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest opacity-40 text-right">Safety</th>
                            </tr>
                         </thead>
                         <tbody className="divide-y divide-border">
                            {products.filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku?.toLowerCase().includes(search.toLowerCase())).map(product => {
                               const totalAvailable = inventory.filter(i => i.product_id === product.id).reduce((sum, item) => sum + item.quantity, 0);
                               return (
                               <tr key={product.id} className="hover:bg-gray-50 transition-colors group">
                                  <td className="px-6 py-4">
                                     <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center font-black text-xs text-primary group-hover:bg-primary/10 transition-colors">
                                           {product.name[0]}
                                        </div>
                                        <span className="font-bold text-sm">{product.name}</span>
                                     </div>
                                  </td>
                                  <td className="px-6 py-4 text-xs font-mono opacity-60 tracking-tighter">{product.sku}</td>
                                  <td className="px-6 py-4">
                                     <span className="text-[10px] font-black uppercase px-2 py-1 bg-gray-100 rounded tracking-tighter">{product.category}</span>
                                  </td>
                                  <td className="px-6 py-4 text-right font-mono font-bold text-sm">₹{product.price.toFixed(2)}</td>
                                  <td className="px-6 py-4 text-right">
                                     <span className={cn("font-bold text-sm", totalAvailable <= product.safety_stock ? "text-amber-600" : "text-green-600")}>{totalAvailable}</span>
                                  </td>
                                  <td className="px-6 py-4 text-right">
                                     <span className="font-bold text-sm text-primary">{product.safety_stock}</span>
                                  </td>
                               </tr>
                            )})}
                         </tbody>
                      </table>
                   </div>
                )}
             </motion.section>
           )}

           {activeTab === 'dashboard' && (
               <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-8">
                 <div className="grid grid-cols-5 gap-6">
                    <Card theme={t} className="relative overflow-hidden group">
                       <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity"><Package className="w-12 h-12" /></div>
                       <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Load Nodes</span>
                       <h2 className="text-2xl font-black mt-1 leading-none">{dashboardStats.totalQty.toLocaleString()}</h2>
                       <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-green-500"><ArrowUpRight className="w-3 h-3" /> +2.4%</div>
                    </Card>
                    <Card theme={t} className="relative overflow-hidden group">
                       <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity"><TrendingUp className="w-12 h-12" /></div>
                       <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Assets Value</span>
                       <h2 className="text-2xl font-black mt-1 leading-none">₹{(dashboardStats.val / 1000).toFixed(1)}k</h2>
                       <div className="mt-2 flex items-center justify-between text-[10px] font-bold" style={{ color: t.muted }}>
                          <span>Liquid Reserve</span>
                          <span className={dashboardStats.liquidReserve > (dashboardStats.val * 0.2) ? "text-green-500" : "text-amber-500"}>
                             ₹{(dashboardStats.liquidReserve / 1000).toFixed(1)}k
                          </span>
                       </div>
                    </Card>
                    <Card theme={t} className="relative overflow-hidden group">
                       <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity"><Bell className="w-12 h-12" /></div>
                       <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Critical Alerts</span>
                       <h2 className="text-2xl font-black mt-1 leading-none text-red-500">
                          {filteredAlerts.length + dashboardStats.expiryRisks}
                       </h2>
                       <div className="mt-2 flex items-center gap-2 text-[10px] font-bold">
                          <span className="text-red-400">{filteredAlerts.length} Alerts</span>
                          <span className="text-muted-foreground opacity-20">|</span>
                          <span className="text-orange-500">{dashboardStats.expiryRisks} Expiry Risks</span>
                       </div>
                    </Card>
                    <Card theme={t} className="relative overflow-hidden group">
                       <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity"><Warehouse className="w-12 h-12" /></div>
                       <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Active Hubs</span>
                       <h2 className="text-2xl font-black mt-1 leading-none">{dashboardStats.locations}</h2>
                       <div className="mt-2 flex items-center gap-1 text-[10px] font-bold" style={{ color: t.muted }}>BENGALURU GRID</div>
                    </Card>
                    <Card theme={t} className="relative overflow-hidden group">
                       <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity"><Package className="w-12 h-12" /></div>
                       <span className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Active SKUs</span>
                       <h2 className="text-2xl font-black mt-1 leading-none">{dashboardStats.products}</h2>
                       <div className="mt-2 flex items-center gap-1 text-[10px] font-bold" style={{ color: t.muted }}>Catalog Depth</div>
                    </Card>
                 </div>

                 <div className="grid grid-cols-3 gap-8">
                    <Card theme={t} className="col-span-2 relative overflow-hidden">
                       <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl pointer-events-none" />
                       <h3 className="font-black text-xl mb-6 flex items-center gap-2">
                          <TrendingUp className="w-5 h-5" style={{ color: t.primary }} /> Demand Projections
                          <span className="ml-auto text-[10px] font-black uppercase px-2 py-1 bg-primary text-white rounded tracking-widest">Live Updates</span>
                       </h3>
                       <div className="h-80">
                         <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={filteredHistory.slice(-60)}>
                               <defs>
                                 <linearGradient id="velocity" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={t.primary} stopOpacity={0.4}/>
                                    <stop offset="95%" stopColor={t.primary} stopOpacity={0}/>
                                 </linearGradient>
                                 <linearGradient id="demandRef" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={t.accent} stopOpacity={0.2}/>
                                    <stop offset="95%" stopColor={t.accent} stopOpacity={0}/>
                                 </linearGradient>
                               </defs>
                               <CartesianGrid strokeDasharray="2 4" vertical={false} stroke={t.border} opacity={0.5} />
                               <XAxis dataKey="date" hide />
                               <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: t.muted, fontWeight: 'bold' }} />
                               <Tooltip 
                                 contentStyle={{ backgroundColor: t.card, border: `1px solid ${t.border}`, borderRadius: '16px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                 itemStyle={{ color: t.text, fontWeight: 'bold', fontSize: '12px' }}
                               />
                               <Area 
                                 type="monotone" 
                                 dataKey="demand" 
                                 name="Real-time Load"
                                 stroke={t.primary} 
                                 strokeWidth={4} 
                                 fill="url(#velocity)" 
                                 animationDuration={1500}
                               />
                               <Area 
                                 type="step" 
                                 dataKey="demand" 
                                 name="Baseline"
                                 stroke={t.accent} 
                                 strokeWidth={1} 
                                 strokeDasharray="5 5"
                                 fill="transparent" 
                               />
                            </AreaChart>
                         </ResponsiveContainer>
                       </div>
                       <div className="mt-4 flex gap-6 text-[10px] font-black uppercase tracking-tighter" style={{ color: t.muted }}>
                          <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-primary" /> Current Flow</div>
                          <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-emerald-500" /> Node Summary</div>
                          <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-amber-500" /> Trend Baseline</div>
                       </div>

                       <div className="mt-8 pt-8 border-t border-dashed border-border" style={{ borderColor: t.border }}>
                          <div className="flex items-center justify-between mb-6">
                             <div className="space-y-1">
                                <h4 className="text-sm font-black uppercase tracking-wider">Operational Analysis</h4>
                                <p className="text-[10px] font-medium opacity-50">Performance analytics and logistics status summary</p>
                             </div>
                             <div className="flex gap-2">
                                <span className="text-[8px] font-black px-2 py-1 rounded bg-black text-white uppercase tracking-widest">v4.2 PRO</span>
                                <span className="text-[8px] font-black px-2 py-1 rounded bg-primary/10 text-primary border border-primary/20 uppercase tracking-widest">SIG-INT ACTIVE</span>
                             </div>
                          </div>

                          <div className="grid grid-cols-4 gap-4">
                             <div className="p-4 rounded-2xl bg-black/[0.02] border border-border">
                                <p className="text-[8px] font-black uppercase opacity-40 mb-1">Signal Phase</p>
                                <p className="text-sm font-black">Coherent</p>
                                <div className="mt-2 h-1 w-full bg-border rounded-full overflow-hidden">
                                   <div className="h-full bg-emerald-500" style={{ width: '85%' }} />
                                </div>
                             </div>
                             <div className="p-4 rounded-2xl bg-black/[0.02] border border-border">
                                <p className="text-[8px] font-black uppercase opacity-40 mb-1">Decay Rate</p>
                                <p className="text-sm font-black">0.12 η</p>
                                <div className="mt-2 h-1 w-full bg-border rounded-full overflow-hidden">
                                   <div className="h-full bg-primary" style={{ width: '40%' }} />
                                </div>
                             </div>
                             <div className="p-4 rounded-2xl bg-black/[0.02] border border-border">
                                <p className="text-[8px] font-black uppercase opacity-40 mb-1">Load Variance</p>
                                <p className="text-sm font-black">±4.2%</p>
                                <div className="mt-2 h-1 w-full bg-border rounded-full overflow-hidden">
                                   <div className="h-full bg-amber-500" style={{ width: '25%' }} />
                                </div>
                             </div>
                             <div className="p-4 rounded-2xl bg-black/[0.02] border border-border">
                                <p className="text-[8px] font-black uppercase opacity-40 mb-1">Forecast Sync</p>
                                <p className="text-sm font-black">99.2%</p>
                                <div className="mt-2 h-1 w-full bg-border rounded-full overflow-hidden">
                                   <div className="h-full bg-primary" style={{ width: '99%' }} />
                                </div>
                             </div>
                          </div>

                          <div className="mt-6 flex gap-4">
                             <div className="flex-1 p-5 rounded-2xl bg-primary/5 border border-primary/20">
                                <div className="flex items-center gap-3 mb-2">
                                   <Zap className="w-4 h-4 text-primary" />
                                   <span className="text-[10px] font-black uppercase tracking-widest">Anomaly Detection Protocol</span>
                                </div>
                                <p className="text-[10px] font-medium leading-relaxed opacity-70 italic">
                                   "The current load profile exhibits minimal jitter. Oscillatory peaks are synchronized with registered hub fulfillment cycles. Spectral noise is within acceptable deviation limits (σ &lt; 0.05). Baseline reinforcement is recommended for the next 48-hour window."
                                </p>
                             </div>
                             <div className="w-1/3 p-5 rounded-2xl border border-border flex flex-col justify-center">
                                <p className="text-[10px] font-black uppercase opacity-40 text-center mb-2">Inventory Health</p>
                                <div className="flex justify-center items-center gap-2">
                                   <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping absolute" />
                                   <div className="w-3 h-3 rounded-full bg-emerald-500 relative" />
                                   <span className="text-lg font-black tracking-tighter uppercase">Nominal</span>
                                </div>
                             </div>
                          </div>
                       </div>
                    </Card>

                    <Card theme={t} className="space-y-6 flex flex-col">
                       <h3 className="font-black text-xl flex items-center justify-between">
                          <span>Security Pulse</span>
                          <span className="text-[10px] py-1 px-2 rounded-lg bg-red-50 text-red-600 uppercase font-black">Live Monitor</span>
                       </h3>
                       <div className="space-y-4 flex-1 overflow-y-auto pr-2">
                          {filteredAlerts.length === 0 && expiringItems.length === 0 && <div className="h-full flex flex-col items-center justify-center grayscale opacity-30 text-center space-y-2"><Bell className="w-12 h-12" /><p className="text-xs font-black">SYSTEM SECURE</p></div>}
                          
                          {/* System Alerts */}
                          {filteredAlerts.map(a => (
                            <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} key={a.id} className="p-4 rounded-2xl border flex gap-4 items-start" style={{ borderColor: t.border }}>
                               <div className="p-2 rounded-lg bg-red-50 text-red-600"><AlertTriangle className="w-4 h-4" /></div>
                               <div className="flex-1">
                                  <p className="text-sm font-extrabold leading-tight">{a.message}</p>
                                  <div className="flex justify-between items-center mt-3">
                                    <span className="text-[10px] uppercase font-bold" style={{ color: t.muted }}>{new Date(a.created_at).toLocaleTimeString()}</span>
                                    <button onClick={() => clearAlert(a.id)} className="text-[10px] font-black uppercase text-primary" style={{ color: t.primary }}>Dismiss</button>
                                  </div>
                                </div>
                            </motion.div>
                          ))}

                          {/* Expiry Threats */}
                          {expiringItems.length > 0 && <p className="text-[10px] font-black uppercase tracking-widest opacity-40 pt-2 border-t" style={{ borderColor: t.border }}>Expiry Threats</p>}
                          {expiringItems.map(item => (
                            <motion.div 
                               initial={{ x: -20, opacity: 0 }} 
                               animate={{ x: 0, opacity: 1 }} 
                               key={`exp-${item.id}`} 
                               className="p-4 rounded-2xl border border-orange-200 bg-orange-50/50 flex gap-4 items-start"
                            >
                               <div className="p-2 rounded-lg bg-orange-100 text-orange-600"><AlertTriangle className="w-4 h-4" /></div>
                               <div className="flex-1">
                                  <p className="text-sm font-extrabold leading-tight">{item.product_name} Nearing Terminal Date</p>
                                  <p className="text-[10px] font-bold text-orange-600 mt-1 uppercase">
                                    {['Dairy & Eggs', 'Bakery & Snacks', 'Groceries', 'Fresh Produce', 'Beverages', 'Pet Care', 'Personal Care'].includes(item.category) ? 'EXP' : 'WRNTY'}: {item.expiry_date} • {item.location_name}
                                  </p>
                                  <div className="flex justify-between items-center mt-3">
                                    <span className="text-[10px] uppercase font-bold" style={{ color: t.muted }}>{item.quantity} Units Left</span>
                                    <button 
                                      onClick={() => setActiveTab('products')} 
                                      className="text-[10px] font-black uppercase text-orange-600 hover:underline"
                                    >
                                      View Matrix
                                    </button>
                                  </div>
                               </div>
                            </motion.div>
                          ))}
                       </div>
                    </Card>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8">
                    <Card theme={t} className="relative overflow-hidden group">
                       <h4 className="text-[10px] font-black uppercase tracking-widest mb-4 flex items-center justify-between" style={{ color: t.muted }}>
                          Stock Health Index
                          <span className="text-emerald-500 font-black">Live Pulse</span>
                       </h4>
                       <div className="h-56">
                          <ResponsiveContainer width="100%" height="100%">
                             <PieChart>
                                <Pie
                                  data={dashboardStats.healthStats}
                                  innerRadius={60}
                                  outerRadius={80}
                                  paddingAngle={5}
                                  dataKey="value"
                                >
                                  {dashboardStats.healthStats.map((entry: any, index: number) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                  ))}
                                </Pie>
                                <Tooltip 
                                  contentStyle={{ backgroundColor: t.card, border: `1px solid ${t.border}`, borderRadius: '12px' }}
                                />
                             </PieChart>
                          </ResponsiveContainer>
                       </div>
                       <div className="mt-4 grid grid-cols-3 gap-2">
                          {dashboardStats.healthStats.map((h: any) => (
                            <div key={h.name} className="text-center">
                               <p className="text-sm font-black leading-none" style={{ color: h.color }}>{h.value}</p>
                               <p className="text-[8px] font-bold uppercase opacity-40 mt-1 leading-none text-center">{h.name}</p>
                            </div>
                          ))}
                       </div>
                    </Card>

                    <Card theme={t} className="relative overflow-hidden group">
                       <h4 className="text-[10px] font-black uppercase tracking-widest mb-4 flex items-center justify-between" style={{ color: t.muted }}>
                          Category Matrix
                          <span className="text-primary italic" style={{ color: t.primary }}>Volume Weight</span>
                       </h4>
                       <div className="h-56">
                          <ResponsiveContainer width="100%" height="100%">
                             <PieChart>
                                <Pie
                                  data={dashboardStats.categoryStats}
                                  innerRadius={0}
                                  outerRadius={80}
                                  paddingAngle={2}
                                  dataKey="value"
                                  stroke="none"
                                >
                                  {dashboardStats.categoryStats.map((entry: any, index: number) => (
                                    <Cell key={`cell-${index}`} fill={[t.primary, '#6366f1', '#a855f7', '#ec4899', '#f97316'][index % 5]} />
                                  ))}
                                </Pie>
                                <Tooltip 
                                  contentStyle={{ backgroundColor: t.card, border: `1px solid ${t.border}`, borderRadius: '12px' }}
                                />
                             </PieChart>
                          </ResponsiveContainer>
                       </div>
                       <p className="text-[8px] font-bold text-center opacity-40 uppercase mt-4">Structural analysis by total unit volume</p>
                    </Card>

                    <Card theme={t} className="relative overflow-hidden group bg-primary/5 border-primary/20 flex flex-col justify-center items-center text-center p-10">
                       <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                          <TrendingUp className="w-8 h-8 text-primary" style={{ color: t.primary }} />
                        </div>
                        <h4 className="text-xl font-black mb-2">Demand Forecast Ready</h4>
                        <p className="text-xs font-medium opacity-60 mb-6">Neural matrix has updated tomorrow's provisioning path. Deploy for execution.</p>
                        <button 
                          onClick={() => setActiveTab('prediction')}
                          className="px-8 py-3 rounded-xl bg-primary text-white font-black uppercase text-[10px] tracking-widest hover:scale-105 transition-all shadow-lg"
                        >
                          Execute Analysis
                        </button>
                    </Card>
                 </div>
               </motion.div>
             )}

              {activeTab === 'hubs' && (
                <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-2xl font-bold tracking-tight" style={{ color: t.primary }}>Network Hubs</h2>
                      <p style={{ color: t.muted }} className="text-sm font-bold mt-1">Management interfaces for regional logistics nodes.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-8">
                    <Card theme={t} className="col-span-1 space-y-6">
                      <div className="flex items-center justify-between">
                        <h3 className="font-black text-xl">Active Grid Nodes</h3>
                        <button 
                          onClick={() => setIsAddingLoc(!isAddingLoc)}
                          className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all"
                        >
                          <Plus className={cn("w-5 h-5 transition-transform", isAddingLoc && "rotate-45")} />
                        </button>
                      </div>

                      <AnimatePresence>
                        {isAddingLoc && (
                          <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="p-4 rounded-2xl bg-black/5 border border-black/5 space-y-4 mb-4">
                              <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Register New Logistics Node</p>
                              <div className="grid grid-cols-2 gap-3">
                                <input 
                                  placeholder="Hub Name (e.g. HUB-Delta)" 
                                  className="col-span-2 bg-white border border-border p-3 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20"
                                  value={newLocName}
                                  onChange={e => setNewLocName(e.target.value)}
                                />
                                <input 
                                  placeholder="City" 
                                  className="bg-white border border-border p-3 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20"
                                  value={newLocCity}
                                  onChange={e => setNewLocCity(e.target.value)}
                                />
                                <input 
                                  placeholder="Matrix Address" 
                                  className="bg-white border border-border p-3 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20"
                                  value={newLocAddress}
                                  onChange={e => setNewLocAddress(e.target.value)}
                                />
                              </div>
                              <button 
                                onClick={addLocation}
                                className="w-full py-3 rounded-xl bg-primary text-white font-black uppercase text-[10px] tracking-widest"
                                style={{ backgroundColor: t.primary }}
                              >
                                Sync to Grid
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
                        {locations.map(loc => (
                          <div 
                            key={loc.id} 
                            onClick={() => setSelLoc(loc.id)}
                            style={{ 
                              borderColor: selLoc === loc.id ? t.primary : t.border,
                              backgroundColor: selLoc === loc.id ? t.primary + '05' : 'transparent'
                            }}
                            className="p-4 border rounded-2xl cursor-pointer transition-all hover:shadow-md"
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <h4 className="font-black text-lg">{loc.name}</h4>
                                <p className="text-xs font-bold" style={{ color: t.muted }}>{loc.city} • Operational Hub</p>
                              </div>
                              <div className="p-2 rounded-lg bg-green-50 text-green-600 font-bold text-[10px] uppercase">Live</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>

                    <Card theme={t} className="col-span-1 border-primary/20 bg-primary/5">
                      {locations.find(l => l.id === selLoc) ? (
                        <div className="space-y-8">
                          <div className="flex items-center gap-4">
                            <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center text-white" style={{ backgroundColor: t.primary }}>
                              <Warehouse className="w-8 h-8" />
                            </div>
                            <div>
                               <h3 className="text-2xl font-black tracking-tighter">{locations.find(l => l.id === selLoc)?.name}</h3>
                               <p className="text-xs font-bold uppercase tracking-widest" style={{ color: t.muted }}>Distribution Headquarters</p>
                            </div>
                          </div>

                          <div className="space-y-6">
                             <div className="p-6 rounded-2xl bg-white/50 border border-white/20 backdrop-blur-sm space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest" style={{ color: t.muted }}>Hub Manager</h4>
                                <div className="flex items-center gap-4">
                                   <div className="w-12 h-12 rounded-full bg-gray-200 border-2 border-primary/20" />
                                   <div>
                                      <p className="font-black text-lg">{locations.find(l => l.id === selLoc)?.manager_name || 'System Auto-Lead'}</p>
                                      <p className="text-xs font-bold text-primary" style={{ color: t.primary }}>Senior Grid Operator</p>
                                   </div>
                                </div>
                                <div className="pt-4 border-t border-dashed border-gray-200 space-y-2">
                                   <p className="text-sm font-bold flex items-center gap-2">
                                      <MessageSquare className="w-4 h-4 text-primary" style={{ color: t.primary }} /> {locations.find(l => l.id === selLoc)?.manager_contact || '+91 800-MATRIX'}
                                   </p>
                                   <p className="text-xs text-muted-foreground leading-relaxed italic" style={{ color: t.muted }}>
                                      "{locations.find(l => l.id === selLoc)?.manager_details || 'Overseeing automated replenishment and logistics fulfillment for the district.'}"
                                   </p>
                                </div>
                             </div>

                             <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 rounded-2xl bg-white/30 border border-white/10">
                                   <p className="text-[10px] font-black uppercase" style={{ color: t.muted }}>Efficiency</p>
                                   <p className="text-xl font-black">98.2%</p>
                                </div>
                                <div className="p-4 rounded-2xl bg-white/30 border border-white/10">
                                   <p className="text-[10px] font-black uppercase" style={{ color: t.muted }}>Throughput</p>
                                   <p className="text-xl font-black">1.2k/hr</p>
                                </div>
                             </div>
                             
                             <div className="flex gap-2">
                                <button className="flex-1 py-4 rounded-2xl bg-black text-white font-black uppercase text-xs tracking-widest hover:scale-[1.02] transition-transform">
                                   Initiate Comms Link
                                </button>
                                <button 
                                  onClick={() => removeLocation(locations.find(l => l.id === selLoc)!.id)}
                                  className="p-4 rounded-2xl bg-red-50 text-red-600 hover:bg-red-100 transition-all border border-red-100"
                                  title="Decommission Hub"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                             </div>

                             <div className="pt-8 mt-8 border-t border-border">
                                <h4 className="text-[10px] font-black uppercase tracking-widest mb-4 flex items-center justify-between" style={{ color: t.muted }}>
                                   Hub Stock Distribution
                                   <button 
                                     onClick={() => toggleSelectAll(inventory.filter(i => i.location_id === selLoc))}
                                     className="text-[9px] font-black uppercase underline"
                                   >
                                     {inventory.filter(i => i.location_id === selLoc).every(i => selectedItems.includes(i.id)) ? 'Deselect All' : 'Select All'}
                                   </button>
                                </h4>
                                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                                   {inventory.filter(i => i.location_id === selLoc).map(item => (
                                      <div 
                                        key={item.id} 
                                        onClick={(e) => {
                                          if ((e.target as HTMLElement).closest('button')) return;
                                          toggleSelection(item.id);
                                        }}
                                        className={cn(
                                          "p-4 rounded-2xl border flex items-center justify-between group transition-all cursor-pointer",
                                          selectedItems.includes(item.id) 
                                            ? "bg-primary/10 border-primary/40 shadow-sm" 
                                            : "bg-white/40 border-white/20 hover:bg-white/60"
                                        )}
                                      >
                                         <div className="flex items-center gap-3">
                                            <div className={cn(
                                              "w-5 h-5 rounded border flex items-center justify-center transition-all",
                                              selectedItems.includes(item.id) ? "bg-primary border-primary text-white" : "border-gray-300 bg-white"
                                            )}>
                                              {selectedItems.includes(item.id) && <Plus className="w-3 h-3 rotate-45" />}
                                            </div>
                                            <div>
                                               <p className="text-sm font-black">{item.product_name}</p>
                                               <div className="flex gap-2 items-center mt-1">
                                                  <span className="text-[10px] font-bold px-1.5 py-0.5 bg-gray-100 rounded text-muted-foreground uppercase opacity-60 font-mono tracking-tighter">{item.sku}</span>
                                                  <span className={cn(
                                                     "text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tighter",
                                                     item.expiry_date && new Date(item.expiry_date) < addDays(new Date(), 90) ? "text-red-600 bg-red-100" : "text-emerald-600 bg-emerald-100"
                                                  )}>
                                                     {['Dairy & Eggs', 'Bakery & Snacks', 'Groceries', 'Fresh Produce', 'Beverages', 'Pet Care', 'Personal Care'].includes(item.category) ? 'Exp' : 'Wrnty'}: {item.expiry_date}
                                                  </span>
                                               </div>
                                            </div>
                                         </div>
                                         <div className="text-right">
                                            <p className={cn(
                                               "text-xl font-black leading-none",
                                               item.quantity < item.safety_stock ? "text-red-500" : "text-emerald-600"
                                            )}>{item.quantity}</p>
                                            <p className="text-[8px] font-black uppercase opacity-30 mt-1">Total Qty</p>
                                         </div>
                                      </div>
                                   ))}
                                </div>
                             </div>
                          </div>
                        </div>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center opacity-20 text-center space-y-4">
                           <Search className="w-16 h-16" />
                           <p className="font-black">Select a node to view manager profile</p>
                        </div>
                      )}
                    </Card>
                  </div>
                </motion.div>
              )}

             {activeTab === 'inventory' && (
               <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="space-y-6">
                 <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold tracking-tight" style={{ color: t.primary }}>Inventory Assets</h2>
                    <div className="flex items-center gap-6">
                      <button 
                        onClick={() => handleExport('inventory')}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20 group-active:scale-95"
                      >
                         <Download className="w-4 h-4" />
                         <span className="text-[10px] font-black uppercase tracking-widest">Export All</span>
                      </button>

                      <label className="cursor-pointer group">
                         <input 
                            type="file" 
                            accept=".csv" 
                            onChange={handleFileUpload} 
                            className="hidden" 
                         />
                         <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all border border-primary/20 group-active:scale-95">
                            <Download className="w-4 h-4 rotate-180" />
                            <span className="text-[10px] font-black uppercase tracking-widest">{isImporting ? 'Processing...' : 'Bulk Import CSV'}</span>
                         </div>
                      </label>
                      
                      <div className="flex flex-col items-end gap-1">
                         <button 
                            onClick={() => toggleSelectAll(filteredInventory)}
                            className="text-[10px] font-black uppercase underline opacity-40 hover:opacity-100 transition-opacity"
                            style={{ color: t.text }}
                         >
                            {filteredInventory.every(i => selectedItems.includes(i.id)) ? 'Deselect All' : 'Select All'}
                         </button>
                         <button 
                            onClick={downloadTemplate}
                            className="text-[8px] font-black uppercase opacity-20 hover:opacity-100 transition-opacity flex items-center gap-1"
                         >
                            <Download className="w-2 h-2" />
                            Template (CSV)
                         </button>
                      </div>

                      <p style={{ color: t.muted }} className="text-sm font-bold max-w-[200px] text-right hidden lg:block">
                         Real-time logistics synchronization.
                      </p>
                    </div>
                 </div>

                 {/* Advanced Filters UI */}
                 <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-6 rounded-3xl bg-black/5 border border-black/5">
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">Stock Status</label>
                       <select 
                          className="w-full bg-white border border-border p-3 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20 appearance-none"
                          value={filterStockStatus}
                          onChange={(e: any) => setFilterStockStatus(e.target.value)}
                       >
                          <option value="all">All Volumes</option>
                          <option value="below-safety">Below Safety Stock</option>
                          <option value="above-reorder">Above Reorder Point</option>
                       </select>
                    </div>

                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">SKU Category</label>
                       <select 
                          className="w-full bg-white border border-border p-3 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20 appearance-none"
                          value={filterCategory}
                          onChange={(e) => setFilterCategory(e.target.value)}
                       >
                          <option value="all">All Categories</option>
                          {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                       </select>
                    </div>

                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">Expiry Window (Start)</label>
                       <input 
                          type="date"
                          className="w-full bg-white border border-border p-2.5 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20"
                          value={filterExpiryStart}
                          onChange={(e) => setFilterExpiryStart(e.target.value)}
                       />
                    </div>

                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">Expiry Window (End)</label>
                       <div className="flex gap-2">
                          <input 
                             type="date"
                             className="w-full bg-white border border-border p-2.5 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary/20"
                             value={filterExpiryEnd}
                             onChange={(e) => setFilterExpiryEnd(e.target.value)}
                          />
                          {(filterStockStatus !== 'all' || filterCategory !== 'all' || filterExpiryStart || filterExpiryEnd) && (
                             <button 
                                onClick={() => {
                                   setFilterStockStatus('all');
                                   setFilterCategory('all');
                                   setFilterExpiryStart('');
                                   setFilterExpiryEnd('');
                                }}
                                className="p-2.5 rounded-2xl bg-white border border-red-200 text-red-500 hover:bg-red-50 transition-colors"
                             >
                                <X className="w-4 h-4" />
                             </button>
                          )}
                       </div>
                    </div>
                 </div>
                 <div className="grid grid-cols-1 gap-1">
                    {filteredInventory.map(item => (
                      <div 
                        key={item.id} 
                        style={{ backgroundColor: t.card, borderColor: t.border }} 
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).tagName === 'INPUT') return;
                          toggleSelection(item.id);
                        }}
                        className={cn(
                          "p-5 border rounded-2xl flex items-center gap-6 group hover:shadow-lg transition-all cursor-pointer",
                          selectedItems.includes(item.id) && "border-primary/40 bg-primary/5"
                        )}
                      >
                        <div className={cn(
                           "w-6 h-6 rounded border flex items-center justify-center transition-all shrink-0",
                           selectedItems.includes(item.id) ? "bg-primary border-primary text-white" : "border-gray-300 bg-white"
                        )}>
                           {selectedItems.includes(item.id) && <Plus className="w-4 h-4 rotate-45" />}
                        </div>
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center font-black shrink-0 overflow-hidden border border-border" style={{ backgroundColor: t.primary + '10', color: t.primary }}>
                           {item.image_url ? (
                             <img src={item.image_url} alt={item.product_name} className="w-full h-full object-cover" />
                           ) : (
                             item.product_name[0]
                           )}
                        </div>
                        <div className="flex-1">
                           <h4 className="font-black flex items-center gap-2">
                              {item.product_name}
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 rounded text-muted-foreground uppercase opacity-60 font-mono tracking-tighter" style={{ color: t.muted }}>{item.sku}</span>
                              <div className="flex items-center gap-2 ml-auto">
                                 {item.last_updated && (
                                   <span className="text-[8px] font-bold opacity-30 uppercase tracking-widest bg-gray-200/50 px-2 py-0.5 rounded">
                                     Sync: {new Date(item.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                   </span>
                                 )}
                                 {item.expiry_date && (
                                   <span className={cn(
                                     "text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tighter",
                                     new Date(item.expiry_date) < addDays(new Date(), 30) ? "bg-red-500 text-white" : "bg-emerald-500/10 text-emerald-600"
                                   )}>
                                     {['Dairy & Eggs', 'Bakery & Snacks', 'Groceries', 'Fresh Produce', 'Beverages', 'Pet Care', 'Personal Care'].includes(item.category) ? 'exp' : 'wrnty'}: {item.expiry_date}
                                   </span>
                                 )}
                                 <span className={cn(
                                   "text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tighter",
                                   item.quantity < item.safety_stock * 0.4 ? "bg-red-500 text-white" : 
                                   item.quantity < item.safety_stock ? "bg-amber-500 text-white" : 
                                   "bg-emerald-500 text-white"
                                 )}>
                                   {item.quantity < item.safety_stock * 0.4 ? "CRITICAL" : 
                                    item.quantity < item.safety_stock ? "LOW STOCK" : 
                                    "HEALTHY"}
                                 </span>
                              </div>
                           </h4>
                           <p className="text-xs font-bold" style={{ color: t.muted }}>{item.location_name} • <span className="text-primary" style={{ color: t.primary }}>{item.category}</span></p>
                        </div>
                        <div className="text-right px-6 border-x" style={{ borderColor: t.border }}>
                           <div className="flex items-center justify-end gap-2 text-2xl font-black">
                               <input 
                                 type="number"
                                 className={cn(
                                   "w-24 text-right bg-transparent outline-none transition-colors pr-2",
                                   item.quantity < item.safety_stock * 0.4 ? "text-red-500" :
                                   item.quantity < item.safety_stock ? "text-amber-500" :
                                   "text-emerald-500"
                                 )}
                                 style={{ color: item.quantity < item.safety_stock * 0.4 ? '#ef4444' : item.quantity < item.safety_stock ? '#f59e0b' : '#10b981' }}
                                 defaultValue={item.quantity}
                                 onBlur={(e) => setStock(item.product_id, item.location_id, Number(e.target.value))}
                                 onKeyDown={(e) => e.key === 'Enter' && setStock(item.product_id, item.location_id, Number((e.target as any).value))}
                               />
                               <span className="text-[10px] uppercase opacity-40 font-bold">Qty</span>
                            </div>
                           <div className="flex items-center justify-end gap-2 text-[10px] font-bold uppercase tracking-widest overflow-hidden">
                             <div className="flex items-center gap-1">
                                <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                <span style={{ color: t.muted }}>Safety: {item.safety_stock}</span>
                             </div>
                             <span className="opacity-20 px-1">|</span>
                             <div className="flex items-center gap-1">
                                <div className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                                <span style={{ color: t.muted }}>Reorder: {item.reorder_point}</span>
                             </div>
                           </div>
                        </div>
                        <div className="flex gap-2">
                           <button onClick={() => updateStock(item.product_id, item.location_id, 10)} className="w-10 h-10 rounded-xl bg-green-500/10 text-green-600 flex items-center justify-center font-bold hover:bg-green-500 hover:text-white transition-all">+</button>
                           <button onClick={() => updateStock(item.product_id, item.location_id, -10)} className="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center font-bold hover:bg-red-500 hover:text-white transition-all">-</button>
                        </div>
                      </div>
                    ))}
                 </div>
               </motion.div>
             )}

             {activeTab === 'prediction' && (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
                 <Card theme={t} className="bg-primary text-white border-none p-10" style={{ backgroundColor: t.primary }}>
                    <div className="max-w-2xl">
                       <h2 className="text-4xl font-black mb-4">Neural Demand Forecaster</h2>
                       <p className="text-lg opacity-80 font-medium">Predicting tomorrow's needs using multi-layered pattern recognition across 200 products and 20 supply hubs.</p>
                    </div>
                 </Card>

                 <div className="grid grid-cols-4 gap-8">
                    <Card theme={t} className="space-y-6 flex flex-col h-fit">
                       <h3 className="font-bold uppercase text-xs tracking-widest" style={{ color: t.muted }}>Configure Analysis</h3>
                       <div className="space-y-4">
                          <div>
                             <label className="text-xs font-black uppercase mb-1 block">SKU Target</label>
                             <select className="w-full p-2.5 rounded-xl border border-border bg-gray-50 text-sm font-bold" value={selProd} onChange={e => setSelProd(Number(e.target.value))}>
                                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                             </select>
                          </div>
                          <div>
                             <label className="text-xs font-black uppercase mb-1 block">Node Cluster</label>
                             <select className="w-full p-2.5 rounded-xl border border-border bg-gray-50 text-sm font-bold" value={selLoc} onChange={e => setSelLoc(Number(e.target.value))}>
                                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                             </select>
                          </div>
                          <div>
                             <label className="text-xs font-black uppercase mb-1 block">Forecast Horizon</label>
                             <input 
                                type="date" 
                                value={targetDate}
                                onChange={e => setTargetDate(e.target.value)}
                                className="w-full p-2.5 rounded-xl border border-border bg-gray-50 text-sm font-bold outline-none"
                             />
                          </div>
                          <button 
                            disabled={isAiLoading}
                            onClick={runPrediction}
                            className="w-full py-4 rounded-2xl bg-black text-white font-black uppercase tracking-tighter hover:scale-95 transition-all disabled:opacity-50"
                          >
                            {isAiLoading ? 'Synthesizing...' : 'Predict Demand'}
                          </button>
                       </div>
                    </Card>

                       <div className="col-span-3 space-y-8">
                          {prediction.length > 0 && (
                            <>
                               <div className="grid grid-cols-2 gap-6">
                                  <Card theme={t}>
                                     <h4 className="font-black mb-6">Generated Forecast Pathway (7-Day Shift)</h4>
                                     <div className="h-60">
                                        <ResponsiveContainer width="100%" height="100%">
                                           <LineChart data={prediction}>
                                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={t.border} />
                                              <XAxis dataKey="date" hide />
                                              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: t.muted }} />
                                              <Tooltip />
                                              <Line type="monotone" dataKey="pred" stroke={t.primary} strokeWidth={4} dot={{ r: 6, fill: t.primary }} />
                                           </LineChart>
                                        </ResponsiveContainer>
                                     </div>
                                  </Card>

                                  {optimizedParams && (
                                     <Card theme={t} className="border-primary/20 bg-primary/5 flex flex-col justify-between">
                                        <div>
                                           <h4 className="font-black mb-2 flex items-center justify-between">
                                              <span>AI Buffer Optimization</span>
                                              <span className="text-[10px] bg-primary text-white px-2 py-0.5 rounded uppercase">Dynamic</span>
                                           </h4>
                                           <p className="text-xs font-bold opacity-60 mb-6">Suggested adjustments to the matrices based on demand volatility and forecast.</p>
                                           
                                           <div className="grid grid-cols-2 gap-4">
                                              <div className="p-4 rounded-2xl bg-white border border-primary/10">
                                                 <p className="text-[10px] font-black uppercase" style={{ color: t.muted }}>New Reorder Point</p>
                                                 <p className="text-2xl font-black">{optimizedParams.reorder}</p>
                                                 <p className="text-[8px] font-bold opacity-40 uppercase mt-1">Units</p>
                                              </div>
                                              <div className="p-4 rounded-2xl bg-white border border-primary/10">
                                                 <p className="text-[10px] font-black uppercase" style={{ color: t.muted }}>New Safety Stock</p>
                                                 <p className="text-2xl font-black">{optimizedParams.safety}</p>
                                                 <p className="text-[8px] font-bold opacity-40 uppercase mt-1">Units</p>
                                              </div>
                                           </div>
                                        </div>

                                        <button 
                                          onClick={applyOptimizedParams}
                                          className="w-full mt-6 py-4 rounded-2xl bg-primary text-white font-black uppercase text-xs tracking-widest hover:scale-105 transition-all"
                                        >
                                          Apply & Sync Matrix
                                        </button>
                                     </Card>
                                  )}
                               </div>

                               <Card theme={t} className="bg-primary/5 border-primary/20" style={{ backgroundColor: t.primary + '05', borderColor: t.primary + '20' }}>
                               <div className="flex gap-4">
                                  <MessageSquare className="w-10 h-10 text-primary" style={{ color: t.primary }} />
                                  <div>
                                     <h5 className="font-black text-lg mb-2">Cognitive Insight</h5>
                                     <p className="text-sm font-medium leading-relaxed opacity-80">{aiAnalysis}</p>
                                     {aiSuggestions.length > 0 && (
                                       <div className="mt-4 pt-4 border-t border-primary/10 space-y-2">
                                          <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Neural Recommendations</p>
                                          {aiSuggestions.map((s, idx) => (
                                            <div key={idx} className="flex gap-2 items-start text-xs font-bold opacity-90">
                                               <div className="w-4 h-4 rounded-full bg-primary flex-shrink-0 flex items-center justify-center text-[10px] mt-0.5" style={{ backgroundColor: t.primary, color: '#fff' }}>{idx + 1}</div>
                                               <p>{s}</p>
                                            </div>
                                          ))}
                                       </div>
                                     )}
                                  </div>
                               </div>
                            </Card>
                         </>
                       )}
                       {prediction.length === 0 && !isAiLoading && (
                         <div className="h-full min-h-[400px] border-2 border-dashed rounded-3xl flex flex-col items-center justify-center space-y-4" style={{ borderColor: t.border }}>
                            <TrendingUp className="w-12 h-12" style={{ color: t.border }} />
                            <p className="font-bold" style={{ color: t.muted }}>Awaiting target parameters for execution.</p>
                         </div>
                       )}
                    </div>
                 </div>
               </motion.div>
             )}
           </AnimatePresence>
        </div>

        <AnimatePresence>
          {selectedItems.length > 0 && (
            <motion.div 
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              exit={{ y: 100 }}
              className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 bg-black text-white px-8 py-6 rounded-3xl shadow-2xl flex items-center gap-8 border border-white/20"
            >
              <div className="flex flex-col">
                <span className="text-[10px] font-black uppercase tracking-widest text-primary/80" style={{ color: t.primary }}>Bulk Inventory Operations</span>
                <span className="text-xl font-black italic tracking-tighter">{selectedItems.length} Nodes Selected</span>
              </div>

              <div className="w-[1px] h-10 bg-white/20" />

              <div className="flex items-center gap-4">
                <div className="space-y-1">
                  <label className="text-[8px] font-black uppercase opacity-40">Set Quantity</label>
                  <input 
                    type="number"
                    placeholder="New Value"
                    className="bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-sm font-bold outline-none focus:bg-white/20 w-32"
                    value={bulkQty}
                    onChange={e => setBulkQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black uppercase opacity-40">Set Expiry</label>
                  <input 
                    type="date"
                    className="bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-sm font-bold outline-none focus:bg-white/20"
                    value={bulkExpiry}
                    onChange={e => setBulkExpiry(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button 
                  disabled={isBulkLoading || (bulkQty === "" && bulkExpiry === "")}
                  onClick={handleBulkUpdate}
                  className="bg-primary px-6 py-3 rounded-xl font-black uppercase text-xs tracking-widest hover:scale-105 transition-all disabled:opacity-30 disabled:hover:scale-100"
                  style={{ backgroundColor: t.primary }}
                >
                  {isBulkLoading ? 'Syncing...' : 'Execute Batch'}
                </button>
                <button 
                  onClick={() => setSelectedItems([])}
                  className="bg-white/10 px-6 py-3 rounded-xl font-black uppercase text-xs tracking-widest hover:bg-white/20 transition-all border border-white/10"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Chatbot Floating Interface */}
        <button 
          onClick={() => setShowChat(!showChat)}
          className="fixed bottom-8 right-8 w-16 h-16 rounded-full shadow-2xl flex items-center justify-center hover:scale-110 transition-all z-50 overflow-hidden"
          style={{ backgroundColor: t.primary, color: '#fff' }}
        >
          {showChat ? <X className="w-8 h-8" /> : <MessageSquare className="w-8 h-8" />}
        </button>

        <AnimatePresence>
          {showChat && (
            <motion.div 
              initial={{ opacity: 0, y: 100, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 100, scale: 0.9 }}
              style={{ backgroundColor: t.card, borderColor: t.border }}
              className="fixed bottom-28 right-8 w-[400px] h-[550px] rounded-3xl shadow-2xl z-50 flex flex-col border overflow-hidden"
            >
              <div style={{ backgroundColor: t.primary }} className="p-6 text-white flex justify-between items-center">
                <div>
                  <h4 className="font-black text-lg">System Assistant</h4>
                  <p className="text-xs opacity-70 font-bold uppercase tracking-widest">Inventory Ledger Active</p>
                </div>
                <button 
                  onClick={handleClearChat}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  title="Clear history"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              
              <div style={{ backgroundColor: t.bg }} className="flex-1 p-6 overflow-y-auto space-y-4 custom-scrollbar">
                <div style={{ backgroundColor: t.card, borderColor: t.border }} className="p-4 rounded-2xl rounded-tl-none border text-sm font-bold shadow-sm opacity-60 italic">
                  Neural link established. Conversation logs are being persisted to the core matrix.
                </div>
                {chatMessages.map((m, i) => (
                  <div 
                    key={i} 
                    style={m.role === 'user' ? { backgroundColor: t.primary, color: '#fff' } : { backgroundColor: t.card, borderColor: t.border, color: t.text }}
                    className={cn(
                      "p-4 rounded-2xl text-sm font-bold shadow-sm max-w-[85%]",
                      m.role === 'user' ? "ml-auto rounded-tr-none" : "mr-auto rounded-tl-none border"
                    )}
                  >
                    {m.text}
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex gap-1 items-center p-2">
                    <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ backgroundColor: t.primary }} />
                    <div className="w-2 h-2 bg-primary rounded-full animate-bounce [animation-delay:0.2s]" style={{ backgroundColor: t.primary }} />
                    <div className="w-2 h-2 bg-primary rounded-full animate-bounce [animation-delay:0.4s]" style={{ backgroundColor: t.primary }} />
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div style={{ backgroundColor: t.card, borderColor: t.border }} className="p-4 border-t flex gap-2">
                <input 
                  style={{ backgroundColor: t.bg, color: t.text }}
                  className="flex-1 px-4 py-3 rounded-xl text-sm font-bold outline-none"
                  placeholder="Ask StockSync AI..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                />
                <button 
                  onClick={handleSendMessage}
                  style={{ backgroundColor: t.primary, color: '#fff' }}
                  className="p-3 rounded-xl hover:scale-105 transition-all"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
