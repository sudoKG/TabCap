const urlParams = new URLSearchParams(window.location.search);
const domain = urlParams.get('domain');
const originalUrl = urlParams.get('originalUrl');
// Fallback robust API detector
const extApi = (typeof browser !== 'undefined') ? browser : ((typeof chrome !== 'undefined') ? chrome : null);
let currentSnoozeDuration = 5;

if (domain) {
    document.getElementById('domain-display').textContent = domain;

    // Fetch snooze settings via background script message
    if (extApi && extApi.runtime) {
        try {
            let msgPromise;
            if (extApi.runtime.sendMessage.length === 1 || typeof browser !== 'undefined') {
                // Promise based (Firefox natively or polyfilled)
                msgPromise = extApi.runtime.sendMessage({ action: 'getSettings', domain: domain });
            } else {
                // Callback based (Chrome natively)
                msgPromise = new Promise(resolve => {
                    extApi.runtime.sendMessage({ action: 'getSettings', domain: domain }, resolve);
                });
            }

            msgPromise.then(response => {
                if (response && response.snoozeEnabled === false) {
                    document.getElementById('snooze-container').style.display = 'none';
                }
                if (response && response.snoozeDuration) {
                    currentSnoozeDuration = response.snoozeDuration;
                    document.getElementById('snooze-btn').textContent = `Snooze ${currentSnoozeDuration}m`;
                }
                if (response && response.snoozeStats) {
                    const statsEl = document.getElementById('snooze-stats');
                    if (statsEl) {
                        statsEl.textContent = `Snoozed ${response.snoozeStats.count} time${response.snoozeStats.count > 1 ? 's' : ''} (${response.snoozeStats.minutes}m total) today`;
                        statsEl.style.display = 'block';
                    }
                }
            }).catch(err => {
                console.error("Messaging error:", err);
            });
        } catch (e) {
            console.error("Error setting up message:", e);
        }
    }
}

document.getElementById('snooze-btn').addEventListener('click', () => {
    if (domain && extApi && extApi.runtime) {
        // Disable button to prevent double-clicks
        const btn = document.getElementById('snooze-btn');
        btn.disabled = true;
        btn.style.opacity = "0.7";
        btn.textContent = "Snoozing...";

        try {
            let msgPromise;
            if (extApi.runtime.sendMessage.length === 1 || typeof browser !== 'undefined') {
                msgPromise = extApi.runtime.sendMessage({ action: 'snoozeTab', domain: domain, originalUrl: originalUrl });
            } else {
                msgPromise = new Promise(resolve => {
                    extApi.runtime.sendMessage({ action: 'snoozeTab', domain: domain, originalUrl: originalUrl }, resolve);
                });
            }

            msgPromise.then(response => {
                if (response && response.success) {
                    window.location.href = response.targetUrl;
                } else {
                    btn.disabled = false;
                    btn.style.opacity = "1";
                    btn.textContent = `Snooze ${currentSnoozeDuration}m`;
                    alert("Failed to snooze. Response: " + JSON.stringify(response));
                }
            }).catch(err => {
                console.error("Snooze message error:", err);
                btn.disabled = false;
                btn.style.opacity = "1";
                btn.textContent = `Snooze ${currentSnoozeDuration}m`;
                alert("Error communicating with background: " + err.message);
            });
        } catch (e) {
            btn.disabled = false;
            btn.style.opacity = "1";
            btn.textContent = `Snooze ${currentSnoozeDuration}m`;
            alert("Exception: " + e.message);
        }
    }
});

document.getElementById('close-btn').addEventListener('click', () => {
    if (extApi && extApi.runtime) {
        // Send a message to the background script to close this tab
        try {
            if (extApi.runtime.sendMessage.length === 1 || typeof browser !== 'undefined') {
                extApi.runtime.sendMessage({ action: 'closeTab' });
            } else {
                extApi.runtime.sendMessage({ action: 'closeTab' }, () => { });
            }
        } catch (e) {
            window.close();
        }
    } else {
        window.close();
    }
});
