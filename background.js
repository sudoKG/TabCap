// background.js

let activeTabId = null;
let activeTabDomain = null;
let lastUpdateTime = Date.now();
const TRACKING_INTERVAL_MS = 10000; // Update every 10 seconds
let trackingInterval;

// Helper to get domain from URL
function getDomain(url) {
    try {
        const parseUrl = new URL(url);
        // Remove 'www.' for consistency
        return parseUrl.hostname.replace(/^www\./, '');
    } catch (e) {
        return null;
    }
}

// Get the current date string (YYYY-MM-DD)
function getTodayString() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Format Date for weekly/monthly grouping
function getWeekString(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${weekNo}`;
}

function getMonthString(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}


async function updateTime() {
    if (!activeTabDomain) return;

    const now = Date.now();
    const elapsedMs = now - lastUpdateTime;
    lastUpdateTime = now;

    const today = getTodayString();
    const week = getWeekString();
    const month = getMonthString();

    try {
        const data = await browser.storage.local.get(['usage', 'limits']);

        let usage = data.usage || {};

        // Initialize structure if needed
        if (!usage[today]) usage[today] = {};
        if (!usage[week]) usage[week] = {};
        if (!usage[month]) usage[month] = {};

        // Update time (store in milliseconds)
        usage[today][activeTabDomain] = (usage[today][activeTabDomain] || 0) + elapsedMs;
        usage[week][activeTabDomain] = (usage[week][activeTabDomain] || 0) + elapsedMs;
        usage[month][activeTabDomain] = (usage[month][activeTabDomain] || 0) + elapsedMs;

        await browser.storage.local.set({ usage });

        // Check limit
        checkLimit(activeTabDomain, usage[today], data.limits);

    } catch (error) {
        console.error("Error updating time:", error);
    }
}

function checkLimit(domain, usageToday, limits) {
    if (!limits) return;

    // 1. Check exact domain match
    if (limits[domain]) {
        const limitMs = limits[domain] * 60 * 1000;
        if (usageToday[domain] >= limitMs) {
            blockTab(activeTabId, domain);
            return;
        }
    }

    // 2. Check wildcard matches
    for (const [limitDomain, limitMinutes] of Object.entries(limits)) {
        if (limitDomain.startsWith('*.')) {
            const rootDomain = limitDomain.slice(2);
            if (domain === rootDomain || domain.endsWith('.' + rootDomain)) {
                let totalMs = 0;
                for (const [trackedDomain, ms] of Object.entries(usageToday)) {
                    if (trackedDomain === rootDomain || trackedDomain.endsWith('.' + rootDomain)) {
                        totalMs += ms;
                    }
                }

                const limitMs = limitMinutes * 60 * 1000;
                if (totalMs >= limitMs) {
                    blockTab(activeTabId, limitDomain);
                    return;
                }
            }
        }
    }
}

function blockTab(tabId, domain) {
    const blockedUrl = browser.runtime.getURL(`blocked/blocked.html?domain=${encodeURIComponent(domain)}`);
    browser.tabs.update(tabId, { url: blockedUrl });
}


function handleTabChange(tabId, windowId) {
    browser.tabs.get(tabId).then(tab => {
        if (tab.url) {
            updateActiveTab(tabId, tab.url);
        }
    }).catch(err => {
        // Tab might be closed
        updateActiveTab(null, null);
    });
}

function updateActiveTab(tabId, url) {
    // Force an update for the previous domain before switching
    if (activeTabDomain) {
        updateTime();
    }

    activeTabId = tabId;
    activeTabDomain = url ? getDomain(url) : null;
    lastUpdateTime = Date.now();

    // Only track standard HTTP/HTTPS domains
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        if (!trackingInterval) {
            trackingInterval = setInterval(updateTime, TRACKING_INTERVAL_MS);
        }
    } else {
        if (trackingInterval) {
            clearInterval(trackingInterval);
            trackingInterval = null;
        }
        activeTabDomain = null; // Don't track non-web pages
    }
}


// Listeners for active tab changes
browser.tabs.onActivated.addListener(activeInfo => {
    handleTabChange(activeInfo.tabId, activeInfo.windowId);
});

// Listener for URL changes in the active tab
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (tabId === activeTabId && changeInfo.url) {
        updateActiveTab(tabId, changeInfo.url);
    }
});

// Listener for window focus changes
browser.windows.onFocusChanged.addListener(windowId => {
    if (windowId === browser.windows.WINDOW_ID_NONE) {
        // Browser lost focus
        if (activeTabDomain) {
            updateTime();
        }
        if (trackingInterval) {
            clearInterval(trackingInterval);
            trackingInterval = null;
        }
    } else {
        // Browser gained focus, find active tab
        browser.tabs.query({ active: true, windowId: windowId }).then(tabs => {
            if (tabs.length > 0) {
                updateActiveTab(tabs[0].id, tabs[0].url);
            }
        });
    }
});

// Initial setup
browser.tabs.query({ active: true, currentWindow: true }).then(tabs => {
    if (tabs.length > 0) {
        updateActiveTab(tabs[0].id, tabs[0].url);
    }
});

// Listener for messages from extension pages
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'closeTab') {
        if (sender.tab && sender.tab.id) {
            browser.tabs.remove(sender.tab.id).catch(err => {
                console.error("Failed to close tab:", err);
            });
        } else if (activeTabId) {
            browser.tabs.remove(activeTabId).catch(err => {
                console.error("Failed to close active tab:", err);
            });
        }
    }
});
