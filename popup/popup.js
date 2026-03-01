// popup.js

document.addEventListener('DOMContentLoaded', () => {
    loadStats('daily');

    document.getElementById('options-btn').addEventListener('click', () => {
        if (browser.runtime.openOptionsPage) {
            browser.runtime.openOptionsPage();
        } else {
            window.open(browser.runtime.getURL('options/options.html'));
        }
    });

    const pauseBtn = document.getElementById('pause-btn');

    // SVG icons
    const pauseIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
    const playIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;

    function updatePauseBtn(isPaused) {
        const parser = new DOMParser();
        if (isPaused) {
            const doc = parser.parseFromString(playIcon, 'text/html');
            pauseBtn.replaceChildren(...doc.body.childNodes);
            pauseBtn.title = "Resume Blocking";
            pauseBtn.style.color = "var(--danger-color)";
        } else {
            const doc = parser.parseFromString(pauseIcon, 'text/html');
            pauseBtn.replaceChildren(...doc.body.childNodes);
            pauseBtn.title = "Pause Blocking";
            pauseBtn.style.color = "var(--text-muted)";
        }
    }

    browser.storage.local.get('isPaused').then(data => {
        updatePauseBtn(data.isPaused);
    });

    pauseBtn.addEventListener('click', () => {
        browser.storage.local.get('isPaused').then(data => {
            const newState = !data.isPaused;
            browser.storage.local.set({ isPaused: newState }).then(() => {
                updatePauseBtn(newState);
            });
        });
    });

    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Manage active states
            tabBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');

            const tabType = e.target.getAttribute('data-tab');
            loadStats(tabType);
        });
    });
});

// Format time from milliseconds to readable string (e.g., "1h 30m" or "45m")
function formatTime(ms) {
    const totalMinutes = Math.floor(ms / (1000 * 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
}

// Get the key string depending on the tab (daily, weekly, monthly)
function getDateKey(type) {
    const date = new Date();
    if (type === 'daily') {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    } else if (type === 'weekly') {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
        return `${d.getUTCFullYear()}-W${weekNo}`;
    } else if (type === 'monthly') {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }
}

function loadStats(type) {
    const dateKey = getDateKey(type);

    browser.storage.local.get(['usage', 'limits']).then(data => {
        const usageData = data.usage || {};
        const currentData = usageData[dateKey] || {};
        const limits = data.limits || {};

        displayStats(currentData, limits, type);
    });
}

// SVG Gauge Creation
function createGauge(percentage) {
    const radius = 18;
    const circumference = 2 * Math.PI * radius;
    // Cap percentage at 100 for visual
    const fillPercent = Math.min(Math.max(percentage, 0), 100);
    const offset = circumference - (fillPercent / 100) * circumference;

    let colorClass = 'gauge-progress';
    if (percentage >= 100) {
        colorClass += ' danger';
    } else if (percentage >= 80) {
        colorClass += ' warning';
    }

    return `
        <div class="gauge-container">
            <svg class="gauge-svg" viewBox="0 0 44 44">
                <circle class="gauge-bg" cx="22" cy="22" r="${radius}"></circle>
                <circle class="${colorClass}" cx="22" cy="22" r="${radius}" 
                    stroke-dasharray="${circumference}" 
                    stroke-dashoffset="${offset}"></circle>
            </svg>
            <div class="gauge-text">${Math.round(fillPercent)}%</div>
        </div>
    `;
}

function displayStats(data, limits, type) {
    const activeLimitsSection = document.getElementById('active-limits-section');
    const activeLimitsList = document.getElementById('active-limits-list');
    const uncappedSitesSection = document.getElementById('uncapped-sites-section');
    const uncappedSitesList = document.getElementById('uncapped-sites-list');
    const noDataMsg = document.getElementById('no-data');

    activeLimitsList.replaceChildren(); // Clear previous
    uncappedSitesList.replaceChildren(); // Clear previous

    if (Object.keys(data).length === 0) {
        activeLimitsSection.classList.add('hidden');
        uncappedSitesSection.classList.add('hidden');
        noDataMsg.classList.remove('hidden');
        return;
    }

    noDataMsg.classList.add('hidden');
    let hasActiveLimits = false;
    let hasUncapped = false;

    // Sort domains by time spent (descending)
    const sortedDomains = Object.keys(data).sort((a, b) => data[b] - data[a]);

    // Helper to check if domain is limited
    function isDomainLimited(dom) {
        if (limits[dom]) return true;
        for (const limitDomain of Object.keys(limits)) {
            if (limitDomain.startsWith('*.')) {
                const rootDomain = limitDomain.slice(2);
                if (dom === rootDomain || dom.endsWith('.' + rootDomain)) {
                    return true;
                }
            }
        }
        return false;
    }

    // Find highest non-limited time if no limits apply to scale gauge reasonably
    let maxTimeMs = 1;
    let totalTimeMs = 0;
    sortedDomains.forEach(dom => {
        totalTimeMs += data[dom];
        if (data[dom] > maxTimeMs && !isDomainLimited(dom)) {
            maxTimeMs = data[dom];
        }
    });

    sortedDomains.forEach(domain => {
        const timeMs = data[domain];
        // Skip display for very small amounts of time (under 1 minute)
        if (timeMs < 60000) return;

        const li = document.createElement('li');

        let percentage = 0;
        let timeLabel = formatTime(timeMs);

        let matchedLimitMs = 0;
        let wildcardMatched = false;
        let wildcardTotalMs = timeMs;

        if (limits[domain]) {
            matchedLimitMs = limits[domain] * 60 * 1000;
        } else {
            // Check wildcards
            for (const [limitDomain, limitMinutes] of Object.entries(limits)) {
                if (limitDomain.startsWith('*.')) {
                    const rootDomain = limitDomain.slice(2);
                    if (domain === rootDomain || domain.endsWith('.' + rootDomain)) {
                        matchedLimitMs = limitMinutes * 60 * 1000;
                        wildcardMatched = true;

                        wildcardTotalMs = 0;
                        for (const [trackedDomain, ms] of Object.entries(data)) {
                            if (trackedDomain === rootDomain || trackedDomain.endsWith('.' + rootDomain)) {
                                wildcardTotalMs += ms;
                            }
                        }
                        break;
                    }
                }
            }
        }

        if (matchedLimitMs > 0 && type === 'daily') {
            percentage = wildcardMatched ? (wildcardTotalMs / matchedLimitMs) * 100 : (timeMs / matchedLimitMs) * 100;
            timeLabel += ` / ${formatTime(matchedLimitMs)}`;
        } else if (type !== 'daily' && totalTimeMs > 0) {
            const relPercent = Math.round((timeMs / totalTimeMs) * 100);
            timeLabel += ` (${relPercent}%)`;
        }

        const infoDiv = document.createElement('div');
        infoDiv.className = 'domain-info';

        const domainSpan = document.createElement('span');
        domainSpan.className = 'domain';
        domainSpan.textContent = domain.charAt(0).toUpperCase() + domain.slice(1);
        domainSpan.title = domain;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'time';
        timeSpan.textContent = timeLabel;

        infoDiv.appendChild(domainSpan);
        infoDiv.appendChild(timeSpan);

        li.appendChild(infoDiv);

        // Add gauge only if the domain has a set limit for the day
        if (matchedLimitMs > 0 && type === 'daily') {
            const parser = new DOMParser();
            const doc = parser.parseFromString(createGauge(percentage), 'text/html');
            while (doc.body.firstChild) {
                li.appendChild(doc.body.firstChild);
            }
        } else if (matchedLimitMs === 0) {
            const addBtn = document.createElement('button');
            addBtn.className = 'quick-add-btn';

            const parser = new DOMParser();
            const doc = parser.parseFromString(`
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>`, 'text/html');
            addBtn.replaceChildren(...doc.body.childNodes);

            addBtn.title = 'Add Limit';
            addBtn.addEventListener('click', () => {
                const optionsUrl = browser.runtime.getURL(`options/options.html?domain=${encodeURIComponent(domain)}`);
                if (typeof browser !== 'undefined' && browser.tabs && browser.tabs.create) {
                    browser.tabs.create({ url: optionsUrl });
                } else {
                    window.open(optionsUrl);
                }
            });
            li.appendChild(addBtn);
        }

        if (matchedLimitMs > 0) {
            hasActiveLimits = true;
            activeLimitsList.appendChild(li);
        } else {
            hasUncapped = true;
            uncappedSitesList.appendChild(li);
        }
    });

    if (hasActiveLimits) {
        activeLimitsSection.classList.remove('hidden');
    } else {
        activeLimitsSection.classList.add('hidden');
    }

    if (hasUncapped) {
        uncappedSitesSection.classList.remove('hidden');
    } else {
        uncappedSitesSection.classList.add('hidden');
    }
}
