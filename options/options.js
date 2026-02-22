// options.js

document.addEventListener('DOMContentLoaded', restoreOptions);
document.getElementById('add-btn').addEventListener('click', saveOption);

// Ensure correct syntax for iterating options
function renderLimits(limits) {
    const limitsList = document.getElementById('limits-list');
    const noLimitsState = document.getElementById('no-limits');

    limitsList.innerHTML = '';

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
    browser.storage.local.get('limits').then(data => {
        let limits = data.limits || {};
        renderLimits(limits);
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
