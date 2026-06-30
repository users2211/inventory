// server.js
const express = require('express');
const cors = require('cors');
const { 
    updateAccountStatus, 
    getAccountOrders, 
    confirmOrder,
    createOrder, 
    getDashboardData 
} = require('./state');

const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve the client script so Roblox executors can download it directly via game:HttpGet
app.use(express.static(path.join(__dirname, '../client')));

// --- Client Script Endpoints ---

// POST /api/update-status
// Expected payload: { accountId: string, inventory: array, mailsSentToday: number }
app.post('/api/update-status', (req, res) => {
    const { accountId, inventory, mailsSentToday } = req.body;
    
    if (!accountId) {
        return res.status(400).json({ error: 'accountId is required' });
    }

    updateAccountStatus(accountId, inventory, mailsSentToday);
    res.json({ success: true });
});

// POST /api/confirm-order
// Expected payload: { orderId: string, accountId: string, amountSent: number, error: string|null }
app.post('/api/confirm-order', (req, res) => {
    const { orderId, accountId, amountSent, error } = req.body;
    
    if (!orderId || !accountId) {
        return res.status(400).json({ error: 'orderId and accountId are required' });
    }

    const result = confirmOrder(orderId, accountId, Number(amountSent), error);
    res.json(result);
});

// GET /api/get-orders
// Expected query: ?accountId=string
app.get('/api/get-orders', (req, res) => {
    const { accountId } = req.query;
    
    if (!accountId) {
        return res.status(400).json({ error: 'accountId is required in query string' });
    }

    const orders = getAccountOrders(accountId);
    res.json({ orders });
});

// --- Web Dashboard Endpoints ---

// GET /api/dashboard
// Returns all accounts and total items
app.get('/api/dashboard', (req, res) => {
    const data = getDashboardData();
    res.json(data);
});

// POST /api/create-order
// Expected payload: { totalItems: number, recipient: string, itemName: string, category: string }
app.post('/api/create-order', (req, res) => {
    const { totalItems, recipient, itemName, category } = req.body;
    
    if (!totalItems || !recipient || !itemName || !category) {
        return res.status(400).json({ error: 'totalItems, recipient, itemName, and category are required' });
    }

    const result = createOrder(Number(totalItems), recipient, itemName, category);
    res.json(result);
});

app.listen(PORT, () => {
    console.log(`Inventory Management Backend running on http://localhost:${PORT}`);
});
