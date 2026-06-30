// state.js
// In-memory state management for multi-account tracking

const accounts = {};
const pendingTasks = {}; // account_id -> array of tasks
const activeOrders = {}; // orderId -> order details

// Unique order ID generator
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substring(2);

function updateAccountStatus(accountId, inventory, mailsSentToday) {
    accounts[accountId] = {
        accountId,
        inventory: inventory || [], // Expected array of { Category, Key, Count }
        mailsSentToday: mailsSentToday || 0,
        lastSeen: Date.now()
    };
    if (!pendingTasks[accountId]) {
        pendingTasks[accountId] = [];
    }
}

function getAccountOrders(accountId) {
    if (!pendingTasks[accountId]) return [];
    const tasks = [...pendingTasks[accountId]];
    pendingTasks[accountId] = [];
    
    // Update live order statuses to MAILING for picked up tasks
    tasks.forEach(task => {
        if (activeOrders[task.orderId]) {
            const assignment = activeOrders[task.orderId].accountsAssigned.find(a => a.accountId === accountId);
            if (assignment && assignment.status === 'PENDING') {
                assignment.status = 'MAILING...';
            }
        }
    });
    
    return tasks;
}

function confirmOrder(orderId, accountId, amountSent, error) {
    const order = activeOrders[orderId];
    if (!order) return { success: false, error: 'Order not found' };

    const assignment = order.accountsAssigned.find(a => a.accountId === accountId);
    if (!assignment) return { success: false, error: 'Assignment not found' };

    assignment.sentAmount += amountSent;
    
    // Optimistically update account mails based on batches sent (approx 1 mail per 9999 items, simplified)
    // The actual agent will sync this on next ping anyway.
    
    if (assignment.sentAmount >= assignment.assignedAmount || error) {
        assignment.status = 'COMPLETE';
    }

    // Check if entire order is complete
    const allComplete = order.accountsAssigned.every(a => a.status === 'COMPLETE');
    if (allComplete) {
        order.status = 'COMPLETE';
    }

    return { success: true };
}

function createOrder(totalItems, recipient, itemName, category) {
    let remainingToDistribute = totalItems;
    
    // Find accounts with this item and capacity
    const availableAccounts = Object.values(accounts).filter(
        acc => acc.mailsSentToday < 50 && acc.inventory.some(item => item.Key === itemName && item.Count > 0)
    );

    let itemsDistributed = 0;
    const orderId = generateId();
    const accountsAssigned = [];

    for (const acc of availableAccounts) {
        if (remainingToDistribute <= 0) break;

        const inventoryItem = acc.inventory.find(i => i.Key === itemName);
        const amountToSend = Math.min(inventoryItem.Count, remainingToDistribute);
        
        pendingTasks[acc.accountId].push({
            orderId,
            target: recipient,
            amount: amountToSend,
            itemName: itemName,
            category: category
        });

        accountsAssigned.push({
            accountId: acc.accountId,
            assignedAmount: amountToSend,
            sentAmount: 0,
            status: 'PENDING'
        });

        remainingToDistribute -= amountToSend;
        itemsDistributed += amountToSend;
        
        // Optimistic local deduct so concurrent orders don't double spend
        inventoryItem.Count -= amountToSend;
    }

    // Register active order
    activeOrders[orderId] = {
        id: orderId,
        itemName,
        category,
        requestedAmount: totalItems,
        target: recipient,
        status: remainingToDistribute <= 0 ? 'PROCESSING' : 'PARTIAL_PROCESSING',
        accountsAssigned
    };

    return {
        success: remainingToDistribute <= 0,
        orderId,
        requested: totalItems,
        distributed: itemsDistributed,
        remaining: remainingToDistribute
    };
}

function getDashboardData() {
    const accountsList = Object.values(accounts);
    
    // Calculate Global Aggregates
    let totalSheckles = 0;
    let totalSeeds = 0;
    let totalGears = 0;
    
    // Also build a global inventory map for the live search
    const globalInventory = {};

    accountsList.forEach(acc => {
        acc.inventory.forEach(item => {
            // Aggregate global counts
            if (item.Key.toLowerCase() === 'sheckles') totalSheckles += item.Count;
            else if (item.Key.toLowerCase().includes('seed')) totalSeeds += item.Count;
            else if (item.Key.toLowerCase().includes('gear')) totalGears += item.Count;
            
            // Map global items
            const itemKey = item.Key + '|' + item.Category;
            if (!globalInventory[itemKey]) {
                globalInventory[itemKey] = {
                    Key: item.Key,
                    Category: item.Category,
                    Count: 0
                };
            }
            globalInventory[itemKey].Count += item.Count;
        });
    });

    return {
        accounts: accountsList,
        globalStats: {
            totalSheckles,
            totalSeeds,
            totalGears,
            online: accountsList.filter(a => (Date.now() - a.lastSeen) < 60000).length,
            offline: accountsList.filter(a => (Date.now() - a.lastSeen) >= 60000).length
        },
        globalInventory: Object.values(globalInventory),
        activeOrders: Object.values(activeOrders)
    };
}

module.exports = {
    updateAccountStatus,
    getAccountOrders,
    confirmOrder,
    createOrder,
    getDashboardData
};
