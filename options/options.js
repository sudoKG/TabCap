// options.js

document.addEventListener('DOMContentLoaded', () => {
    restoreOptions();
    const urlParams = new URLSearchParams(window.location.search);
    const prefillDomain = urlParams.get('domain');
    if (prefillDomain) {
        document.getElementById('domain').value = prefillDomain;
        setTimeout(() => document.getElementById('minutes').focus(), 100);
    }
});
document.getElementById('add-btn').addEventListener('click', saveOption);
document.getElementById('save-settings-btn').addEventListener('click', saveSnoozeSettings);

// Ensure correct syntax for iterating options
function renderLimits(limits) {
    const limitsList = document.getElementById('limits-list');
    const noLimitsState = document.getElementById('no-limits');

    limitsList.replaceChildren();

    if (Object.keys(limits).length === 0) {
        limitsList.classList.add('hidden');
        noLimitsState.classList.remove('hidden');
        return;
    }

    limitsList.classList.remove('hidden');
    noLimitsState.classList.add('hidden');

    for (const [domain, limit] of Object.entries(limits)) {

        const li = document.createElement('li');

        const infoDiv = document.createElement('div');
        infoDiv.className = 'limit-info';

        const domainSpan = document.createElement('span');
        domainSpan.className = 'limit-domain';
        domainSpan.textContent = domain;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'limit-time';
        timeSpan.textContent = `${limit} minutes/day`;

        infoDiv.appendChild(domainSpan);
        infoDiv.appendChild(timeSpan);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'remove-btn';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => removeOption(domain));

        li.appendChild(infoDiv);
        li.appendChild(removeBtn);
        limitsList.appendChild(li);
    }
}

// Restores limits from browser.storage and renders them
function restoreOptions() {
    browser.storage.local.get(['limits', 'snoozeDuration', 'snoozeEnabled']).then(data => {
        let limits = data.limits || {};
        renderLimits(limits);

        if (data.snoozeDuration) {
            document.getElementById('snooze-duration').value = data.snoozeDuration;
        }

        // Default to true if not explicitly set to false
        document.getElementById('snooze-enabled').checked = data.snoozeEnabled !== false;
    });
}

function saveSnoozeSettings() {
    const durationInput = parseInt(document.getElementById('snooze-duration').value, 10);
    const enabledInput = document.getElementById('snooze-enabled').checked;

    if (isNaN(durationInput) || durationInput < 1 || durationInput > 60) {
        alert("Please enter a valid snooze duration between 1 and 60 minutes.");
        return;
    }

    browser.storage.local.set({
        snoozeDuration: durationInput,
        snoozeEnabled: enabledInput
    }).then(() => {
        const btn = document.getElementById('save-settings-btn');
        const originalNodes = Array.from(btn.childNodes);

        const parser = new DOMParser();
        const doc = parser.parseFromString(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Saved!`, 'text/html');
        btn.replaceChildren(...doc.body.childNodes);

        setTimeout(() => {
            btn.replaceChildren(...originalNodes);
        }, 2000);
    });
}

function saveOption() {
    const domainInput = document.getElementById('domain').value.trim().toLowerCase();
    const minutesInput = parseInt(document.getElementById('minutes').value, 10);

    if (!domainInput || isNaN(minutesInput) || minutesInput <= 0) {
        alert("Please enter a valid domain and a time limit greater than 0.");
        return;
    }

    // Basic cleanup: remove protocols and www.
    let domain = domainInput.replace(/^(https?:\/\/)?(www\.)?/, '');

    browser.storage.local.get('limits').then(data => {
        let limits = data.limits || {};
        limits[domain] = minutesInput;

        browser.storage.local.set({ limits }).then(() => {
            document.getElementById('domain').value = '';
            document.getElementById('minutes').value = '';
            restoreOptions(); // Re-render the list
        });
    });
}

function removeOption(domain) {
    browser.storage.local.get('limits').then(data => {
        let limits = data.limits || {};
        delete limits[domain];

        browser.storage.local.set({ limits }).then(() => {
            restoreOptions(); // Re-render the list
        });
    });
}

// Data Management: Export
document.getElementById('export-btn').addEventListener('click', () => {
    browser.storage.local.get(['limits', 'snoozeDuration', 'snoozeEnabled', 'isPaused']).then(data => {
        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `tabcap_settings_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();

        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
    });
});

// Data Management: Import
const importBtn = document.getElementById('import-btn');
const importFile = document.getElementById('import-file');

importBtn.addEventListener('click', () => {
    importFile.click();
});

importFile.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const importedData = JSON.parse(e.target.result);

            // Basic validation
            if (typeof importedData === 'object' && importedData !== null) {
                browser.storage.local.set(importedData).then(() => {
                    alert("Settings successfully imported!");
                    restoreOptions();

                    // Clear the file input so the same file can be selected again if needed
                    importFile.value = '';
                });
            } else {
                alert("Invalid settings file format.");
            }
        } catch (err) {
            alert("Error reading file: " + err.message);
        }
    };
    reader.readAsText(file);
});
