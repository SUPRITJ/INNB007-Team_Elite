/* --- VARIABLES --- */
// Replacing the minimal variable list from JS.1 with the more comprehensive list from JS.2
const themeToggle = document.getElementById('theme-toggle');
const themeIcon = themeToggle.querySelector('i');
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('navLinks');
const fileInput = document.getElementById('fileInput');
const scanBtn = document.getElementById('scanBtn');
const scanStatus = document.getElementById('scanStatus');
const progressBar = document.getElementById('progressBar');
const statusText = document.getElementById('statusText');
const resultCard = document.getElementById('resultCard');
const historyList = document.getElementById('historyList');
const notifBadge = document.getElementById('notif-badge');
const clearHistoryBtn = document.getElementById('clearHistory');
// Note: Other elements needed for Gemini/Scan (e.g., chat-widget, resultIcon, etc.)
// are still selected later inside the DOMContentLoaded block for safety.

/* --- TOAST NOTIFICATION SYSTEM --- */
function showToast(message, type = 'info', duration = 3000) {
    let container = document.querySelector('.sg-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'sg-toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `sg-toast ${type}`;
    toast.textContent = message;
    toast.style.opacity = '1';

    container.appendChild(toast);

    if (duration > 0) {
        setTimeout(() => {
            toast.style.animation = 'toastOut 300ms ease forwards';
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }

    return toast;
}

// --- Simple user profile / auth (client-side demo) ---
function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem('sg_user')); } catch(e){ return null; }
}

function setCurrentUser(user) {
    if (!user) { localStorage.removeItem('sg_user'); return; }
    localStorage.setItem('sg_user', JSON.stringify(user));
}

function avatarInitials(name) {
    if (!name) return '';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0,2).toUpperCase();
    return (parts[0][0] + (parts[1][0]||'')).toUpperCase();
}

// Initialize State (History and Theme)
let scanHistory = JSON.parse(localStorage.getItem('shadowGuardHistory')) || [];

/* --- THEME TOGGLE LOGIC --- */
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    if (themeIcon) {
        if (theme === 'light') {
            themeIcon.classList.remove('fa-sun');
            themeIcon.classList.add('fa-moon');
        } else {
            themeIcon.classList.remove('fa-moon');
            themeIcon.classList.add('fa-sun');
        }
    }
}

// Load saved theme
const savedTheme = localStorage.getItem('theme') || 'dark';
applyTheme(savedTheme);

themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(newTheme);
});

/* --- MOBILE MENU --- */
hamburger.addEventListener('click', () => {
    navLinks.classList.toggle('active');
    hamburger.innerHTML = navLinks.classList.contains('active') 
        ? '<i class="fa-solid fa-xmark"></i>' 
        : '<i class="fa-solid fa-bars"></i>';
});

/* --- NOTIFICATIONS / HISTORY --- */
function updateHistoryUI() {
    historyList.innerHTML = '';
    notifBadge.innerText = scanHistory.length;
    
    if (scanHistory.length === 0) {
        historyList.innerHTML = '<li class="empty-msg">No scan history available.</li>';
        return;
    }

    // Only update scanHistory if it's the one from the old block
    // We will use the completion logic from JS.1 to populate history
    
    // Sort to ensure the most recent is listed first, as JS.1's update prepends.
    // However, since JS.1's `completeScan` handles history *display* directly using prepend, 
    // we only need to load the *initial* state correctly.
    const sortedHistory = [...scanHistory].reverse();

    sortedHistory.forEach(item => {
        const li = document.createElement('li');
        // Ensure status mapping is correct (JS.1 uses SAFE/SUSPICIOUS, JS.2 uses Safe/Suspicious)
        const statusClass = item.status.toLowerCase().includes('safe') ? 'status-safe' : 'status-suspicious';
        
        li.innerHTML = `
            <span><i class="fa-solid fa-file"></i> ${item.name}</span>
            <span class="${statusClass}">${item.status.toUpperCase()}</span>
            <span style="font-size: 0.8rem; opacity: 0.7;">${item.time}</span>
        `;
        // Insert at bottom (oldest first if using JS.1's prepend on new additions)
        // Since we are loading the full history initially, appending them in reversed order displays them oldest-to-newest.
        // We will keep `historyList.prepend(li)` from JS.1's `completeScan` to keep new items on top.
        historyList.appendChild(li); 
    });
}

clearHistoryBtn.addEventListener('click', () => {
    if (confirm("Are you sure you want to clear the scan history?")) {
        scanHistory = [];
        localStorage.setItem('shadowGuardHistory', JSON.stringify(scanHistory));
        updateHistoryUI();
    }
});

/* --- ANALYTICS HISTORY & CHART MANAGEMENT --- */
let analyticsHistory = JSON.parse(localStorage.getItem('shadowguard_analytics') || '[]');

function saveAnalytics() { 
    localStorage.setItem('shadowguard_analytics', JSON.stringify(analyticsHistory)); 
}

let threatGraph = null;

// create a friendly overlay when there's no analytics data
function ensureChartEmptyNode() {
    const card = document.querySelector('.chart-card');
    if (!card) return null;
    let msg = card.querySelector('.chart-empty');
    if (!msg) {
        msg = document.createElement('div');
        msg.className = 'chart-empty';
        msg.innerText = 'No analytics data yet — run a scan to populate the graph.';
        card.appendChild(msg);
    }
    return msg;
}

function initThreatChart(retries = 0) {
    const canvas = document.getElementById('threatGraph');
    if (!canvas || typeof Chart === 'undefined') {
        if (retries < 6) setTimeout(() => initThreatChart(retries + 1), 300);
        return;
    }
    const ctx = canvas.getContext('2d');
    threatGraph = new Chart(ctx, {
        type: 'line',
        data: {
            labels: analyticsHistory.map(e => new Date(e.t).toLocaleTimeString()),
            datasets: [{
                label: 'Threat Level',
                data: analyticsHistory.map(e => e.value),
                borderWidth: 3,
                borderColor: '#00ff99',
                backgroundColor: 'rgba(0,255,153,0.06)',
                pointRadius: 4,
                segment: { borderColor: ctx => (ctx.p0.parsed.y > 0 || ctx.p1.parsed.y > 0) ? '#ff6b6b' : '#00ff99' },
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 8, right: 8, left: 8, bottom: 8 } },
            scales: { y: { min: 0, max: 2, ticks: { stepSize: 1, callback: v => v === 0 ? 'Safe' : 'Threat' } } },
            plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } }
        }
    });

    const empty = ensureChartEmptyNode();
    if (empty) empty.style.display = analyticsHistory.length ? 'none' : 'flex';
}

// initialize chart after scripts load
initThreatChart();

function updateChart() {
    threatGraph.data.labels = analyticsHistory.map(e => new Date(e.t).toLocaleTimeString());
    threatGraph.data.datasets[0].data = analyticsHistory.map(e => e.value);
    threatGraph.update();
}

// ensure chart exists before updating (used after pushAnalytics)
function safeUpdateChart() {
    if (!threatGraph) return initThreatChart();
    try { updateChart(); } catch (e) { console.warn('Chart update failed, reinitializing', e); initThreatChart(); }
    const empty = ensureChartEmptyNode();
    if (empty) empty.style.display = analyticsHistory.length ? 'none' : 'flex';
}

function updateStatsFromHistory() {
    const safe = analyticsHistory.filter(e => e.value === 0).length;
    const malware = analyticsHistory.filter(e => e.value > 0).length;
    const total = safe + malware;
    const safeEl = document.getElementById('safeCount');
    const malEl = document.getElementById('malwareCount');
    const totEl = document.getElementById('totalScans');
    if (safeEl) { safeEl.innerText = safe; safeEl.classList.add('stat-pulse'); setTimeout(()=>safeEl.classList.remove('stat-pulse'),900); }
    if (malEl) { malEl.innerText = malware; if (malware>0){ malEl.classList.add('stat-pulse'); setTimeout(()=>malEl.classList.remove('stat-pulse'),900); } }
    if (totEl) totEl.innerText = total;
}

function pushAnalytics(isSafe) {
    const entry = { t: new Date().toISOString(), value: isSafe ? 0 : 1 };
    analyticsHistory.push(entry);
    // cap history length
    if (analyticsHistory.length > 80) analyticsHistory.shift();
    saveAnalytics();
    // update visuals
    safeUpdateChart();
    updateStatsFromHistory();
}

function addAlert(message, isDanger) {
    let li = document.createElement("li");
    li.className = isDanger ? "alert-danger" : "alert-safe";
    li.innerText = message;
    const alertList = document.getElementById("alertList");
    if (alertList) alertList.appendChild(li);
}

function setScanProgress(percent, status) {
    const progressEl = document.getElementById("scanProgress");
    if (progressEl) progressEl.style.width = percent + "%";
    const el = document.getElementById("analyticsScanStatus");
    if (el) el.innerText = status;
}

// initialize stats from stored history on load
updateStatsFromHistory();

// Load history on init
document.addEventListener('DOMContentLoaded', () => {
    updateHistoryUI(); // Initial load of history
});


// =======================================================================================
// START OF JS.1 CONTENT (Modified and Retained Core Logic)
// =======================================================================================

document.addEventListener('DOMContentLoaded', () => {

    // --- Global Configuration ---
    const DEFAULT_MODEL = "gemini-2.5-flash"; 
    const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

    // --- DOM Element Selectors (Redeclaring necessary ones to ensure they are available within this scope) ---
    // Note: Most UI elements are already declared above globally. We only need chat-specific ones here.
    const chatWidget = document.getElementById('chat-widget');
    const chatToggle = document.getElementById('chat-toggle');
    const chatClose = document.getElementById('chat-close');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatMessages = document.getElementById('chat-messages');
    
    const chatSettingsBtn = document.getElementById('chat-settings');
    const chatSettingsPanel = document.getElementById('chat-settings-panel');
    const saveKeyBtn = document.getElementById('save-key');
    const clearKeyBtn = document.getElementById('clear-key');
    // Renaming hf-key/hf-model to general names 
    const apiKeyInput = document.getElementById('hf-key'); 
    const modelInput = document.getElementById('hf-model'); 
    const chatProviderSpan = document.getElementById('chat-provider');

    const dropArea = document.getElementById('drop-area');
    // fileInput, scanBtn, scanStatus, statusText, progressBar are global now
    // resultCard is global now
    const resultIcon = document.getElementById('resultIcon');
    const resultTitle = document.getElementById('resultTitle');
    const resultDesc = document.getElementById('resultDesc');
    
    // historyList, notifBadge, clearHistoryBtn are global now
    
    // --- Analytics Elements (for the Threat Activity Graph) ---
    const safeCountEl = document.getElementById('safeCount');
    const malwareCountEl = document.getElementById('malwareCount');
    const totalScansEl = document.getElementById('totalScans');
    const threatCanvas = document.getElementById('threatGraph');

    // Chart state
    let threatChart = null;
    let threatLabels = [];
    let threatData = [];
    
    let parameterChart = null;
    let parameterGraphCanvas = null;

    let uploadedFiles = [];
    // Stores conversation history in Gemini's format
    let conversationHistory = []; 

    // ===============================================
    // 1. GLOBAL UI & THEME LOGIC (Removed - now handled outside DOMContentLoaded from JS.2)
    // ===============================================

    // ===============================================
    // 2. CHATBOT LOGIC (Gemini API - Retained from JS.1)
    // ===============================================

    // --- Utility Functions ---
    function getApiKey() {
        // Check multiple possible storage keys for backward compatibility
        const key1 = localStorage.getItem('google_api_key'); 
        const key2 = localStorage.getItem('gemini_api_key');
        const key3 = localStorage.getItem('api_key');
        const key4 = localStorage.getItem('hf_token'); // Old HuggingFace key
        
        console.log('🔍 API Key Check:', {
            google_api_key: key1 ? '***present***' : 'missing',
            gemini_api_key: key2 ? '***present***' : 'missing',
            api_key: key3 ? '***present***' : 'missing',
            hf_token: key4 ? '***present***' : 'missing'
        });
        
        // Return first available key
        return key1 || key2 || key3 || key4;
    }

    // Create initial empty chart so the area isn't blank
    if (typeof Chart !== 'undefined') {
        initThreatChart();
    } else {
        console.warn('⚠️ Chart.js not loaded yet, retrying in 500ms...');
        setTimeout(() => {
            if (typeof Chart !== 'undefined') initThreatChart();
        }, 500);
    }

    function getModel() {
        const savedModel = localStorage.getItem('gemini_model');
        const fallback = localStorage.getItem('selected_model');
        console.log('📊 Model Check:', { gemini_model: savedModel, selected_model: fallback });
        return savedModel || fallback || DEFAULT_MODEL;
    }

    function updateProviderDisplay() {
        const key = getApiKey();
        const keyStatus = key ? '✅ API Key Active' : '❌ Missing API Key';
        const modelName = getModel();
        const displayText = `${modelName} (${keyStatus})`;
        console.log('📡 Provider Display Updated:', displayText);
        if (chatProviderSpan) chatProviderSpan.textContent = displayText;
    }

    function scrollToBottom() {
        if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function appendMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.classList.add('message', `${sender}`);
        messageDiv.textContent = text;
        chatMessages.appendChild(messageDiv);
        scrollToBottom();
        return messageDiv;
    }

    function showTypingIndicator() {
        const typingIndicator = appendMessage("AI Core initializing...", 'ai');
        typingIndicator.id = 'typing-indicator';
        return typingIndicator;
    }

    function hideTypingIndicator(indicatorElement, finalMessage) {
        if (indicatorElement) {
            indicatorElement.textContent = finalMessage;
            indicatorElement.removeAttribute('id');
        }
    }
    
    // --- Chatbot UI Toggles ---
    if (chatToggle) {
        chatToggle.addEventListener('click', () => {
            chatWidget.classList.toggle('open');
            chatToggle.setAttribute('aria-expanded', chatWidget.classList.contains('open'));
            if (chatWidget.classList.contains('open')) {
                chatSettingsPanel.style.display = 'none';
            }
            scrollToBottom();
        });
    }

    if (chatClose) chatClose.addEventListener('click', () => {
        chatWidget.classList.remove('open');
        chatToggle.setAttribute('aria-expanded', 'false');
    });

    // --- Chat Settings (Updated Labels) ---
    if (chatSettingsBtn) chatSettingsBtn.addEventListener('click', () => {
        // Update labels to reflect Google API
        const keyLabel = document.querySelector('.chat-settings label[for="hf-key"]');
        const modelLabel = document.querySelector('.chat-settings label[for="hf-model"]');
        
        if (keyLabel) keyLabel.textContent = "Google Gemini API Key";
        if (modelLabel) modelLabel.textContent = "Model (Gemini)";
        
        // Update placeholder text
        if (apiKeyInput) apiKeyInput.placeholder = "Paste your Google/Gemini API key (AIza...)";
        if (modelInput) modelInput.placeholder = DEFAULT_MODEL;

        // Load existing values
        const currentKey = getApiKey();
        const currentModel = getModel();
        
        if (apiKeyInput) apiKeyInput.value = currentKey || '';
        if (modelInput) modelInput.value = currentModel;
        
        console.log('⚙️  Settings Panel Opened');
        console.log('   Current Key:', currentKey ? '***present***' : 'empty');
        console.log('   Current Model:', currentModel);
        
        chatSettingsPanel.style.display = 'flex';
    });

    if (saveKeyBtn) saveKeyBtn.addEventListener('click', () => {
        const key = (apiKeyInput.value || '').trim();
        const model = (modelInput.value || '').trim() || DEFAULT_MODEL;

        console.log('💾 Saving Settings...');
        console.log('   Key length:', key.length);
        console.log('   Model:', model);

        // Save to primary storage locations
        if (key) {
            localStorage.setItem('google_api_key', key);
            localStorage.setItem('gemini_api_key', key); // backup key
            localStorage.setItem('api_key', key); // fallback key
            console.log('✅ API Key saved to localStorage');
        } else {
            localStorage.removeItem('google_api_key');
            localStorage.removeItem('gemini_api_key');
            localStorage.removeItem('api_key');
            console.warn('⚠️  API Key cleared from localStorage');
        }

        localStorage.setItem('gemini_model', model);
        localStorage.setItem('selected_model', model); // backup
        
        showToast('✅ Settings Saved! Refresh page to apply changes.', 'success');
        chatSettingsPanel.style.display = 'none';
        updateProviderDisplay();
    });

    if (clearKeyBtn) clearKeyBtn.addEventListener('click', () => {
        console.log('🗑️  Clearing API Keys...');
        localStorage.removeItem('google_api_key');
        localStorage.removeItem('gemini_api_key');
        localStorage.removeItem('api_key');
        localStorage.removeItem('hf_token');
        localStorage.removeItem('gemini_model');
        localStorage.removeItem('selected_model');
        
        if (apiKeyInput) apiKeyInput.value = '';
        if (modelInput) modelInput.value = DEFAULT_MODEL;
        
        conversationHistory = []; // Clear context too
        showToast('✅ API Key and Model cleared. Default settings restored.', 'success');
        updateProviderDisplay();
        console.log('✅ All API keys cleared');
    });

    // --- Chat Submission and API Call (Main Logic Update) ---
    if (chatForm) chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const userMessage = chatInput.value.trim();
        if (!userMessage) return;

        appendMessage(userMessage, 'user');
        chatInput.value = '';
        const typingIndicator = showTypingIndicator();

        const currentModel = getModel();
        const currentKey = getApiKey();
        
        console.log('🚀 Chat Request:', {
            model: currentModel,
            hasKey: !!currentKey,
            keyLength: currentKey ? currentKey.length : 0
        });

        if (!currentKey) {
            const errorMsg = "❌ Error: Google API Key is missing. Please go to Settings (⚙️) and add your API key.";
            hideTypingIndicator(typingIndicator, errorMsg);
            console.error('❌ No API key found!');
            return;
        }

        // 1. Add current user message to conversation history
        conversationHistory.push({ role: "user", parts: [{ text: userMessage }] });

        const payload = {
            // Send the entire conversation history to maintain context
            contents: conversationHistory, 
            generationConfig: { 
                temperature: 0.8
            }
        };

        try {
            const requestUrl = `${GEMINI_API_URL}${currentModel}:generateContent?key=${currentKey}`;
            console.log('📤 Sending request to:', requestUrl.split('key=')[0] + 'key=***');

            const response = await fetch(requestUrl, {
                headers: { 
                    "Content-Type": "application/json",
                },
                method: "POST",
                body: JSON.stringify(payload),
            });

            console.log('📥 Response Status:', response.status);

            if (!response.ok) {
                // Read error message from the response body for better debugging
                const errorData = await response.json();
                const errorMsg = errorData.error?.message || 'Unknown API Issue';
                throw new Error(`API Error: ${response.status} - ${errorMsg}`);
            }

            const result = await response.json();
            
            // Check for valid response structure
            if (!result.candidates || !result.candidates[0] || !result.candidates[0].content || !result.candidates[0].content.parts[0]) {
                throw new Error("Invalid response format received from Gemini model.");
            }
            
            // Extract AI response text from the result structure
            const aiResponseText = result.candidates[0].content.parts[0].text.trim();
            
            // 2. Display AI response
            hideTypingIndicator(typingIndicator, aiResponseText);
            console.log('✅ AI Response received');
            
            // 3. Update history with the AI response for the next turn
            conversationHistory.push({ role: "model", parts: [{ text: aiResponseText }] });

        } catch (error) {
            console.error("❌ Chatbot API Error:", error);
            // Remove the user message from history if the response failed
            conversationHistory.pop(); 
            const errorMsg = `⚠️  Connection Failed: ${error.message}`;
            hideTypingIndicator(typingIndicator, errorMsg);
        }
    });

    // --- Chatbot Initial Welcome & Status Check ---
    updateProviderDisplay();
    setTimeout(() => {
        if (chatMessages) {
            const key = getApiKey();
            if (key) {
                appendMessage("Greetings, Agent. I am ShadowGuard AI. I can answer questions about cybersecurity and our services. How may I assist you?", 'ai');
            } else {
                appendMessage("⚠️ ShadowGuard AI is offline. Please configure your Google Gemini API key in Settings (⚙️) to activate me.", 'ai');
            }
        }
    }, 500);


    // ===============================================
    // 3. FILE SCAN SIMULATION LOGIC (Retained from JS.1, needs update to use global history array)
    // ===============================================

    // --- Drag and Drop Handlers ---
    if (dropArea) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropArea.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            dropArea.addEventListener(eventName, () => dropArea.classList.add('drag-over'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropArea.addEventListener(eventName, () => dropArea.classList.remove('drag-over'), false);
        });

        dropArea.addEventListener('drop', handleDrop, false);

        function handleDrop(e) {
            const dt = e.dataTransfer;
            const files = dt.files;
            uploadedFiles = Array.from(files);
            
            if (uploadedFiles.length > 0) {
                showToast(`Ready to scan ${uploadedFiles.length} file(s). Press 'Scan Now'.`, 'info');
            }
        }
    }

    if (fileInput) fileInput.addEventListener('change', (e) => {
        const selectedFiles = Array.from(e.target.files);
        // Filter for image files only (detect_steg.py analyzes images)
        const imageExtensions = ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'webp', 'gif'];
        const imageFiles = selectedFiles.filter(file => {
            const ext = file.name.split('.').pop().toLowerCase();
            return imageExtensions.includes(ext);
        });
        
        if (imageFiles.length === 0) {
            showToast('❌ Please select image files (JPG, PNG, BMP, TIFF, WebP, GIF)', 'error');
            fileInput.value = '';
            return;
        }
        
        uploadedFiles = imageFiles;
        if (uploadedFiles.length > 0) {
            showToast(`✅ Ready to scan ${uploadedFiles.length} image file(s). Press 'Scan Now'.`, 'success');
        }
    });

    // --- Scan Button Logic ---
    if (scanBtn) scanBtn.addEventListener('click', () => {
        if (uploadedFiles.length === 0) {
            showToast("❌ Please select image files first (JPG, PNG, BMP, TIFF, WebP, GIF)", 'error');
            return;
        }

        scanBtn.disabled = true;
        resultCard.style.display = 'none';
        historyList.querySelector('.empty-msg')?.remove();
        scanStatus.style.display = 'block';

        // Call real steganography detection using detect_steg.py
        performRealScan(uploadedFiles);
    });

    // --- Extract Detailed Metrics from Python Analysis Output ---
    function extractMetricsFromAnalysis(analysis) {
        const metrics = {
            entropy: null,
            correlation: null,
            edgeDensity: null,
            rsAnalysis: null
        };

        // Extract Entropy percentage
        const entropyMatch = analysis.match(/Entropy & Chaos:\s*([\d.]+)%/);
        if (entropyMatch) metrics.entropy = parseFloat(entropyMatch[1]);

        // Extract LSB Autocorrelation
        const correlationMatch = analysis.match(/LSB Autocorrelation:\s*([-\d.]+)/);
        if (correlationMatch) metrics.correlation = parseFloat(correlationMatch[1]);

        // Extract Edge Density percentage
        const edgeMatch = analysis.match(/Edge Density:\s*([\d.]+)%/);
        if (edgeMatch) metrics.edgeDensity = parseFloat(edgeMatch[1]);

        // Extract RS Analysis Score
        const rsMatch = analysis.match(/RS Analysis Score:\s*([\d.]+)%/);
        if (rsMatch) metrics.rsAnalysis = parseFloat(rsMatch[1]);

        return metrics;
    }

    // --- Format Metrics for Display ---
    function formatMetricsDisplay(metrics) {
        let html = '<div class="detailed-metrics">';
        
        if (metrics.entropy !== null) {
            html += `<div class="metric-item">
                <span class="metric-label">Entropy:</span>
                <span class="metric-value">${metrics.entropy.toFixed(1)}%</span>
                <span class="metric-desc">LSB randomness</span>
            </div>`;
        }
        
        if (metrics.correlation !== null) {
            html += `<div class="metric-item">
                <span class="metric-label">Autocorrelation:</span>
                <span class="metric-value">${metrics.correlation.toFixed(3)}</span>
                <span class="metric-desc">Pixel pattern</span>
            </div>`;
        }
        
        if (metrics.edgeDensity !== null) {
            html += `<div class="metric-item">
                <span class="metric-label">Edge Density:</span>
                <span class="metric-value">${metrics.edgeDensity.toFixed(1)}%</span>
                <span class="metric-desc">Image complexity</span>
            </div>`;
        }
        
        if (metrics.rsAnalysis !== null) {
            html += `<div class="metric-item">
                <span class="metric-label">RS Analysis:</span>
                <span class="metric-value">${metrics.rsAnalysis.toFixed(3)}</span>
                <span class="metric-desc">Statistical test</span>
            </div>`;
        }
        
        html += '</div>';
        return html;
    }

    // --- Real Scan Function using detect_steg.py via /scan-file endpoint ---
    async function performRealScan(files) {
        let scannedCount = 0;
        const totalFiles = files.length;

        for (const file of files) {
            try {
                console.log(`🔍 Scanning: ${file.name}`);
                statusText.textContent = `Analyzing ${file.name} (${scannedCount + 1}/${totalFiles})...`;
                progressBar.style.width = `${(scannedCount / totalFiles) * 100}%`;

                // Create FormData and upload file to server for analysis
                const formData = new FormData();
                formData.append('file', file);

                console.log(`📤 Sending ${file.name} to /scan-file endpoint...`);
                const response = await fetch('/scan-file', {
                    method: 'POST',
                    body: formData
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || `HTTP ${response.status}`);
                }

                const result = await response.json();
                const analysis = result.analysis;
                console.log(`✅ Python analysis received:`, analysis.substring(0, 100) + '...');

                // Parse Python output to determine verdict based on emoji codes
                const isRed = analysis.includes('🔴');
                const isYellow = analysis.includes('🟡');
                const isGreen = analysis.includes('🟢');

                const scanTime = new Date().toLocaleTimeString();
                let resultStatus = 'Safe';
                let statusClass = 'status-safe';
                let icon = '<i class="fa-solid fa-check-circle"></i>';

                if (isRed) {
                    resultStatus = 'CRITICAL';
                    statusClass = 'status-suspicious';
                    icon = '<i class="fa-solid fa-skull-crossbones"></i>';
                    console.warn('🔴 CRITICAL detected in:', file.name);
                } else if (isYellow) {
                    resultStatus = 'WARNING';
                    statusClass = 'status-suspicious';
                    icon = '<i class="fa-solid fa-triangle-exclamation"></i>';
                    console.warn('🟡 WARNING detected in:', file.name);
                } else if (isGreen) {
                    resultStatus = 'Safe';
                    statusClass = 'status-safe';
                    icon = '<i class="fa-solid fa-check-circle"></i>';
                    console.log('🟢 SAFE detected in:', file.name);
                }

                // Extract detailed metrics from analysis
                const metrics = extractMetricsFromAnalysis(analysis);

                // Add to global scan history
                const newEntry = {
                    name: file.name,
                    status: resultStatus,
                    time: scanTime,
                    analysis: analysis,
                    metrics: metrics
                };
                scanHistory.push(newEntry);
                localStorage.setItem('shadowGuardHistory', JSON.stringify(scanHistory));

                // Track analytics (Safe = 0, Threat = 1)
                pushAnalytics(resultStatus === 'Safe');

                // Update history UI
                const historyItem = document.createElement('li');
                historyItem.innerHTML = `
                    <span>${file.name}</span>
                    <span class="${statusClass}">${icon} ${resultStatus}</span>
                    <span style="font-size: 0.8rem; opacity: 0.7;">${scanTime}</span>
                `;
                historyList.prepend(historyItem);

                scannedCount++;
            } catch (error) {
                console.error(`❌ Error scanning ${file.name}:`, error);
                statusText.textContent = `Error scanning ${file.name}: ${error.message}`;
                const scanTime = new Date().toLocaleTimeString();

                const newEntry = {
                    name: file.name,
                    status: 'ERROR',
                    time: scanTime,
                    error: error.message
                };
                scanHistory.push(newEntry);
                localStorage.setItem('shadowGuardHistory', JSON.stringify(scanHistory));

                const historyItem = document.createElement('li');
                historyItem.innerHTML = `
                    <span>${file.name}</span>
                    <span class="status-error" style="color: #ff6b6b;"><i class="fa-solid fa-times-circle"></i> ERROR</span>
                    <span style="font-size: 0.8rem; opacity: 0.7;">${scanTime}</span>
                `;
                historyList.prepend(historyItem);

                scannedCount++;
            }
        }

        // All files scanned, show final results
        completeScan(files);
    }

    // --- Complete Scan & Display Results ---
    function completeScan(files) {
        scanStatus.style.display = 'none';
        scanBtn.disabled = false;
        progressBar.style.width = '100%';
        statusText.textContent = 'Scan complete!';

        // Count results from the scans we just added to history
        let criticalCount = 0;
        let warningCount = 0;
        let safeCount = 0;
        const recentScans = scanHistory.slice(-files.length);
        
        recentScans.forEach(scan => {
            if (scan.status === 'CRITICAL') criticalCount++;
            else if (scan.status === 'WARNING') warningCount++;
            else if (scan.status === 'Safe') safeCount++;
        });

        console.log(`📊 Scan Summary: ${safeCount} Safe, ${warningCount} Warning, ${criticalCount} Critical`);
        
        updateHistoryUI();
        
        // Update analytics
        const prevSafe = parseInt(safeCountEl.textContent || '0', 10);
        const prevMalware = parseInt(malwareCountEl.textContent || '0', 10);
        const prevTotal = parseInt(totalScansEl.textContent || '0', 10);
        
        safeCountEl.textContent = prevSafe + safeCount;
        malwareCountEl.textContent = prevMalware + (criticalCount + warningCount);
        totalScansEl.textContent = prevTotal + files.length;

        // Update threat graph
        const label = new Date().toLocaleTimeString();
        threatLabels.push(label);
        threatData.push(criticalCount + warningCount);
        
        if (threatLabels.length > 12) {
            threatLabels.shift();
            threatData.shift();
        }

        // Update chart with forced redraw
        if (typeof Chart !== 'undefined' && threatChart) {
            console.log('📊 Updating chart - Labels:', threatLabels, 'Data:', threatData);
            threatChart.data.labels = threatLabels.slice();
            threatChart.data.datasets[0].data = threatData.slice();
            threatChart.update('active'); // Animate the update for smooth transition
            
            // Make sure chart is visible
            if (threatCanvas && threatCanvas.parentElement) {
                threatCanvas.parentElement.style.visibility = 'visible';
                threatCanvas.style.visibility = 'visible';
            }
        } else {
            console.warn('⚠️ Chart not ready. Chart.js loaded?', typeof Chart !== 'undefined', 'threatChart exists?', !!threatChart);
        }
        
        resultCard.style.display = 'block';
        
        if (criticalCount > 0) {
            resultCard.classList.remove('safe');
            resultCard.classList.add('malicious');
            resultIcon.innerHTML = `<i class="fa-solid fa-skull-crossbones"></i>`;
            resultTitle.textContent = `🔴 THREAT DETECTED! (${criticalCount} CRITICAL)`;
            resultDesc.textContent = `${criticalCount} file(s) show embedded data or file signatures. Quarantine immediately!`;
            
            // Add alert for detected threats
            addAlert(`🔴 CRITICAL: ${criticalCount} file(s) detected with embedded steganographic data`, true);
            
            // Add detailed metrics from critical files
            const criticalFiles = recentScans.filter(s => s.status === 'CRITICAL');
            if (criticalFiles.length > 0 && criticalFiles[0].metrics) {
                const metricsHtml = formatMetricsDisplay(criticalFiles[0].metrics);
                resultCard.innerHTML = `
                    <div id="resultIcon"></div>
                    <h3 id="resultTitle">${resultTitle.textContent}</h3>
                    <p id="resultDesc">${resultDesc.textContent}</p>
                    ${metricsHtml}
                    <p style="font-size: 0.85rem; margin-top: 12px; color: #ff6b6b;">
                        <strong>Why Malicious?</strong> The detected metrics indicate embedded data: high LSB entropy and anomalous pixel correlations suggest steganographic content.
                    </p>
                `;
                // Display full parameter analysis
                displayParametersAnalysis(criticalFiles[0].metrics);
            }
        } else if (warningCount > 0) {
            resultCard.classList.remove('safe');
            resultCard.classList.add('malicious');
            resultIcon.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i>`;
            resultTitle.textContent = `🟡 WARNING DETECTED! (${warningCount} file(s))`;
            resultDesc.textContent = `${warningCount} file(s) show abnormal patterns. Review analysis details below.`;
            
            // Add alert for warnings
            addAlert(`🟡 WARNING: ${warningCount} file(s) show abnormal patterns requiring review`, false);
            
            // Add detailed metrics from warning files
            const warningFiles = recentScans.filter(s => s.status === 'WARNING');
            if (warningFiles.length > 0 && warningFiles[0].metrics) {
                const metricsHtml = formatMetricsDisplay(warningFiles[0].metrics);
                resultCard.innerHTML = `
                    <div id="resultIcon"></div>
                    <h3 id="resultTitle">${resultTitle.textContent}</h3>
                    <p id="resultDesc">${resultDesc.textContent}</p>
                    ${metricsHtml}
                    <p style="font-size: 0.85rem; margin-top: 12px; color: #ffc107;">
                        <strong>Why Warning?</strong> Some metrics show abnormal patterns that could indicate steganographic activity, but confidence is moderate. Further analysis recommended.
                    </p>
                `;
                // Display full parameter analysis
                displayParametersAnalysis(warningFiles[0].metrics);
            }
        } else {
            resultCard.classList.remove('malicious');
            resultCard.classList.add('safe');
            resultIcon.innerHTML = `<i class="fa-solid fa-lock"></i>`;
            resultTitle.textContent = `🟢 SCAN COMPLETE: ALL SAFE`;
            resultDesc.textContent = `All ${files.length} file(s) passed steganography detection analysis.`;
            
            // Add alert for clean scan
            addAlert(`🟢 All ${files.length} file(s) scanned clean - no threats detected`, false);
            
            // Display parameters section even if all safe
            const recentScans = scanHistory.slice(-files.length);
            if (recentScans.length > 0 && recentScans[0].metrics) {
                displayParametersAnalysis(recentScans[0].metrics);
            }
        }
        
        uploadedFiles = [];
        fileInput.value = '';
        
        // Scroll to analytics and log chart state
        setTimeout(() => {
            console.log('📊 Chart state after update:', { threatChart: !!threatChart, labels: threatLabels, data: threatData });
            const analyticsSection = document.getElementById('analytics');
            if (analyticsSection) {
                analyticsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 300);
    }
    
    // --- Display All 4 Parameters with Values and Graph ---
    function displayParametersAnalysis(metrics) {
        const paramsSection = document.getElementById('parametersSection');
        if (!paramsSection || !metrics) return;
        
        // Display parameter values with progress bars
        // Entropy: 0-100%
        document.getElementById('entropyValue').textContent = metrics.entropy !== null ? metrics.entropy.toFixed(1) + '%' : '-';
        document.getElementById('entropyLabel').textContent = metrics.entropy !== null ? metrics.entropy.toFixed(0) + '%' : '0%';
        document.getElementById('entropyBar').style.width = Math.max(0, Math.min(metrics.entropy || 0, 100)) + '%';
        
        // Correlation: normalize value to 0-100% (-1 to 1 range typically)
        const correlationValue = metrics.correlation !== null ? metrics.correlation : 0;
        const correlationPercent = Math.max(0, Math.min((correlationValue + 1) * 50, 100)); // Map -1 to 1 range to 0-100%
        document.getElementById('correlationValue').textContent = metrics.correlation !== null ? metrics.correlation.toFixed(3) : '-';
        document.getElementById('correlationLabel').textContent = correlationPercent.toFixed(0) + '%';
        document.getElementById('correlationBar').style.width = correlationPercent + '%';
        
        // Edge Density: 0-100%
        document.getElementById('edgeValue').textContent = metrics.edgeDensity !== null ? metrics.edgeDensity.toFixed(1) + '%' : '-';
        document.getElementById('edgeLabel').textContent = metrics.edgeDensity !== null ? metrics.edgeDensity.toFixed(0) + '%' : '0%';
        document.getElementById('edgeBar').style.width = Math.max(0, Math.min(metrics.edgeDensity || 0, 100)) + '%';
        
        // RS Analysis: already in percentage (0-100%)
        document.getElementById('rsValue').textContent = metrics.rsAnalysis !== null ? metrics.rsAnalysis.toFixed(1) + '%' : '-';
        document.getElementById('rsLabel').textContent = metrics.rsAnalysis !== null ? metrics.rsAnalysis.toFixed(0) + '%' : '0%';
        document.getElementById('rsBar').style.width = Math.max(0, Math.min(metrics.rsAnalysis || 0, 100)) + '%';
        
        // Show parameters section
        paramsSection.style.display = 'block';
        
        // Create parameter comparison chart
        initParameterChart(metrics);
    }
    
    // --- Initialize Parameter Comparison Chart ---
    function initParameterChart(metrics) {
        parameterGraphCanvas = document.getElementById('parameterGraph');
        if (!parameterGraphCanvas || typeof Chart === 'undefined') return;
        
        // Normalize values to 0-100 scale for better visualization
        const correlationValue = metrics.correlation !== null ? metrics.correlation : 0;
        const correlationPercent = Math.max(0, Math.min((correlationValue + 1) * 50, 100)); // Map -1 to 1 range to 0-100%
        
        const normalizedValues = [
            metrics.entropy || 0,
            correlationPercent,
            metrics.edgeDensity || 0,
            metrics.rsAnalysis || 0
        ];
        
        const ctx = parameterGraphCanvas.getContext('2d');
        
        // Destroy existing chart if it exists
        if (parameterChart) {
            parameterChart.destroy();
        }
        
        parameterChart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: ['Entropy\n(Randomness)', 'Autocorrelation\n(Connectivity)', 'Edge Density\n(Complexity)', 'RS Analysis\n(Statistical)'],
                datasets: [{
                    label: 'Detection Parameters',
                    data: normalizedValues,
                    borderColor: 'rgba(0, 243, 255, 0.8)',
                    backgroundColor: 'rgba(0, 243, 255, 0.15)',
                    borderWidth: 2,
                    pointBackgroundColor: 'rgba(0, 255, 65, 0.8)',
                    pointBorderColor: 'rgba(0, 243, 255, 0.8)',
                    pointRadius: 6,
                    pointHoverRadius: 8,
                    tension: 0.1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            color: 'rgba(224, 224, 224, 0.8)',
                            font: { family: "'Rajdhani', sans-serif", size: 12 }
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleColor: 'rgba(0, 243, 255, 1)',
                        bodyColor: 'rgba(224, 224, 224, 1)',
                        borderColor: 'rgba(0, 243, 255, 0.5)',
                        borderWidth: 1,
                        callbacks: {
                            label: function(context) {
                                return context.dataset.label + ': ' + context.parsed.r.toFixed(2);
                            }
                        }
                    }
                },
                scales: {
                    r: {
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            color: 'rgba(224, 224, 224, 0.6)',
                            font: { family: "'Rajdhani', sans-serif", size: 10 }
                        },
                        grid: {
                            color: 'rgba(0, 243, 255, 0.1)'
                        },
                        pointLabels: {
                            color: 'rgba(0, 243, 255, 0.9)',
                            font: { family: "'Rajdhani', sans-serif", size: 11, weight: 'bold' }
                        }
                    }
                }
            }
        });
    }
    
    // --- History Clearing (Removed - now handled outside DOMContentLoaded from JS.2) ---

    // ===============================================
    // 4. PARTICLES JS CONFIGURATION & CHART INIT (Retained from JS.1)
    // ===============================================

    // Initialize the threat activity chart when Chart.js is available
    function initThreatChart() {
        if (!threatCanvas) return;
        try {
            const ctx = threatCanvas.getContext('2d');
            
            // Create gradient for line color based on threat level
            const gradientRed = ctx.createLinearGradient(0, 0, threatCanvas.width, 0);
            const gradientGreen = ctx.createLinearGradient(0, 0, threatCanvas.width, 0);
            
            // Red gradient for threats
            gradientRed.addColorStop(0, '#ff6b6b');
            gradientRed.addColorStop(0.5, '#ff4848');
            gradientRed.addColorStop(1, '#ff3f3f');
            
            // Green gradient for safe
            gradientGreen.addColorStop(0, '#00ff99');
            gradientGreen.addColorStop(0.5, '#00dd77');
            gradientGreen.addColorStop(1, '#00cc66');
            
            threatChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: threatLabels.slice(),
                    datasets: [{
                        label: '',  // Empty label to prevent legend display
                        data: threatData.slice(),
                        borderWidth: 3,
                        backgroundColor: 'rgba(0, 255, 153, 0.08)',
                        borderColor: '#00ff99',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 5,
                        pointBackgroundColor: '#00ff99',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 2,
                        pointHoverRadius: 7,
                        segment: {
                            borderColor: (ctx) => {
                                // Color each segment based on threat level
                                const p0 = ctx.p0;
                                const p1 = ctx.p1;
                                if (!p0 || !p1) return '#00ff99';
                                
                                const prevValue = p0.parsed?.y || 0;
                                const currentValue = p1.parsed?.y || 0;
                                
                                // Red if any threat detected in this segment
                                if (prevValue > 0 || currentValue > 0) {
                                    return '#ff6b6b';
                                }
                                return '#00ff99';
                            }
                        }
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    scales: {
                        y: {
                            beginAtZero: true,
                            max: 2,
                            ticks: {
                                stepSize: 1,
                                callback: function(value) {
                                    return value === 0 ? '🟢 SAFE' : '🔴 THREAT';
                                },
                                color: 'rgba(224, 224, 224, 0.8)',
                                font: { size: 12, weight: 'bold' }
                            },
                            grid: {
                                color: 'rgba(255, 255, 255, 0.05)',
                                drawBorder: false
                            }
                        },
                        x: {
                            ticks: {
                                color: 'rgba(224, 224, 224, 0.6)',
                                font: { size: 11 }
                            },
                            grid: {
                                display: false,
                                drawBorder: false
                            }
                        }
                    },
                    plugins: {
                        legend: { 
                            display: false,
                            labels: { display: false }
                        },
                        tooltip: {
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            borderColor: 'rgba(0, 243, 255, 0.5)',
                            borderWidth: 1,
                            padding: 12,
                            titleColor: '#00ff99',
                            bodyColor: 'rgba(224, 224, 224, 0.9)',
                            callbacks: {
                                label: function(context) {
                                    const value = context.parsed.y;
                                    return value > 0 ? '🔴 THREAT DETECTED' : '🟢 SAFE';
                                }
                            }
                        }
                    }
                }
            });
            
            console.log('✅ Threat chart initialized with red/green gradient');
        } catch (err) {
            console.error('Failed to initialize threat chart:', err);
        }
    }

    particlesJS("particles-js", {
        particles: {
            number: { value: 80, density: { enable: true, value_area: 900 } },
            color: { value: "#38bdf8" },
            size: { value: 3.5, random: true },
            line_linked: {
                enable: true,
                distance: 150,
                color: "#60a5fa",
                opacity: 0.4,
                width: 1.2
            },
            move: { enable: true, speed: 2.2 }
        },
        interactivity: {
            detect_on: "window",
            events: {
                onhover: { enable: true, mode: "grab" },
                onclick: { enable: true, mode: "repulse" }
            },
            modes: {
                grab: { distance: 180, line_linked: { opacity: 0.8 } },
                repulse: { distance: 140, duration: 0.4 }
            }
        },
        retina_detect: true
    });
});

/* --- NAVBAR CLICK SMOOTH TRANSITION --- (Retained from JS.2) */
(function () {
    const body = document.body;
    const links = Array.from(document.querySelectorAll('a[href^="#"]'));
    const FADE_DURATION = 520; // ms (should be slightly longer than CSS)

    links.forEach(a => {
        a.addEventListener('click', (e) => {
            const href = a.getAttribute('href');
            if (!href || !href.startsWith('#')) return;
            const target = document.querySelector(href);
            if (!target) return;

            e.preventDefault();

            // avoid re-triggering while transition active
            if (body.classList.contains('page-fade')) return;

            // apply fade-out
            body.classList.add('page-fade');

            // allow a small delay for the fade-out effect, then smooth-scroll
            setTimeout(() => {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });

                // remove fade after scroll finishes (approx)
                setTimeout(() => {
                    body.classList.remove('page-fade');
                    // push new hash to history so back button works
                    try { history.pushState(null, '', href); } catch (err) { /* ignore */ }
                }, FADE_DURATION);
            }, 80);

            // close mobile nav if open
            if (navLinks && navLinks.classList.contains('active')) {
                navLinks.classList.remove('active');
                hamburger.innerHTML = '<i class="fa-solid fa-bars"></i>';
            }
        });
    });

    // Back/forward: just scroll smoothly to the hash (no extra fade)
    window.addEventListener('popstate', () => {
        const id = location.hash || '#home';
        const el = document.querySelector(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
})();

// =======================================================================================
// HOW TO USE VIDEO SECTION
// =======================================================================================

// Initialize video player for "How to Use" section
function initVideoPlayer() {
    const videoFrame = document.getElementById('tutorialVideo');
    const videoPlaceholder = document.getElementById('videoPlaceholder');
    
    // Check for custom video URL in localStorage first
    let VIDEO_URL = localStorage.getItem('tutorial_video_url');
    
    // If not set, default to videos/innovers.mp4
    if (!VIDEO_URL) {
        VIDEO_URL = '/videos/innovers.mp4';
    }
    
    // Set the video source
    if (videoFrame) {
        videoFrame.src = VIDEO_URL;
        console.log('✅ Tutorial video loaded from:', VIDEO_URL);
        
        // Hide placeholder when video loads
        videoFrame.onloadedmetadata = function() {
            if (videoPlaceholder) {
                videoPlaceholder.style.display = 'none';
            }
            console.log('✅ Video ready to play');
        };
        
        // Handle video load errors
        videoFrame.onerror = function() {
            console.error('❌ Failed to load video from:', VIDEO_URL);
            if (videoPlaceholder) {
                videoPlaceholder.style.display = 'flex';
                videoPlaceholder.innerHTML = '<i class="fa-solid fa-exclamation-triangle"></i><p>Failed to load video</p>';
            }
        };
    }
}

// Call on page load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVideoPlayer);
} else {
    initVideoPlayer();
}

// Function to set video URL (can be called from console or settings)
window.setTutorialVideo = function(url) {
    localStorage.setItem('tutorial_video_url', url);
    const videoFrame = document.getElementById('tutorialVideo');
    const videoPlaceholder = document.getElementById('videoPlaceholder');
    
    if (videoFrame && url) {
        videoFrame.src = url;
        if (videoPlaceholder) {
            videoPlaceholder.style.display = 'none';
        }
        console.log('✅ Tutorial video updated:', url);
    }
};

// =======================================================================================
// END OF JS.1 CONTENT
// =======================================================================================