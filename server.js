const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const app = express();
const PORT = 3000;

// ==================== IN-MEMORY STORAGE ====================
const memoryDB = {
    accounts: new Map(), // Key: email, Value: {password, token, messages, createdAt}
    tokens: new Map(),   // Key: token, Value: email
    sessions: new Map(), // Key: sessionId, Value: {email, token, lastAccess}
    domains: []
};

// Cleanup old sessions every hour
setInterval(() => {
    const oneHourAgo = Date.now() - 3600000;
    for (const [sessionId, session] of memoryDB.sessions) {
        if (session.lastAccess < oneHourAgo) {
            memoryDB.sessions.delete(sessionId);
            // Also cleanup account if no sessions
            const account = memoryDB.accounts.get(session.email);
            if (account && account.sessions <= 1) {
                memoryDB.accounts.delete(session.email);
                // Remove token
                for (const [token, email] of memoryDB.tokens) {
                    if (email === session.email) {
                        memoryDB.tokens.delete(token);
                        break;
                    }
                }
            }
        }
    }
}, 3600000);

// ==================== MIDDLEWARE ====================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger middleware
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ 
        error: 'Internal server error',
        message: err.message 
    });
});

// ==================== HELPER FUNCTIONS ====================
function generateSessionId() {
    return crypto.randomBytes(32).toString('hex');
}

function generatePassword() {
    return crypto.randomBytes(12).toString('hex');
}

function validateEmail(email) {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return emailRegex.test(email);
}

function validateUsername(username) {
    const usernameRegex = /^[a-z0-9.]+$/;
    return usernameRegex.test(username) && username.length >= 3 && username.length <= 32;
}

// ==================== HTML INTERFACE ====================
app.get('/', (req, res) => {
    const sessionId = req.query.session || generateSessionId();
    
    res.send(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Temp Mail Server - In Memory</title>
        <style>
            * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }
            
            body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
                background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%);
                min-height: 100vh;
                padding: 20px;
            }
            
            .container {
                max-width: 1200px;
                margin: 0 auto;
            }
            
            .header {
                background: linear-gradient(145deg, #3b82f6, #8b5cf6);
                color: white;
                padding: 40px;
                border-radius: 30px 30px 0 0;
                text-align: center;
                box-shadow: 0 10px 30px rgba(59, 130, 246, 0.3);
            }
            
            .header h1 {
                font-size: 3em;
                margin-bottom: 15px;
                text-shadow: 2px 2px 4px rgba(0,0,0,0.2);
            }
            
            .header p {
                font-size: 1.2em;
                opacity: 0.95;
            }
            
            .main-content {
                background: white;
                padding: 40px;
                border-radius: 0 0 30px 30px;
                box-shadow: 0 20px 40px rgba(0,0,0,0.1);
            }
            
            .stats-bar {
                display: flex;
                justify-content: space-between;
                background: #f1f5f9;
                padding: 15px 25px;
                border-radius: 20px;
                margin-bottom: 30px;
                flex-wrap: wrap;
                gap: 15px;
            }
            
            .stat-item {
                display: flex;
                align-items: center;
                gap: 10px;
                color: #334155;
            }
            
            .stat-value {
                font-weight: bold;
                color: #3b82f6;
                font-size: 1.2em;
            }
            
            .email-card {
                background: linear-gradient(145deg, #f8fafc, #f1f5f9);
                border-radius: 25px;
                padding: 30px;
                margin-bottom: 30px;
                border: 1px solid #e2e8f0;
            }
            
            .email-card h2 {
                color: #1e293b;
                margin-bottom: 25px;
                display: flex;
                align-items: center;
                gap: 10px;
            }
            
            .form-row {
                display: grid;
                grid-template-columns: 1fr 2fr;
                gap: 20px;
                margin-bottom: 20px;
            }
            
            .form-group {
                margin-bottom: 20px;
            }
            
            label {
                display: block;
                margin-bottom: 8px;
                color: #475569;
                font-weight: 600;
                font-size: 0.95em;
            }
            
            select, input {
                width: 100%;
                padding: 14px 18px;
                border: 2px solid #e2e8f0;
                border-radius: 16px;
                font-size: 1em;
                transition: all 0.3s;
                background: white;
            }
            
            select:focus, input:focus {
                outline: none;
                border-color: #3b82f6;
                box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
            }
            
            .btn-group {
                display: flex;
                gap: 15px;
                flex-wrap: wrap;
                margin: 25px 0 15px;
            }
            
            .btn {
                padding: 14px 28px;
                border: none;
                border-radius: 16px;
                font-size: 1em;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s;
                display: inline-flex;
                align-items: center;
                gap: 8px;
                background: white;
                color: #1e293b;
                border: 2px solid #e2e8f0;
            }
            
            .btn-primary {
                background: linear-gradient(145deg, #3b82f6, #2563eb);
                color: white;
                border: none;
                box-shadow: 0 4px 15px rgba(59, 130, 246, 0.3);
            }
            
            .btn-primary:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 25px rgba(59, 130, 246, 0.4);
            }
            
            .btn-success {
                background: linear-gradient(145deg, #10b981, #059669);
                color: white;
                border: none;
            }
            
            .btn-warning {
                background: linear-gradient(145deg, #f59e0b, #d97706);
                color: white;
                border: none;
            }
            
            .btn-danger {
                background: linear-gradient(145deg, #ef4444, #dc2626);
                color: white;
                border: none;
            }
            
            .email-badge {
                background: linear-gradient(145deg, #3b82f6, #8b5cf6);
                color: white;
                padding: 18px 25px;
                border-radius: 20px;
                font-size: 1.3em;
                word-break: break-all;
                margin: 20px 0;
                text-align: center;
                box-shadow: 0 4px 15px rgba(59, 130, 246, 0.2);
            }
            
            .inbox-container {
                background: #f8fafc;
                border-radius: 25px;
                padding: 30px;
                border: 1px solid #e2e8f0;
            }
            
            .inbox-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 25px;
                flex-wrap: wrap;
                gap: 15px;
            }
            
            .message-list {
                display: grid;
                gap: 15px;
            }
            
            .message-item {
                background: white;
                border: 2px solid #e2e8f0;
                border-radius: 18px;
                padding: 20px;
                cursor: pointer;
                transition: all 0.3s;
                position: relative;
                overflow: hidden;
            }
            
            .message-item:hover {
                transform: translateX(5px);
                border-color: #3b82f6;
                box-shadow: 0 5px 20px rgba(0,0,0,0.05);
            }
            
            .message-item.unread {
                background: #eff6ff;
                border-left: 6px solid #3b82f6;
            }
            
            .message-sender {
                font-weight: 700;
                color: #1e293b;
                margin-bottom: 8px;
                font-size: 1.1em;
            }
            
            .message-subject {
                color: #3b82f6;
                margin-bottom: 8px;
                font-weight: 600;
            }
            
            .message-date {
                font-size: 0.85em;
                color: #64748b;
                display: flex;
                align-items: center;
                gap: 5px;
            }
            
            .message-preview {
                color: #64748b;
                margin-top: 10px;
                padding-top: 10px;
                border-top: 1px solid #e2e8f0;
            }
            
            .message-detail {
                background: white;
                border: 2px solid #e2e8f0;
                border-radius: 20px;
                padding: 25px;
                margin-top: 25px;
            }
            
            .detail-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 20px;
                padding-bottom: 15px;
                border-bottom: 2px solid #e2e8f0;
            }
            
            .detail-content {
                line-height: 1.8;
                color: #334155;
                max-height: 500px;
                overflow-y: auto;
                padding: 15px;
                background: #f8fafc;
                border-radius: 16px;
            }
            
            .loading {
                text-align: center;
                padding: 50px;
                color: #64748b;
            }
            
            .spinner {
                width: 50px;
                height: 50px;
                border: 4px solid #f3f3f3;
                border-top: 4px solid #3b82f6;
                border-radius: 50%;
                animation: spin 1s linear infinite;
                margin: 20px auto;
            }
            
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            
            .alert {
                padding: 16px 24px;
                border-radius: 16px;
                margin-bottom: 25px;
                display: none;
                animation: slideDown 0.3s ease;
            }
            
            @keyframes slideDown {
                from {
                    opacity: 0;
                    transform: translateY(-10px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
            
            .alert-success {
                background: #d1fae5;
                color: #065f46;
                border: 2px solid #10b981;
            }
            
            .alert-error {
                background: #fee2e2;
                color: #991b1b;
                border: 2px solid #ef4444;
            }
            
            .alert-info {
                background: #dbeafe;
                color: #1e40af;
                border: 2px solid #3b82f6;
            }
            
            .badge {
                background: #e2e8f0;
                padding: 4px 12px;
                border-radius: 30px;
                font-size: 0.85em;
                color: #475569;
            }
            
            .footer {
                text-align: center;
                margin-top: 30px;
                color: #94a3b8;
                font-size: 0.9em;
            }
            
            @media (max-width: 768px) {
                .form-row {
                    grid-template-columns: 1fr;
                }
                
                .header h1 {
                    font-size: 2em;
                }
                
                .main-content {
                    padding: 20px;
                }
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>📧 Temp Mail Server</h1>
                <p>Email Sementara - Tersimpan di Memori Server</p>
            </div>
            
            <div class="main-content">
                <div class="stats-bar">
                    <div class="stat-item">
                        <span>📊</span>
                        <span>Aktif: <span class="stat-value" id="activeAccounts">0</span></span>
                    </div>
                    <div class="stat-item">
                        <span>📨</span>
                        <span>Pesan: <span class="stat-value" id="totalMessages">0</span></span>
                    </div>
                    <div class="stat-item">
                        <span>🕒</span>
                        <span>Sesi: <span class="stat-value" id="activeSessions">0</span></span>
                    </div>
                </div>
                
                <div id="alert" class="alert"></div>
                
                <div class="email-card">
                    <h2>📨 Buat Email Baru</h2>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label>🌐 Pilih Domain:</label>
                            <select id="domain" required>
                                <option value="">Memuat domain...</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label>👤 Nama Pengguna:</label>
                            <input type="text" id="username" placeholder="contoh: user123" value="user${Math.floor(Math.random() * 10000)}">
                            <small style="color: #64748b; margin-top: 5px; display: block;">hanya huruf kecil, angka, dan titik</small>
                        </div>
                    </div>
                    
                    <div class="btn-group">
                        <button class="btn btn-primary" onclick="createEmail()">
                            ✨ Buat Email Baru
                        </button>
                        <button class="btn btn-success" onclick="checkInbox()">
                            🔄 Refresh Inbox
                        </button>
                        <button class="btn btn-warning" onclick="copyEmail()">
                            📋 Copy Email
                        </button>
                        <button class="btn btn-danger" onclick="resetSession()">
                            🗑️ Hapus Sesi
                        </button>
                    </div>
                    
                    <div id="emailInfo" style="display: none;">
                        <div class="email-badge" id="currentEmail"></div>
                        <p style="text-align: center; color: #64748b;">
                            ⏰ Email akan otomatis terhapus setelah 1 jam tidak aktif
                        </p>
                    </div>
                </div>
                
                <div class="inbox-container">
                    <div class="inbox-header">
                        <h2>📥 Inbox</h2>
                        <span class="badge" id="messageCount">0 pesan</span>
                    </div>
                    
                    <div id="messages" class="message-list">
                        <div class="loading">
                            <div class="spinner"></div>
                            <p>Memuat pesan...</p>
                        </div>
                    </div>
                    
                    <div id="messageDetail" class="message-detail" style="display: none;">
                        <div class="detail-header">
                            <h3 id="detailSubject"></h3>
                            <button class="btn" onclick="closeDetail()">✕ Tutup</button>
                        </div>
                        <div id="detailContent" class="detail-content"></div>
                    </div>
                </div>
            </div>
            
            <div class="footer">
                <p>© 2024 Temp Mail Server - Data tersimpan di memori server, akan terhapus otomatis</p>
            </div>
        </div>
        
        <script>
            let currentEmail = localStorage.getItem('tempMailEmail');
            let currentSession = localStorage.getItem('tempMailSession');
            let refreshInterval;
            
            // Initialize
            window.onload = function() {
                loadDomains();
                updateStats();
                
                if (currentEmail && currentSession) {
                    document.getElementById('emailInfo').style.display = 'block';
                    document.getElementById('currentEmail').textContent = currentEmail;
                    checkInbox();
                    startAutoRefresh();
                } else {
                    document.getElementById('messages').innerHTML = 
                        '<div style="text-align: center; padding: 50px; color: #64748b;">📭 Belum ada email aktif. Buat email baru untuk memulai.</div>';
                }
            };
            
            function showAlert(message, type) {
                const alert = document.getElementById('alert');
                alert.textContent = message;
                alert.className = 'alert alert-' + type;
                alert.style.display = 'block';
                
                setTimeout(() => {
                    alert.style.display = 'none';
                }, 5000);
            }
            
            async function updateStats() {
                try {
                    const response = await fetch('/api/stats');
                    const stats = await response.json();
                    document.getElementById('activeAccounts').textContent = stats.accounts;
                    document.getElementById('totalMessages').textContent = stats.messages;
                    document.getElementById('activeSessions').textContent = stats.sessions;
                } catch (error) {
                    console.error('Error updating stats:', error);
                }
            }
            
            async function loadDomains() {
                try {
                    const response = await fetch('/api/domains');
                    if (!response.ok) throw new Error('Failed to load domains');
                    
                    const domains = await response.json();
                    const select = document.getElementById('domain');
                    
                    if (domains.length === 0) {
                        select.innerHTML = '<option value="">Tidak ada domain tersedia</option>';
                        return;
                    }
                    
                    select.innerHTML = domains.map(domain => 
                        \`<option value="\${domain.domain}">\${domain.domain}</option>\`
                    ).join('');
                    
                } catch (error) {
                    console.error('Error loading domains:', error);
                    showAlert('Gagal memuat domain: ' + error.message, 'error');
                    document.getElementById('domain').innerHTML = '<option value="">Gagal memuat domain</option>';
                }
            }
            
            async function createEmail() {
                const domain = document.getElementById('domain').value;
                let username = document.getElementById('username').value.toLowerCase();
                
                if (!domain || domain === '') {
                    showAlert('Pilih domain terlebih dahulu', 'error');
                    return;
                }
                
                // Validate username
                username = username.replace(/[^a-z0-9.]/g, '');
                if (username.length < 3) {
                    showAlert('Username minimal 3 karakter', 'error');
                    return;
                }
                if (username.length > 32) {
                    showAlert('Username maksimal 32 karakter', 'error');
                    return;
                }
                
                const email = username + '@' + domain;
                
                try {
                    showAlert('Membuat email...', 'info');
                    
                    const response = await fetch('/api/email/create', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email: email })
                    });
                    
                    const data = await response.json();
                    
                    if (!response.ok) {
                        throw new Error(data.error || 'Gagal membuat email');
                    }
                    
                    // Save session
                    currentEmail = data.email;
                    currentSession = data.sessionId;
                    
                    localStorage.setItem('tempMailEmail', currentEmail);
                    localStorage.setItem('tempMailSession', currentSession);
                    
                    document.getElementById('emailInfo').style.display = 'block';
                    document.getElementById('currentEmail').textContent = currentEmail;
                    
                    showAlert(\`✅ Email berhasil dibuat: \${currentEmail}\`, 'success');
                    
                    checkInbox();
                    startAutoRefresh();
                    updateStats();
                    
                } catch (error) {
                    console.error('Error creating email:', error);
                    showAlert('Gagal: ' + error.message, 'error');
                }
            }
            
            async function checkInbox() {
                if (!currentEmail || !currentSession) {
                    document.getElementById('messages').innerHTML = 
                        '<div style="text-align: center; padding: 50px; color: #64748b;">📭 Buat email terlebih dahulu</div>';
                    return;
                }
                
                try {
                    const response = await fetch(\`/api/emails/\${currentEmail}/messages?session=\${currentSession}\`);
                    
                    if (!response.ok) {
                        if (response.status === 404) {
                            resetSession();
                            return;
                        }
                        throw new Error('Gagal mengambil pesan');
                    }
                    
                    const data = await response.json();
                    displayMessages(data.messages || []);
                    updateStats();
                    
                } catch (error) {
                    console.error('Error checking inbox:', error);
                    document.getElementById('messages').innerHTML = 
                        '<div style="text-align: center; padding: 50px; color: #ef4444;">❌ Gagal memuat pesan</div>';
                }
            }
            
            function displayMessages(messages) {
                const container = document.getElementById('messages');
                const countSpan = document.getElementById('messageCount');
                
                countSpan.textContent = messages.length + ' pesan';
                
                if (messages.length === 0) {
                    container.innerHTML = '<div style="text-align: center; padding: 50px; color: #64748b;">📭 Inbox kosong</div>';
                    return;
                }
                
                // Sort by date descending
                messages.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                
                container.innerHTML = messages.map(msg => {
                    const date = new Date(msg.createdAt).toLocaleString('id-ID');
                    const isUnread = !msg.seen;
                    const preview = msg.intro || 'Tidak ada preview';
                    
                    return \`
                        <div class="message-item \${isUnread ? 'unread' : ''}" onclick="viewMessage('\${msg.id}')">
                            <div class="message-sender">📧 \${msg.from.name || msg.from.address}</div>
                            <div class="message-subject">📌 \${msg.subject || '(Tidak ada subjek)'}</div>
                            <div class="message-date">📅 \${date}</div>
                            <div class="message-preview">\${preview.substring(0, 100)}\${preview.length > 100 ? '...' : ''}</div>
                        </div>
                    \`;
                }).join('');
            }
            
            async function viewMessage(messageId) {
                if (!currentEmail || !currentSession) return;
                
                try {
                    const response = await fetch(\`/api/emails/\${currentEmail}/messages/\${messageId}?session=\${currentSession}\`);
                    
                    if (!response.ok) throw new Error('Gagal mengambil detail pesan');
                    
                    const message = await response.json();
                    
                    document.getElementById('detailSubject').textContent = message.subject || '(Tidak ada subjek)';
                    
                    let content = '';
                    if (message.html && message.html.length > 0) {
                        content = message.html[0];
                    } else if (message.text && message.text.length > 0) {
                        content = '<pre style="white-space: pre-wrap; font-family: inherit;">' + message.text[0] + '</pre>';
                    } else {
                        content = '<p style="color: #64748b;">Tidak ada konten pesan</p>';
                    }
                    
                    document.getElementById('detailContent').innerHTML = content;
                    document.getElementById('messageDetail').style.display = 'block';
                    
                    // Mark as read and refresh
                    checkInbox();
                    
                } catch (error) {
                    console.error('Error viewing message:', error);
                    showAlert('Gagal membuka pesan', 'error');
                }
            }
            
            function closeDetail() {
                document.getElementById('messageDetail').style.display = 'none';
            }
            
            function copyEmail() {
                if (currentEmail) {
                    navigator.clipboard.writeText(currentEmail);
                    showAlert('Email berhasil disalin!', 'success');
                } else {
                    showAlert('Tidak ada email untuk disalin', 'error');
                }
            }
            
            async function resetSession() {
                if (currentEmail && currentSession) {
                    try {
                        await fetch(\`/api/emails/\${currentEmail}/delete?session=\${currentSession}\`, {
                            method: 'DELETE'
                        });
                    } catch (error) {
                        console.error('Error deleting session:', error);
                    }
                }
                
                localStorage.removeItem('tempMailEmail');
                localStorage.removeItem('tempMailSession');
                currentEmail = null;
                currentSession = null;
                
                if (refreshInterval) {
                    clearInterval(refreshInterval);
                }
                
                document.getElementById('emailInfo').style.display = 'none';
                document.getElementById('messages').innerHTML = 
                    '<div style="text-align: center; padding: 50px; color: #64748b;">📭 Sesi direset. Buat email baru.</div>';
                document.getElementById('messageCount').textContent = '0 pesan';
                document.getElementById('messageDetail').style.display = 'none';
                
                showAlert('Sesi berhasil direset', 'success');
                updateStats();
            }
            
            function startAutoRefresh() {
                if (refreshInterval) {
                    clearInterval(refreshInterval);
                }
                refreshInterval = setInterval(checkInbox, 15000); // Refresh every 15 seconds
            }
        </script>
    </body>
    </html>
    `);
});

// ==================== API ROUTES ====================

// Get domains
app.get('/api/domains', async (req, res) => {
    try {
        // Check if we have cached domains
        if (memoryDB.domains.length > 0) {
            return res.json(memoryDB.domains);
        }
        
        // Fetch from mail.tm
        const response = await axios.get('https://api.mail.tm/domains', {
            timeout: 5000
        });
        
        memoryDB.domains = response.data['hydra:member'] || [];
        res.json(memoryDB.domains);
        
    } catch (error) {
        console.error('Error fetching domains:', error.message);
        
        // Return fallback domains if API fails
        const fallbackDomains = [
            { domain: 'cliptik.net' },
            { domain: 'mailto.plus' },
            { domain: 'fexpost.com' }
        ];
        
        memoryDB.domains = fallbackDomains;
        res.json(fallbackDomains);
    }
});

// Create email (store in memory)
app.post('/api/email/create', async (req, res) => {
    try {
        const { email } = req.body;
        
        if (!email || !validateEmail(email)) {
            return res.status(400).json({ error: 'Email tidak valid' });
        }
        
        // Check if email already exists
        if (memoryDB.accounts.has(email)) {
            return res.status(400).json({ error: 'Email sudah digunakan' });
        }
        
        // Generate password and session
        const password = generatePassword();
        const sessionId = generateSessionId();
        
        // Create account on mail.tm
        try {
            await axios.post('https://api.mail.tm/accounts', {
                address: email,
                password: password
            }, { timeout: 5000 });
            
        } catch (apiError) {
            console.error('Mail.tm API error:', apiError.response?.data || apiError.message);
            
            // If account already exists, try to use it
            if (apiError.response?.status === 400) {
                // Account might exist, try to get token
                try {
                    const tokenResponse = await axios.post('https://api.mail.tm/token', {
                        address: email,
                        password: password
                    }, { timeout: 5000 });
                    
                    // If we get token, account exists with different password
                    // We'll create new account with different email
                    return res.status(400).json({ 
                        error: 'Email sudah digunakan, coba username lain' 
                    });
                    
                } catch (tokenError) {
                    // Account doesn't exist with this password
                    return res.status(400).json({ 
                        error: 'Gagal membuat akun di mail.tm' 
                    });
                }
            }
            
            throw apiError;
        }
        
        // Get token
        const tokenResponse = await axios.post('https://api.mail.tm/token', {
            address: email,
            password: password
        }, { timeout: 5000 });
        
        const token = tokenResponse.data.token;
        
        // Store in memory
        memoryDB.accounts.set(email, {
            password,
            token,
            messages: [],
            createdAt: Date.now(),
            sessions: 1
        });
        
        memoryDB.tokens.set(token, email);
        memoryDB.sessions.set(sessionId, {
            email,
            token,
            lastAccess: Date.now()
        });
        
        res.json({
            success: true,
            email,
            sessionId,
            message: 'Email berhasil dibuat'
        });
        
    } catch (error) {
        console.error('Error creating email:', error);
        res.status(500).json({ 
            error: 'Gagal membuat email',
            details: error.message 
        });
    }
});

// Get messages
app.get('/api/emails/:email/messages', async (req, res) => {
    try {
        const { email } = req.params;
        const { session } = req.query;
        
        // Validate session
        const sessionData = memoryDB.sessions.get(session);
        if (!sessionData || sessionData.email !== email) {
            return res.status(404).json({ error: 'Sesi tidak valid' });
        }
        
        // Update last access
        sessionData.lastAccess = Date.now();
        memoryDB.sessions.set(session, sessionData);
        
        // Fetch from mail.tm
        const response = await axios.get('https://api.mail.tm/messages', {
            headers: { 'Authorization': `Bearer ${sessionData.token}` },
            timeout: 5000,
            params: { page: 1 }
        });
        
        const messages = response.data['hydra:member'] || [];
        
        // Store messages in memory
        const account = memoryDB.accounts.get(email);
        if (account) {
            account.messages = messages;
            memoryDB.accounts.set(email, account);
        }
        
        res.json({ 
            success: true, 
            messages,
            count: messages.length
        });
        
    } catch (error) {
        console.error('Error fetching messages:', error);
        
        // Return cached messages if available
        const account = memoryDB.accounts.get(req.params.email);
        if (account && account.messages.length > 0) {
            return res.json({ 
                success: true, 
                messages: account.messages,
                cached: true
            });
        }
        
        res.status(500).json({ 
            error: 'Gagal mengambil pesan',
            details: error.message 
        });
    }
});

// Get single message
app.get('/api/emails/:email/messages/:messageId', async (req, res) => {
    try {
        const { email, messageId } = req.params;
        const { session } = req.query;
        
        // Validate session
        const sessionData = memoryDB.sessions.get(session);
        if (!sessionData || sessionData.email !== email) {
            return res.status(404).json({ error: 'Sesi tidak valid' });
        }
        
        // Fetch from mail.tm
        const response = await axios.get(`https://api.mail.tm/messages/${messageId}`, {
            headers: { 'Authorization': `Bearer ${sessionData.token}` },
            timeout: 5000
        });
        
        res.json(response.data);
        
    } catch (error) {
        console.error('Error fetching message:', error);
        res.status(500).json({ 
            error: 'Gagal mengambil pesan',
            details: error.message 
        });
    }
});

// Delete session
app.delete('/api/emails/:email/delete', (req, res) => {
    try {
        const { email } = req.params;
        const { session } = req.query;
        
        // Remove session
        memoryDB.sessions.delete(session);
        
        // Update account session count
        const account = memoryDB.accounts.get(email);
        if (account) {
            account.sessions = Math.max(0, (account.sessions || 1) - 1);
            
            // If no more sessions, delete account
            if (account.sessions <= 0) {
                memoryDB.accounts.delete(email);
                
                // Remove token
                for (const [token, tokenEmail] of memoryDB.tokens) {
                    if (tokenEmail === email) {
                        memoryDB.tokens.delete(token);
                        break;
                    }
                }
            } else {
                memoryDB.accounts.set(email, account);
            }
        }
        
        res.json({ success: true, message: 'Sesi dihapus' });
        
    } catch (error) {
        console.error('Error deleting session:', error);
        res.status(500).json({ error: 'Gagal menghapus sesi' });
    }
});

// Get stats
app.get('/api/stats', (req, res) => {
    const totalMessages = Array.from(memoryDB.accounts.values())
        .reduce((sum, acc) => sum + (acc.messages?.length || 0), 0);
    
    res.json({
        accounts: memoryDB.accounts.size,
        messages: totalMessages,
        sessions: memoryDB.sessions.size,
        uptime: process.uptime()
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        memory: process.memoryUsage(),
        stats: {
            accounts: memoryDB.accounts.size,
            sessions: memoryDB.sessions.size
        }
    });
});

// ==================== ERROR HANDLER ====================
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

// ==================== START SERVER ====================
const server = app.listen(PORT, () => {
    console.log('\n' + '='.repeat(50));
    console.log('🚀 TEMP MAIL SERVER (IN-MEMORY)');
    console.log('='.repeat(50));
    console.log(`📍 Server: http://localhost:${PORT}`);
    console.log(`📧 Email: http://localhost:${PORT}`);
    console.log(`🔍 Health: http://localhost:${PORT}/api/health`);
    console.log(`📊 Stats: http://localhost:${PORT}/api/stats`);
    console.log('='.repeat(50));
    console.log('📦 Penyimpanan: IN-MEMORY');
    console.log('⏰ Auto-cleanup: 1 jam');
    console.log('='.repeat(50) + '\n');
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down...');
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down...');
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
});
