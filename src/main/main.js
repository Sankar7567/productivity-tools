const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

// 1. Establish early crash handling so we catch startup errors
const logger = require('./services/logger');

function showCrashDialog(error, isMainProcess = true) {
  const processType = isMainProcess ? 'Main Process' : 'Renderer Process';
  const errorMessage = error ? error.message || error.toString() : 'Unknown error';
  const errorStack = error ? error.stack || '' : '';

  try {
    dialog.showErrorBox(
      'Application Crash',
      `A fatal error occurred in the application ${processType}.\n\n` +
      `Error: ${errorMessage}\n\n` +
      `The error has been written to the application log. The application will now close.`
    );
  } catch (e) {
    // If electron dialog is not available (e.g. before app is ready), write to stderr
    console.error('Fatal crash dialog failed to display:', e);
  }
}

process.on('uncaughtException', (error) => {
  // Log fatal exception
  logger.fatal('MainProcess', 'Uncaught exception in main process', error);
  showCrashDialog(error, true);
  app.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  logger.fatal('MainProcess', 'Unhandled promise rejection in main process', error);
  showCrashDialog(error, true);
  app.exit(1);
});

// 2. Load other modules
const configManager = require('./services/config');
const outputManager = require('./services/output');
const windowStateManager = require('./services/window-state');
const pluginManager = require('./plugins/plugin-manager');
const { setupIpc } = require('./ipc');

let mainWindow = null;

function createWindow() {
  // Initialize services
  logger.initialize();
  logger.info('Lifecycle', 'Application is starting...');

  // Setup default output dir as Documents/OmniToolOutputs
  const defaultOutputDir = path.join(app.getPath('documents'), 'OmniToolOutputs');
  configManager.initialize(defaultOutputDir);
  outputManager.ensureDirExists(configManager.get('outputDir'));

  // Initialize plugins
  pluginManager.initialize();

  // Get window bounds from persistence
  const bounds = windowStateManager.getBounds();

  // Create the browser window.
  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 800,
    minHeight: 600,
    title: 'OmniTool Platform',
    webPreferences: {
      preload: path.join(__dirname, '../renderer/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    },
    // Modern titlebar styling if desired, but default title bar is fine for native feel
    show: false // Don't show the window until it's ready to prevent visual flashing
  });

  // Track window state size and position
  windowStateManager.manage(mainWindow);

  // Set up IPC communication
  setupIpc(mainWindow);

  // Hide the default electron menu for a clean app shell look
  mainWindow.setMenuBarVisibility(false);

  // Load the index.html of the app.
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Show when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    logger.info('Lifecycle', 'Main application window displayed');
  });

  // Graceful shutdown logging
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Catch renderer crashes
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    const errorMsg = `Renderer process gone. Reason: ${details.reason}, Exit Code: ${details.exitCode}`;
    const err = new Error(errorMsg);
    logger.fatal('RendererProcess', 'Renderer process crashed', err);
    showCrashDialog(err, false);
    app.quit();
  });
}

// Ensure single instance lock
const additionalData = { myKey: 'omnitool-platform' };
const gotTheLock = app.requestSingleInstanceLock(additionalData);

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory, additionalData) => {
    // If someone tries to run a second instance, focus our window.
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      logger.info('Lifecycle', 'Second instance execution prevented, focusing main window.');
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', function () {
  logger.info('Lifecycle', 'All windows closed, quitting application.');
  logger.info('Lifecycle', 'Application has exited cleanly.');
  app.quit();
});
