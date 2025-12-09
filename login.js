// NEW: Global role constant for clarity
const ROLE_ADMIN = "admin";
const ROLE_CLIENT = "client";
const CLIENT_STATUS = {
    PENDING: "PENDING",
    APPROVED: "APPROVED",
    BLOCKED: "BLOCKED"
};

// ===================================
// NEW: LOGIN MODE SWITCHER LOGIC
// ===================================

document.addEventListener('DOMContentLoaded', () => {
    // Select the necessary elements for the switcher
    const adminBtn = document.getElementById('switchAdmin');
    const clientBtn = document.getElementById('switchClient');
    const adminForm = document.querySelector('[data-login-type="admin"]');
    const clientForm = document.querySelector('[data-login-type="client"]');

    function switchForm(target) {
        // 1. Update button active state
        adminBtn.classList.remove('active');
        clientBtn.classList.remove('active');
        
        // 2. Hide all forms
        adminForm.classList.remove('active');
        clientForm.classList.remove('active');

        // 3. Set the active form and button
        if (target === 'admin') {
            adminBtn.classList.add('active');
            adminForm.classList.add('active');
        } else {
            clientBtn.classList.add('active');
            clientForm.classList.add('active');
        }
        
        // Clear error messages on switch
        document.getElementById("adminErrorMsg").textContent = "";
        document.getElementById("clientErrorMsg").textContent = "";
    }

    // Attach click handlers to the switch buttons
    if (adminBtn && clientBtn) {
        adminBtn.onclick = () => switchForm('admin');
        clientBtn.onclick = () => switchForm('client');
    }
});

// Admin Login Logic
function adminLogin() {
  const username = ((document.getElementById("adminUsername") || {}).value || "").trim();
  const password = ((document.getElementById("adminPassword") || {}).value || "").trim();
  const errorMsg = document.getElementById("adminErrorMsg");

  // Simple hardcoded check for demonstration
  if (username === "admin" && password === "admin123") {
    localStorage.setItem("login", "true");
    localStorage.setItem("role", ROLE_ADMIN);
    // Redirect to the main application page
    location.href = "index.html"; 
  } else {
    if (errorMsg) errorMsg.textContent = "Invalid credentials";
  }
}

// Client Login Logic (Modified)
function clientLogin() {
  const fbId = ((document.getElementById("clientFbId") || {}).value || "").trim();
  const errorMsg = document.getElementById("clientErrorMsg");
  
  if (!fbId) {
    if (errorMsg) errorMsg.textContent = "Please enter your Facebook ID/Name";
    return;
  }
  
  const clients = JSON.parse(localStorage.getItem("clients") || "[]");
  const client = clients.find(c => c.facebookId.toLowerCase() === fbId.toLowerCase());
  
  if (!client) {
    if (errorMsg) errorMsg.textContent = "Please send an access request first.";
    return;
  }
  
  // 🔥 IMPORTANT: Blocked client check
  if (client.status === CLIENT_STATUS.BLOCKED) {
    if (errorMsg) errorMsg.textContent = "Your account is currently suspended.";
    return;
  }
  
  if (client.status === CLIENT_STATUS.PENDING) {
    if (errorMsg) errorMsg.textContent = "Please wait for admin approval.";
    return;
  }
  
  if (client.status === CLIENT_STATUS.APPROVED) {
    // Save Client Login Status and Client ID
    localStorage.setItem("login", "true");
    localStorage.setItem("role", ROLE_CLIENT);
    localStorage.setItem("clientId", client.facebookId); // Save the client's ID
    // Redirect to the main application page
    location.href = "index.html"; 
  }
}

// Client Request Access Logic (Modified to prevent blocked clients from re-requesting)
function clientRequestAccess() {
    const fbIdInput = document.getElementById("clientFbId");
    const fbId = (fbIdInput.value || "").trim();
    const errorMsg = document.getElementById("clientErrorMsg");

    if (!fbId) {
        if (errorMsg) errorMsg.textContent = "Please enter your Facebook ID/Name";
        return;
    }

    const clients = JSON.parse(localStorage.getItem("clients") || "[]");
    const existingClient = clients.find(c => c.facebookId.toLowerCase() === fbId.toLowerCase());

    if (existingClient) {
        // Check if the existing client is blocked
        if (existingClient.status === CLIENT_STATUS.BLOCKED) {
             if (errorMsg) errorMsg.textContent = "Your account is currently suspended.";
             return;
        }
        // Covers APPROVED and PENDING statuses, which also shouldn't re-request
        if (errorMsg) errorMsg.textContent = "Your request is already submitted or approved. Please log in.";
        return;
    }
    
    // Create new PENDING client
    clients.push({
        facebookId: fbId,
        status: CLIENT_STATUS.PENDING,
        dateRequested: new Date().toISOString()
    });
    localStorage.setItem("clients", JSON.stringify(clients));
    
    // Clear input and show success message
    fbIdInput.value = '';
    if (errorMsg) errorMsg.textContent = "Request sent successfully! Please wait for admin approval.";
}