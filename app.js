const modal = document.getElementById("modal");
const editFields = document.getElementById("editFields");
const editStatus = document.getElementById("editStatus");
const pageTitle = document.getElementById("page-title"); 
// REMOVED: const clientSelector = document.getElementById("clientSelector"); 
const editClientSelector = document.getElementById("editClient");
const pendingCountBadge = document.getElementById("pending-count");


// ===== GLOBAL STATE & CONSTANTS ADDED/MODIFIED =====
const ROLE_ADMIN = "admin";
const ROLE_CLIENT = "client";

const CLIENT_STATUS = {
    PENDING: "PENDING",
    APPROVED: "APPROVED",
    BLOCKED: "BLOCKED"
};

const userRole = localStorage.getItem("role") || ROLE_ADMIN;
const clientId = localStorage.getItem("clientId");

let currentFilter = { roblox: 'ALL', ml: 'ALL', client: 'ALL' }; // MODIFIED: Added client filter

// ===== AUTH & INITIALIZATION (MODIFIED) =====
if (localStorage.getItem("login") !== "true") {
  location.href = "login.html";
}

function logout() {
  localStorage.removeItem("login");
  localStorage.removeItem("role");
  localStorage.removeItem("clientId");
  location.href = "login.html"; // Redirect to login page
}

// Check role and update UI accordingly
document.addEventListener('DOMContentLoaded', () => {
    // Hide admin-only elements for clients
    if (userRole === ROLE_CLIENT) {
        document.querySelectorAll('.admin-only').forEach(el => el.style.display = 'none');
        // Update profile name
        document.getElementById("profile-name").textContent = clientId;
        document.querySelector('.profile').title = "Client";
        // Show default client page
        showPage('roblox'); 
    } else {
        // Admin: Initialize admin views
        document.getElementById("profile-name").textContent = "Admin";
        document.querySelector('.profile').title = "Admin";
        updatePendingCount(); // Update badge on load
        populateClientSelectors(); // Populate dropdowns
        setClientFilter('ALL'); // Initialize client filter
        // Manually show the filter for the default page (Dashboard has no filter)
    }
});


// ===== CLIENT MANAGEMENT (REFRACTORED) =====
let clients = JSON.parse(localStorage.getItem("clients") || "[]");

function saveClients() {
    localStorage.setItem("clients", JSON.stringify(clients));
    updatePendingCount();
}

function updatePendingCount() {
    if (userRole === ROLE_ADMIN) {
        const pendingCount = clients.filter(c => c.status === CLIENT_STATUS.PENDING).length;
        pendingCountBadge.textContent = pendingCount > 0 ? pendingCount : '';
        pendingCountBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
    }
}

// NEW: Admin action to approve a pending client
function approveClient(index) {
    if (userRole !== ROLE_ADMIN) return;
    clients[index].status = CLIENT_STATUS.APPROVED;
    clients[index].dateJoined = new Date().toISOString(); // Update join date upon approval
    saveClients();
    renderPendingClients();
    renderClients();
    populateClientSelectors();
    alertToast(`Client ${clients[index].facebookId} Approved!`);
    showPage('client-list'); // Auto-switch to client list after approval
}

// NEW: Admin action to decline a pending client
function declineClient(index) {
    if (userRole !== ROLE_ADMIN) return;
    if (confirm(`Are you sure you want to decline and remove client ${clients[index].facebookId}?`)) {
        clients.splice(index, 1);
        saveClients();
        renderPendingClients();
        alertToast("Client Request Declined and Removed.");
    }
}

// NEW: Renders the list of clients with status PENDING
function renderPendingClients() {
    if (userRole !== ROLE_ADMIN) return;
    const pendingBody = document.getElementById("pendingClientsTableBody");
    pendingBody.innerHTML = "";

    // Filter to get only PENDING clients and their original index
    const pendingClients = clients
        .map((c, index) => ({ ...c, originalIndex: index }))
        .filter(c => c.status === CLIENT_STATUS.PENDING);

    pendingClients.forEach(c => {
        const row = document.createElement("tr");
        const date = new Date(c.dateJoined).toLocaleDateString();
        
        const actionButton = `
            <button class="btn-primary" onclick="approveClient(${c.originalIndex})">
                <i class="fa fa-check"></i> Approve
            </button>
            <button class="btn-danger" onclick="declineClient(${c.originalIndex})">
                <i class="fa fa-times"></i> Decline
            </button>
        `;

        row.innerHTML = `
            <td>${c.facebookId}</td>
            <td>${date}</td>
            <td>${actionButton}</td>
        `;
        pendingBody.appendChild(row);
    });
    
    if (pendingClients.length === 0) {
        pendingBody.innerHTML = '<tr><td colspan="3" class="muted" style="text-align:center;">No pending requests.</td></tr>';
    }
}


// MODIFIED: Renders the list of clients with status APPROVED or BLOCKED, now uses currentFilter.client
function renderClients() {
    if (userRole !== ROLE_ADMIN) return;
    const clientListBody = document.getElementById("clientListTable");
    clientListBody.innerHTML = "";

    // Filter clients based on APPROVED/BLOCKED AND the new client filter
    const activeClients = clients
        .map((c, index) => ({ ...c, originalIndex: index }))
        .filter(c => 
            (c.status === CLIENT_STATUS.APPROVED || c.status === CLIENT_STATUS.BLOCKED) &&
            (currentFilter.client === 'ALL' || c.status === currentFilter.client)
        );

    activeClients.forEach(c => {
        const row = document.createElement("tr");
        const date = new Date(c.dateJoined).toLocaleDateString();
        const statusClass = c.status === CLIENT_STATUS.APPROVED ? 'DONE' : 'CANCELLED'; // Reusing status colors
        const statusBadge = `<span class="${statusClass}">${c.status}</span>`;
        
        const isBlocked = c.status === CLIENT_STATUS.BLOCKED;
        
        // Unblock button now triggers permanent removal
        const unblockButtonText = isBlocked ? 'Unblock (Remove Client)' : 'Block';
        const unblockButtonClass = isBlocked ? 'btn-primary' : 'btn-danger';
        const unblockIcon = isBlocked ? 'lock-open' : 'user-slash';

        const actionButton = `
            <button class="btn-ghost ${unblockButtonClass}" 
                    onclick="toggleBlock(${c.originalIndex})">
                <i class="fa fa-${unblockIcon}"></i> ${unblockButtonText}
            </button>
            <button class="btn-danger" onclick="removeClient(${c.originalIndex})">
                <i class="fa fa-trash"></i> Remove
            </button>
        `;

        row.innerHTML = `
            <td>${c.facebookId}</td>
            <td>${statusBadge}</td>
            <td>${date}</td>
            <td>${actionButton}</td>
        `;
        clientListBody.appendChild(row);
    });
    
    if (activeClients.length === 0) {
        const msg = currentFilter.client === 'ALL' 
            ? 'No approved or blocked clients.' 
            : `No clients with status ${currentFilter.client}.`;
        clientListBody.innerHTML = `<tr><td colspan="4" class="muted" style="text-align:center;">${msg}</td></tr>`;
    }
}

// MODIFIED: Toggle block status - Implements automatic removal upon unblock
function toggleBlock(index) {
    if (userRole !== ROLE_ADMIN) return;
    const isBlocked = clients[index].status === CLIENT_STATUS.BLOCKED;
    const clientFbId = clients[index].facebookId;
    
    // Block action: Changes status to BLOCKED
    if (!isBlocked) {
        clients[index].status = CLIENT_STATUS.BLOCKED;
        alertToast(`Client ${clientFbId} Blocked. Access revoked.`);
    } else {
        // Unblock action: AUTOMATICALLY REMOVE CLIENT FROM SYSTEM
        clients.splice(index, 1); // Remove the client from the array
        alertToast(`Client ${clientFbId} Unblocked and automatically removed from the system.`);
    }
    
    saveClients();
    renderClients();
    populateClientSelectors(); // Update client dropdowns
}

// MODIFIED: Remove client (irrevocably deletes them) - KEPT FOR TRASH BUTTON
function removeClient(index) {
    if (userRole !== ROLE_ADMIN) return;
    if (confirm(`Are you sure you want to permanently remove client ${clients[index].facebookId}? This cannot be undone.`)) {
        clients.splice(index, 1);
        saveClients();
        renderClients();
        populateClientSelectors();
        alertToast("Client Removed.");
    }
}

// Populate the client dropdowns for Edit Transactions (Only Approved clients)
function populateClientSelectors() {
    if (userRole !== ROLE_ADMIN) return;
    // Only populating editClientSelector now
    const select = editClientSelector;
    
    // Clear all except the default option
    while (select.options.length > 1) {
        select.remove(1);
    }

    clients.filter(c => c.status === CLIENT_STATUS.APPROVED).forEach(c => {
        const opt = document.createElement("option");
        opt.value = c.facebookId;
        opt.textContent = c.facebookId;
        select.appendChild(opt);
    });
}


// ===== PAGE SWITCHING (MODIFIED FOR ROLE ACCESS AND FILTER VISIBILITY) =====
const pages = document.querySelectorAll(".page");

function showPage(pageId) {
    
    // Get filter elements
    const clientFilter = document.getElementById('client-list-filters');
    const robloxFilter = document.getElementById('roblox-filters');
    const mlFilter = document.getElementById('ml-filters');

    // NEW: Hide all filters first for clean switching
    if (clientFilter) clientFilter.style.display = 'none';
    if (robloxFilter) robloxFilter.style.display = 'none';
    if (mlFilter) mlFilter.style.display = 'none';
    
    // Client access control
    if (userRole === ROLE_CLIENT) {
        const allowedClientPages = ['dashboard', 'roblox', 'ml'];
        if (!allowedClientPages.includes(pageId)) {
            alertToast("Access Denied.");
            return;
        }
        if (pageId === 'roblox' || pageId === 'ml') {
            // Client must see all their transactions, regardless of admin filter setting
            setFilter(pageId, 'ALL'); 
        }
    } else if (userRole === ROLE_ADMIN) {
        if (pageId === 'client-list') {
            setClientFilter(currentFilter.client); // Re-apply current filter state
            if (clientFilter) clientFilter.style.display = 'flex'; // SHOW BLOCKLIST FILTER
        } else if (pageId === 'pending-requests') {
            renderPendingClients();
        } else if (pageId === 'roblox') {
            if (robloxFilter) robloxFilter.style.display = 'flex'; // Show Roblox filter
        } else if (pageId === 'ml') {
            if (mlFilter) mlFilter.style.display = 'flex'; // Show ML filter
        }
    }
    
    pages.forEach(p => p.classList.remove("active"));
    document.getElementById(pageId).classList.add("active");

    navItems.forEach(item => item.classList.remove('active'));
    const activeNavItem = document.querySelector(`.nav-item[data-page="${pageId}"]`);
    if (activeNavItem) {
        activeNavItem.classList.add('active');
    }

    // Update Page Title
    if (pageTitle) {
        const titleSpan = activeNavItem ? activeNavItem.querySelector('span') : null;
        pageTitle.textContent = titleSpan ? titleSpan.textContent : (activeNavItem ? pageId.charAt(0).toUpperCase() + pageId.slice(1) : 'Dashboard');
    }

    // Reset filters when switching main pages (optional, but safer)
    if (pageId === 'roblox') {
        setFilter('roblox', currentFilter.roblox);
    } else if (pageId === 'ml') {
        setFilter('ml', currentFilter.ml);
    } else if (pageId === 'dashboard') {
        pageTitle.textContent = 'Dashboard';
    }
}

// --- Sidebar/Dark Mode/Filter Logic (kept from previous changes) ---

const htmlElement = document.documentElement;
const sidebarDarkModeToggle = document.getElementById('sidebarDarkModeToggle');
function updateDarkModeIcon(isDark) {
    const iconClass = `fa fa-${isDark ? 'sun' : 'moon'}`;
    const text = isDark ? 'Toggle Light Mode' : 'Toggle Dark Mode';
    if (sidebarDarkModeToggle) {
        sidebarDarkModeToggle.innerHTML = `<i class="${iconClass}"></i> <span>${text}</span>`;
    }
}

function toggleDarkMode() {
    const isDark = htmlElement.classList.toggle('dark-mode');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    updateDarkModeIcon(isDark);
}

(function() {
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    let isDark = savedTheme === 'dark' || (savedTheme === null && prefersDark);
    
    if (isDark) {
        htmlElement.classList.add('dark-mode');
    }
    updateDarkModeIcon(isDark);
})();

const sidebar = document.getElementById("sidebar");
const navItems = document.querySelectorAll(".nav-item");

function toggleSidebar() {
    const isMobile = window.innerWidth <= 900;

    if (isMobile) {
        sidebar.classList.toggle('mobile-open');
    } else {
        const isCollapsed = !sidebar.classList.contains('collapsed');
        sidebar.classList.toggle('collapsed', isCollapsed);
        document.body.classList.toggle('sidebar-collapsed', isCollapsed);
        localStorage.setItem('sidebar-collapsed', isCollapsed);
    }
}

navItems.forEach(item => {
    item.addEventListener('click', () => {
        if (window.innerWidth <= 900) {
            sidebar.classList.remove('mobile-open');
        }
    });
});

window.addEventListener('resize', () => {
    const isMobile = window.innerWidth <= 900;
    
    if (!isMobile) {
        sidebar.classList.remove('mobile-open');
        const isCollapsed = localStorage.getItem('sidebar-collapsed') === 'true';
        sidebar.classList.toggle('collapsed', isCollapsed);
        document.body.classList.toggle('sidebar-collapsed', isCollapsed);
    } else {
        if (!sidebar.classList.contains('mobile-open')) {
            sidebar.classList.remove('collapsed');
            document.body.classList.remove('sidebar-collapsed');
        }
    }
});
document.addEventListener('DOMContentLoaded', () => {
    if (window.innerWidth > 900) {
        const isCollapsed = localStorage.getItem('sidebar-collapsed') === 'true';
        sidebar.classList.toggle('collapsed', isCollapsed);
        document.body.classList.toggle('sidebar-collapsed', isCollapsed);
    }
});

function setFilter(game, status) {
    // Only allow admin to change filters
    if (userRole === ROLE_ADMIN) {
        currentFilter[game] = status;
    }

    // Update active state on the filter buttons
    const filterButtons = document.querySelectorAll(`#${game}-filters .btn-filter`);
    filterButtons.forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-filter') === status) {
            btn.classList.add('active');
        }
    });

    // Re-render the relevant table
    render();
}

// NEW: Client list filter function
function setClientFilter(status) {
    if (userRole === ROLE_ADMIN) {
        currentFilter.client = status;
    }

    // Update active state on the filter buttons
    const filterButtons = document.querySelectorAll(`#client-list-filters .btn-filter`);
    filterButtons.forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-filter') === status) {
            btn.classList.add('active');
        }
    });
    
    // Re-render the client list table
    renderClients();
}


// ===== TRANSACTION DATA & RENDER (MODIFIED FOR CLIENT FILTERING) =====
let transactions = JSON.parse(localStorage.getItem("transactions") || "[]");

const statusMap = {
    UNPENDING: "UNPENDING",
    PROCESSING: "PROCESSING",
    DONE: "DONE",
    DELAYED: "DELAYED",
    CANCELLED: "CANCELLED"
};

// Define game-specific allowed statuses for the Add Transaction form
const ROBLOX_ADD_STATUSES = Object.values(statusMap); // All statuses for Roblox
const ML_ADD_STATUSES = ["PROCESSING", "DONE"]; // Only PROCESSING and DONE for ML as requested (for ADD)

// Define game-specific allowed statuses for the Edit Transaction modal
const ROBLOX_EDIT_STATUSES = Object.values(statusMap); // All statuses for Roblox
const ML_EDIT_STATUSES_RESTRICTED = ["PROCESSING", "DONE"];


// NEW: Helper function to populate a select element with a specific list of statuses
function populateStatusSelect(selectElement, allowedStatuses) {
    selectElement.innerHTML = ''; // Clear existing options
    allowedStatuses.forEach(status => {
        const opt = document.createElement("option");
        opt.value = status;
        opt.textContent = status;
        selectElement.appendChild(opt);
    });
}


// Populate Add Status Dropdown 
const statusSelect = document.getElementById("status");
populateStatusSelect(statusSelect, ROBLOX_ADD_STATUSES);


// Populate Edit Status Dropdown (This will be cleared and repopulated in openEditModal)
const editStatusSelect = document.getElementById("editStatus");
// We can pre-populate with the full list, but it will be overridden on modal open
populateStatusSelect(editStatusSelect, ROBLOX_EDIT_STATUSES); 


// NEW: Helper function to check deadline, format time, and determine design status for Roblox PROCESSING/UNPENDING transactions
function getRobloxStatusTracking(t) {
    const now = new Date();
    const past = new Date(t.date);
    const diffInMs = now - past;
    const diffInHours = diffInMs / (1000 * 60 * 60);

    let deadlineHours = 0;
    let deadlineText = "";
    let statusClass = "TIME_OK"; // Default to OK

    if (t.status === "UNPENDING") {
        deadlineHours = 5 * 24; // 5 days
        deadlineText = "5 Days";
    } else if (t.status === "PROCESSING") {
        // Set deadline based on speed
        if (t.speed === "FAST") {
            deadlineHours = 48; // Max 2 days
            deadlineText = "1 to 2 Days";
        } else if (t.speed === "SLOW") {
            deadlineHours = 168; // Max 7 days
            deadlineText = "3 to 7 Days";
        } else if (t.speed === "MINS") {
            deadlineHours = 3; // Max 3 hours
            deadlineText = "Mins to Hours (Max 3h)";
        } else {
            return { text: "N/A", statusChange: false, statusClass: "TIME_DEFAULT" };
        }
    } else {
        // Not a trackable Roblox status
        return { text: "N/A", statusChange: false, statusClass: "TIME_DEFAULT" };
    }

    // Check for auto-done/deadline passed
    if (diffInHours >= deadlineHours) {
        return { text: "DEADLINE PASSED - Auto DONE", statusChange: true, statusClass: "TIME_EXPIRED" };
    }

    // Calculate time remaining and set status class
    const remainingMs = (deadlineHours * 3600000) - diffInMs;
    const remainingRatio = remainingMs / (deadlineHours * 3600000); 
    
    if (remainingRatio < 0.25) { 
        statusClass = "TIME_DANGER";
    } else if (remainingRatio < 0.50) { 
        statusClass = "TIME_WARN";
    } else {
        statusClass = "TIME_OK";
    }

    const remainingDays = Math.floor(remainingMs / (1000 * 60 * 60 * 24));
    const remainingHours = Math.floor((remainingMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
    
    let remainingText = [];
    
    if (remainingDays > 0) {
        remainingText.push(`${remainingDays} Day${remainingDays > 1 ? "s" : ""}`);
        // Only show hours as the secondary unit if days > 0
        if (remainingHours > 0) remainingText.push(`${remainingHours} Hrs`);
    } else if (remainingHours > 0) {
         // Show hours and minutes if less than a day
         remainingText.push(`${remainingHours} Hrs`);
         if (remainingMinutes > 0) remainingText.push(`${remainingMinutes} Mins`);
    } else {
         // Show minutes if less than an hour
         remainingText.push(`${Math.max(1, remainingMinutes)} Mins`);
    }

    return { 
        text: `Remaining: ${remainingText.slice(0, 2).join(" ")}`, 
        statusChange: false,
        statusClass: statusClass
    };
}
// Helper function to calculate time difference
function getTimeDifference(dateString) {
    const now = new Date();
    const past = new Date(dateString);
    const diffInMs = now - past;

    if (diffInMs < 0) return "0 Days"; 

    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));
    const diffInHours = Math.floor((diffInMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const diffInMinutes = Math.floor((diffInMs % (1000 * 60 * 60)) / (1000 * 60));

    if (diffInDays > 0) {
        return `${diffInDays} Day${diffInDays !== 1 ? 's' : ''}`;
    } else if (diffInHours > 0) {
        return `${diffInHours} Hrs`;
    } else if (diffInMinutes > 0) {
        return `${diffInMinutes} Mins`;
    } else {
        return "Now";
    }
}


function render() {
  const robloxBody = document.getElementById("robloxTable");
  const mlBody = document.getElementById("mlTable");
  robloxBody.innerHTML = "";
  mlBody.innerHTML = "";

  let totalCount = 0;
  let unpendingCount = 0;
  let processingCount = 0;

  transactions.forEach((t, index) => {
    // Client-side visibility filter: Only show transactions tagged to the client
    if (userRole === ROLE_CLIENT && t.clientId !== clientId) {
        return;
    }
    
    // Admin-only stats calculation
    if (userRole === ROLE_ADMIN) {
        totalCount++;
        if (t.status === "UNPENDING") unpendingCount++;
        if (t.status === "PROCESSING") processingCount++;
    }

    // Admin-only table filtering
    if (userRole === ROLE_ADMIN) {
        if (t.game === 'Roblox' && currentFilter.roblox !== 'ALL' && t.status !== currentFilter.roblox) {
            return;
        }
        if (t.game === 'ML' && currentFilter.ml !== 'ALL' && t.status !== currentFilter.ml) {
            return;
        }
    }

    const row = document.createElement("tr");
    const date = new Date(t.date).toLocaleDateString();
    
    // Calculate time passed, check deadline, and determine design status
    let timePassedText = 'N/A';
    let timeStatusClass = 'TIME_DEFAULT';

    if (t.game === "Roblox" && (t.status === "UNPENDING" || t.status === "PROCESSING")) {
        const result = getRobloxStatusTracking(t);
        timePassedText = result.text;
        timeStatusClass = result.statusClass;
        
        // Automatic Status Update to DONE if deadline passed
        if (result.statusChange) {
            t.status = "DONE";
            t.completionDate = new Date().toISOString();
            localStorage.setItem("transactions", JSON.stringify(transactions));
            // Re-render immediately to reflect the change
            render(); 
            return; // Exit current forEach iteration
        }
    } else if (t.status === 'DONE' && t.completionDate) {
        const orderDate = new Date(t.date);
        const completionDate = new Date(t.completionDate);
        const diffInMs = completionDate - orderDate;
        const diffInDays = Math.ceil(diffInMs / (1000 * 60 * 60 * 24)); 
        timePassedText = `${Math.max(1, diffInDays)} Day${diffInDays !== 1 ? 's' : ''}`; // Total time to complete
        timeStatusClass = "TIME_DONE";
    } else if (t.status !== 'DONE' && t.status !== 'CANCELLED') {
        // For ML PROCESSING, or Roblox non-tracking statuses (DELAYED)
        timePassedText = getTimeDifference(t.date); // Elapsed time
        timeStatusClass = "TIME_ELAPSED"; 
    }
    
    const timeDisplay = `<span class="time-display ${timeStatusClass}">${timePassedText}</span>`;
    
    const statusBadge = `<span class="${t.status}"><i class="fa fa-circle-dot"></i> ${t.status}</span>`;
    
    // Action button depends on role
    const actionButton = (userRole === ROLE_ADMIN || userRole === ROLE_CLIENT) ? 
        `<button onclick="openEditModal(${index})"><i class="fa fa-eye"></i> ${userRole === ROLE_ADMIN ? 'Edit' : 'View'}</button>` : 
        '';

    const clientCell = userRole === ROLE_ADMIN ? `<td>${t.clientId || 'Admin'}</td>` : '';
    const actionCell = `<td>${actionButton}</td>`;

    if (t.game === "Roblox") {
      row.innerHTML = `
        <td>${date}</td>
        <td>${t.facebook}</td>
        ${clientCell}
        <td>${t.username}</td>
        <td>${t.amount}</td>
        <td>${t.payment}</td>
        <td>${t.speed}</td>
        <td>₱${t.price}</td>
        <td>${statusBadge}</td>
        ${actionCell}
      `;
      robloxBody.appendChild(row);
    } else if (t.game === "ML") {
      row.innerHTML = `
        <td>${date}</td>
        <td>${t.facebook}</td>
        ${clientCell}
        <td>${t.username}</td>
        <td>${t.id}</td>
        <td>${t.server}</td>
        <td>${t.type}</td>
        <td>${t.paymentStatus}</td>
        <td>₱${t.price}</td>
        <td>${statusBadge}</td>
        ${actionCell}
      `;
      mlBody.appendChild(row);
    }
  });

  // Update Dashboard Stats (only for admin)
  if (userRole === ROLE_ADMIN) {
      document.getElementById("stat-total").textContent = totalCount;
      document.getElementById("stat-unpending").textContent = unpendingCount;
      document.getElementById("stat-processing").textContent = processingCount;
  } else {
      // Hide stats for client if we don't calculate client-specific stats
      document.querySelector('#dashboard .cards').innerHTML = '<p class="muted">Viewing your transaction summary.</p>';
  }
}

// Initial render, set filters, and populate client lists
render(); 
setFilter('roblox', 'ALL');
setFilter('ml', 'ALL');
if (userRole === ROLE_ADMIN) {
    populateClientSelectors();
    updatePendingCount();
    setClientFilter('ALL'); // Initialize client filter
}


// ===== ADD TRANSACTION LOGIC (MODIFIED) =====
const gameType = document.getElementById("gameType");
const gameFields = document.getElementById("gameFields");
const robloxForm = document.getElementById("robloxForm");
const mlForm = document.getElementById("mlForm");

gameType.onchange = () => {
  gameFields.classList.remove("hidden");
  robloxForm.classList.add("hidden");
  mlForm.classList.add("hidden");

  let allowedStatuses = [];
  
  if (gameType.value === "Roblox") {
    robloxForm.classList.remove("hidden");
    allowedStatuses = ROBLOX_ADD_STATUSES;
  } else if (gameType.value === "ML") {
    mlForm.classList.remove("hidden");
    allowedStatuses = ML_ADD_STATUSES; // Use the restricted list for ML
  } else {
    gameFields.classList.add("hidden");
    allowedStatuses = ROBLOX_ADD_STATUSES; // Fallback
  }
  
  // Dynamically update the status dropdown options and set default
  populateStatusSelect(statusSelect, allowedStatuses);
  statusSelect.value = allowedStatuses[0] || ''; // Set default selection
};

document.getElementById("addBtn").onclick = () => {
  if (userRole !== ROLE_ADMIN) return; // Only admin can add

  const game = gameType.value;
  const status = document.getElementById("status").value;
  // REMOVED: const selectedClient = clientSelector.value; 

  let newTransaction = {
    game: game,
    status: status,
    date: new Date().toISOString(),
    clientId: undefined // Default to Admin since the optional selector was removed
  };

  if (game === "Roblox") {
    newTransaction.facebook = document.getElementById("rbFacebook").value.trim();
    newTransaction.username = document.getElementById("rbUsername").value.trim();
    newTransaction.amount = document.getElementById("rbAmount").value.trim();
    newTransaction.payment = document.getElementById("rbPayment").value.trim();
    newTransaction.speed = document.getElementById("rbSpeed").value.trim();
    newTransaction.price = document.getElementById("rbPrice").value.trim();
  } else if (game === "ML") {
    newTransaction.facebook = document.getElementById("mlFacebook").value.trim();
    newTransaction.username = document.getElementById("mlUsername").value.trim();
    newTransaction.id = document.getElementById("mlID").value.trim();
    newTransaction.server = document.getElementById("mlServer").value.trim();
    newTransaction.type = document.getElementById("mlType").value.trim();
    newTransaction.paymentStatus = document.getElementById("mlPayment").value.trim();
    newTransaction.price = document.getElementById("mlPrice").value.trim();
  } else {
    alertToast("Please select a game.");
    return;
  }

  // Simple validation for required fields
  if (!newTransaction.facebook || !newTransaction.price || 
      (game === "Roblox" && (!newTransaction.username || !newTransaction.amount)) ||
      (game === "ML" && (!newTransaction.username || !newTransaction.id || !newTransaction.server))) {
    alertToast("Please fill out all required fields.");
    return;
  }

  if (status === 'DONE') {
      newTransaction.completionDate = new Date().toISOString();
  }

  transactions.unshift(newTransaction);
  localStorage.setItem("transactions", JSON.stringify(transactions));
  
  // Clear fields and reset form
  document.querySelectorAll('#robloxForm input, #mlForm input').forEach(input => input.value = '');
  document.getElementById("rbAmount").value = '';
  document.getElementById("rbPrice").value = '';
  document.getElementById("mlPrice").value = '';
  gameType.value = '';
  // REMOVED: clientSelector.value = ''; // Reset client selector
  gameFields.classList.add("hidden");

  render();
  alertToast("Transaction Added! 🚀");
};


// ===== EDIT MODAL LOGIC (MODIFIED) =====
let editIndex = -1;

function openEditModal(index) {
  editIndex = index;
  const t = transactions[index];
  editFields.innerHTML = "";
  
  // --- START OF STATUS OPTIONS LOGIC ---
  const isML = t.game === "ML";
  const statusOptions = isML ? ML_EDIT_STATUSES_RESTRICTED : ROBLOX_EDIT_STATUSES;
  
  // 1. Repopulate the editStatus dropdown with the correct list
  populateStatusSelect(editStatus, statusOptions);
  
  // 2. Set the current status.
  if (statusOptions.includes(t.status)) {
    editStatus.value = t.status;
  } else {
    // If the transaction has a status like UNPENDING/DELAYED/CANCELLED that is not
    // in the ML_EDIT_STATUSES_RESTRICTED list, we default it.
    // However, if the transaction is already marked 'DONE', we should still display 'DONE'.
    if (t.status === 'DONE' && isML) {
        editStatus.value = 'DONE';
    } else {
        editStatus.value = statusOptions[0] || 'PROCESSING'; 
    }
  }
  // --- END OF STATUS OPTIONS LOGIC ---
  
  // Disable fields based on role
  const isClient = userRole === ROLE_CLIENT;
  
  document.getElementById("saveEditBtn").style.display = isClient ? 'none' : 'inline-flex';
  document.getElementById("deleteBtn").style.display = isClient ? 'none' : 'inline-flex';
  editStatus.disabled = isClient;
  editClientSelector.disabled = isClient;

  if (!isClient) {
      editClientSelector.value = t.clientId || '';
  }


  // Fields to dynamically generate in the modal
  let fields = [];
  if (t.game === "Roblox") {
    fields = [
      { key: "facebook", label: "Facebook" },
      { key: "username", label: "Roblox Username" },
      { key: "amount", label: "Robux Amount", type: "number" },
      { key: "payment", label: "Payment (CT/NCT)", type: "select", options: ["CT", "NCT"] },
      { key: "speed", label: "Processing Speed", type: "select", options: ["FAST", "SLOW", "MINS"] },
      { key: "price", label: "Price (₱)", type: "number" }
    ];
  } else if (t.game === "ML") {
    fields = [
      { key: "facebook", label: "Facebook" },
      { key: "username", label: "IGN" },
      { key: "id", label: "ML ID" },
      { key: "server", label: "Server" },
      { key: "type", label: "Type", type: "select", options: ["Skin", "Starlight", "Emotes", "Others"] },
      { key: "paymentStatus", label: "Payment Status", type: "select", options: ["PAID", "HALF", "NOT PAID"] },
      { key: "price", label: "Price (₱)", type: "number" }
    ];
  }

  fields.forEach(field => {
    const div = document.createElement("div");
    const label = document.createElement("label");
    label.textContent = field.label;
    label.setAttribute("for", `edit-${field.key}`);

    let input;
    if (field.type === "select") {
        input = document.createElement("select");
        field.options.forEach(optVal => {
            const opt = document.createElement("option");
            opt.value = opt.textContent = optVal;
            input.appendChild(opt);
        });
    } else {
        input = document.createElement("input");
        input.type = field.type || "text";
        input.placeholder = field.label;
    }
    
    // Disable inputs for clients (view-only)
    input.disabled = isClient;

    input.id = `edit-${field.key}`;
    input.value = t[field.key];
    input.setAttribute("data-key", field.key); 

    div.appendChild(label);
    div.appendChild(input);
    editFields.appendChild(div);
  });

  modal.style.display = "flex";
}

const saveEditBtn = document.getElementById("saveEditBtn");
const deleteBtn = document.getElementById("deleteBtn");
const cancelBtn = document.getElementById("cancelBtn");

saveEditBtn.onclick = () => {
  if (userRole !== ROLE_ADMIN) return; // Only admin can save

  document.querySelectorAll("#editFields [data-key]").forEach(inp => {
    const key = inp.getAttribute("data-key");
    if (transactions[editIndex] && transactions[editIndex][key] !== undefined) {
        transactions[editIndex][key] = inp.value;
    }
  });
  
  const newStatus = editStatus.value;
  const currentTransaction = transactions[editIndex];

  // Store the client ID before potentially removing it from the transaction
  const clientFbIdToProcess = currentTransaction.clientId;
  
  // Update Client ID
  currentTransaction.clientId = editClientSelector.value || undefined;


  let toastMessage = "Transaction Updated ✨";
  let clientRemoved = false;

  if (newStatus === 'DONE' && currentTransaction.status !== 'DONE') {
      currentTransaction.completionDate = new Date().toISOString();
  } 
  else if (newStatus !== 'DONE') {
      delete currentTransaction.completionDate;
  }

  currentTransaction.status = newStatus;

  // ===== NEW LOGIC: Automatic client removal if status is set to DONE =====
  if (newStatus === 'DONE' && clientFbIdToProcess) {
    const clientIndex = clients.findIndex(c => c.facebookId === clientFbIdToProcess);
    
    // 1. Remove the client from the clients array if found
    if (clientIndex !== -1) {
        clients.splice(clientIndex, 1);
        saveClients(); // Save the updated clients list
        
        // 2. Update UI components
        populateClientSelectors(); 
        renderClients();
        clientRemoved = true;
        toastMessage = `Transaction DONE and Client ${clientFbIdToProcess} was removed from the system. They must request access again. ✅`;
    }
  }
  // ======================================================================

  localStorage.setItem("transactions", JSON.stringify(transactions));
  modal.style.display = "none";
  render();
  alertToast(toastMessage);
};

deleteBtn.onclick = () => {
  if (userRole !== ROLE_ADMIN) return; // Only admin can delete

  transactions.splice(editIndex, 1);
  localStorage.setItem("transactions", JSON.stringify(transactions));
  modal.style.display = "none";
  render();
  alertToast("Transaction Deleted 🗑️");
};


cancelBtn.onclick = () => modal.style.display = "none";

// ===== TOAST =====
function alertToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.style.display = "block";
  setTimeout(() => {
    t.style.display = "none";
  }, 3000);
}