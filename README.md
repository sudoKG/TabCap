# TabCap

TabCap is a beautifully designed, privacy-focused productivity tool for Firefox that helps you take control of your screen time. It automatically tracks the time you spend on active tabs and gives you a sleek dashboard to view your daily usage statistics. 

All of your tracking activity and settings are stored locally on your device. We do not collect, transmit, or share any of your personal data.

## 🚀 Key Features

* **Daily Time Limits:** Set specific time limits for distracting domains (like `reddit.com`), or use wildcards to easily block entire sites and all their subdomains at once (like `*.youtube.com`).
* **Visual Dashboard:** View your daily, weekly, and monthly usage statistics through modern SVG gauge charts. Tracked domains are split cleanly into "Limited Sites" and "Uncapped Sites".
* **Smart Blocking:** Automatically redirects you to a block screen when your time limit is reached, preserving your exact original URL so you can jump right back to where you were later.
* **Snooze Functionality:** Need just 5 more minutes? Easily snooze the block screen to wrap up your work. The block screen tracks and displays how many times you've snoozed for the day.
* **Pause Mode:** Temporarily disable all tracking and blocking with a single click from the toolbar.
* **Privacy First:** All data is stored locally on your device using your browser's local storage.
* **Export & Import:** Easily back up and transfer your limits and settings across devices via standard JSON.

## 🛠️ Tech Stack & Philosophy

TabCap is built entirely with standard web technologies. It does not rely on any complex external dependencies, build tools, transpilations, or UI frameworks.

* **HTML/CSS/JS**: Vanilla, modern Javascript. No bundlers (like Webpack), minifiers, or templating engines.
* **DOM Safety**: All DOM manipulation uses secure methods like `DOMParser` and `.replaceChildren()`. The codebase is completely free of `.innerHTML` or `.insertAdjacentHTML()` assignments, ensuring maximum protection against XSS vulnerabilities and smooth compliance with Mozilla's Add-on store requirements.

## 📥 Installation (From Source)

Because TabCap relies on standard web extension APIs and requires no compilation step, you can run it directly from source in Firefox.

1. Clone or download this repository to your local machine:
   ```bash
   git clone https://github.com/yourusername/TabCap.git
   ```
2. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
3. Click on the **"Load Temporary Add-on..."** button.
4. Select the `manifest.json` file inside the `TabCap` directory.
5. The TabCap icon should now appear in your toolbar!

## 📦 Building the Extension Archive

If you'd like to bundle the extension into a `.zip` file for distribution or uploading to the Firefox Add-on Developer Hub, you can use Mozilla's `web-ext` CLI tool.

1. Install `web-ext` globally via npm:
   ```bash
   npm install --global web-ext
   ```
2. Run the build command inside the project directory:
   ```bash
   web-ext build
   ```
3. Your compiled `.zip` file will be waiting in the `web-ext-artifacts` directory.

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!
Feel free to check the [issues page](https://github.com/yourusername/TabCap/issues) if you want to contribute.

## 📄 License

This project is licensed under the [MIT License](LICENSE).
