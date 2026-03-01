// background.js

let activeTabId = null;
let activeTabDomain = null;
let lastUpdateTime = Date.now();
const TRACKING_INTERVAL_MS = 1000; // Update every second
let trackingInterval;

let isPaused = false;

function updateIcon(paused) {
    const iconObj = paused
        ? { "48": "/icons/BWicon48.png" }
        : { "48": "/icons/icon48.png" };

    if (typeof browser !== 'undefined' && browser.browserAction && browser.browserAction.setIcon) {
        browser.browserAction.setIcon({ path: iconObj }).catch(err => console.error("Error setting icon:", err));
    } else if (typeof chrome !== 'undefined' && chrome.browserAction && chrome.browserAction.setIcon) {
        chrome.browserAction.setIcon({ path: iconObj }, () => { });
    }
}

// Initialize pause state on load
if (typeof browser !== 'undefined' && browser.storage) {
    browser.storage.local.get('isPaused').then(data => {
        isPaused = !!data.isPaused;
        updateIcon(isPaused);
    });

    browser.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.isPaused !== undefined) {
            isPaused = changes.isPaused.newValue;
            updateIcon(isPaused);
        }
    });
}

// Track snoozed domains: { 'domain.com': expiryTimestampMs }
let snoozedDomains = {};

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

        // Clean up expired snoozes before checking limits
        const nowMs = Date.now();
        for (const [snoozeDom, expiry] of Object.entries(snoozedDomains)) {
            if (nowMs > expiry) {
                delete snoozedDomains[snoozeDom];
            }
        }

        // Check limit
        checkLimit(activeTabDomain, usage[today], data.limits);

    } catch (error) {
        console.error("Error updating time:", error);
    }
}

function checkLimit(domain, usageToday, limits) {
    if (!limits || isPaused) return;

    // Bypass if the specific domain or its root wildcard is snoozed
    if (snoozedDomains[domain]) return;
    for (const snoozeDom of Object.keys(snoozedDomains)) {
        if (snoozeDom.startsWith('*.') && (domain === snoozeDom.slice(2) || domain.endsWith('.' + snoozeDom.slice(2)))) {
            return;
        }
    }

    // Get current tab URL to preserve it
    const currentUrl = activeTabDomain ? `https://${activeTabDomain}` : '';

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
    // try to get the full URL of the currently active tab to preserve it, fallback to domain if unavailable
    browser.tabs.get(tabId).then(tab => {
        const originalUrl = tab.url || `https://${domain}`;
        const blockedUrl = browser.runtime.getURL(`blocked/blocked.html?domain=${encodeURIComponent(domain)}&originalUrl=${encodeURIComponent(originalUrl)}`);
        browser.tabs.update(tabId, { url: blockedUrl });
    }).catch(err => {
        // Fallback if we can't get the tab details
        const blockedUrl = browser.runtime.getURL(`blocked/blocked.html?domain=${encodeURIComponent(domain)}`);
        browser.tabs.update(tabId, { url: blockedUrl });
    });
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
browser.runtime.onMessage.addListener((message, sender) => {
    if (message.action === 'closeTab') {
        let closingTabId = (sender.tab && sender.tab.id) ? sender.tab.id : activeTabId;
        if (closingTabId) {
            browser.tabs.remove(closingTabId).catch(err => console.error("Failed to close tab:", err));
        }
        return Promise.resolve({ success: true });
    } else if (message.action === 'getSettings') {
        const domainOption = message.domain;
        const today = getTodayString();
        return browser.storage.local.get(['snoozeEnabled', 'snoozeDuration', 'snoozeStats']).then(data => {
            let stats = null;
            if (domainOption && data.snoozeStats && data.snoozeStats[today] && data.snoozeStats[today][domainOption]) {
                stats = data.snoozeStats[today][domainOption];
            }
            return {
                snoozeEnabled: data.snoozeEnabled !== false,
                snoozeDuration: data.snoozeDuration || 5,
                snoozeStats: stats
            };
        }).catch(err => {
            return { snoozeEnabled: true, snoozeDuration: 5, snoozeStats: null };
        });
    } else if (message.action === 'snoozeTab') {
        const domainToSnooze = message.domain;
        const targetUrl = message.originalUrl || `https://${domainToSnooze.startsWith('*.') ? domainToSnooze.slice(2) : domainToSnooze}`;

        return browser.storage.local.get('snoozeDuration').then(data => {
            const minutes = data.snoozeDuration || 5; // Default 5 mins
            const expiry = Date.now() + (minutes * 60 * 1000);

            snoozedDomains[domainToSnooze] = expiry;

            const today = getTodayString();
            browser.storage.local.get('snoozeStats').then(statsData => {
                let allStats = statsData.snoozeStats || {};
                if (!allStats[today]) allStats[today] = {};
                if (!allStats[today][domainToSnooze]) allStats[today][domainToSnooze] = { count: 0, minutes: 0 };

                allStats[today][domainToSnooze].count += 1;
                allStats[today][domainToSnooze].minutes += minutes;

                browser.storage.local.set({ snoozeStats: allStats });
            }).catch(e => console.error(e));

            // Optional: Backup redirection if the client-side redirect fails
            const targetTabId = (sender.tab && sender.tab.id) ? sender.tab.id : activeTabId;
            if (targetTabId) {
                browser.tabs.update(targetTabId, { url: targetUrl }).catch(() => { });
            }

            return { success: true, targetUrl: targetUrl };
        }).catch(err => {
            return { success: false };
        });
    }
});
