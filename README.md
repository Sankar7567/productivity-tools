# OmniTool Platform

A polished, highly extensible desktop application shell and plugin execution engine built with Electron, HTML/CSS/JS (Vanilla), and Python backend services.

## 🚀 Features

- **Responsive Application Shell**: Modern, beautiful glassmorphic sidebar layout supporting light and dark themes.
- **Dynamic Theming & Settings**: Local user configuration is persisted in a JSON file automatically.
- **Structured Log Engine**: Fully timestamped logging categorized by service, including uncaught crash exception dialogs.
- **Secure Sandbox Integration**: Secure IPC bridge mapping main process systems using `contextBridge` and `contextIsolation`.
- **Dynamic Form Generation**: Tool input parameters are parsed from plugin JSON schemas and compiled into HTML fields at runtime.
- **Python Execution Engine**: Child-process worker pipeline with cancellation token listeners and progress streams.

---

## 📁 Development Progress

- [x] **Sprint 1: Core Platform Foundation** (App Shell, Windows state, logging, theming, config).
- [x] **Sprint 2: Plugin Framework & Execution Engine** (Registry discovery, ToolResult formatting, cancellation, dynamic UI).
- [x] **Sprint 3: PDF Merge Plugin** (First production plugin, pypdf merging, dynamic reordering, post-merge count validations).
- [ ] **Sprint 4: Additional Plugins** (Split, Compress, OCR, QR, and others - future sprints).

---

## 🛠️ Quick Start

### 1. Install Dependencies
```bash
npm install
```

Ensure Python is installed and contains the `pypdf` library:
```bash
pip install pypdf
```

### 2. Run the Application
```bash
npm start
```

### 3. Secret Interactions (Developer Mode)
Click on the **OmniTool Logo** at the top left of the sidebar **5 times** to toggle **Developer Mode**. This opens a hidden pane in the navigation menu allowing hot-reloads and system crash simulation tests.

---

## 🧪 Running Automated Tests

Run the complete test suite (28 core framework tests and 13 PDF merge plugin integration tests):
```bash
npm test
```
