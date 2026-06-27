const { ipcMain, dialog } = require('electron');
const configManager = require('./services/config');
const logger = require('./services/logger');
const outputManager = require('./services/output');
const pluginManager = require('./plugins/plugin-manager');

function setupIpc(mainWindow) {
  // Config IPC handlers
  ipcMain.handle('config:get', (event, key) => {
    try {
      return configManager.get(key);
    } catch (err) {
      logger.error('IPC', `Error in config:get for key ${key}`, err);
      throw err;
    }
  });

  ipcMain.handle('config:set', (event, { key, value }) => {
    try {
      configManager.set(key, value);
      logger.info('Config', `Setting changed: ${key} = ${JSON.stringify(value)}`);
      return { success: true };
    } catch (err) {
      logger.error('IPC', `Error in config:set for key ${key}`, err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('config:getAll', () => {
    try {
      return configManager.settings;
    } catch (err) {
      logger.error('IPC', 'Error in config:getAll', err);
      throw err;
    }
  });

  // Output directory IPC handlers
  ipcMain.handle('output:getDir', () => {
    try {
      return outputManager.getOutputDir();
    } catch (err) {
      logger.error('IPC', 'Error in output:getDir', err);
      throw err;
    }
  });

  ipcMain.handle('output:setDir', (event, dirPath) => {
    try {
      const updatedDir = outputManager.setOutputDir(dirPath);
      logger.info('Output', `Output directory updated to: ${updatedDir}`);
      return { success: true, path: updatedDir };
    } catch (err) {
      logger.error('IPC', `Error setting output directory to ${dirPath}`, err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('output:validate', (event, dirPath) => {
    try {
      return outputManager.validateDir(dirPath);
    } catch (err) {
      logger.error('IPC', `Error validating output directory ${dirPath}`, err);
      return { valid: false, error: err.message };
    }
  });

  ipcMain.handle('output:generateSafePath', (event, filename) => {
    try {
      return outputManager.generateSafePath(filename);
    } catch (err) {
      logger.error('IPC', `Error generating safe path for ${filename}`, err);
      throw err;
    }
  });

  // Plugin IPC handlers
  ipcMain.handle('plugins:list', () => {
    try {
      return pluginManager.getAllPlugins();
    } catch (err) {
      logger.error('IPC', 'Error in plugins:list', err);
      throw err;
    }
  });

  ipcMain.handle('plugins:execute', (event, { pluginId, input }) => {
    try {
      return pluginManager.run(pluginId, input, mainWindow);
    } catch (err) {
      logger.error('IPC', `Error initiating plugin execution for ${pluginId}`, err);
      throw err;
    }
  });

  ipcMain.handle('plugins:cancel', (event, execId) => {
    try {
      return pluginManager.cancel(execId);
    } catch (err) {
      logger.error('IPC', `Error cancelling plugin execution ${execId}`, err);
      throw err;
    }
  });

  // Logger IPC handlers
  ipcMain.on('logger:log', (event, { level, category, message, error }) => {
    try {
      logger.log(level, category, message, error);
    } catch (err) {
      console.error('Failed to log message from renderer:', err);
    }
  });

  // Crash report handler
  ipcMain.on('app:crash', (event, { message, stack }) => {
    const errorObj = { stack, toString: () => message };
    logger.fatal('RendererProcess', `Unhandled exception in frontend: ${message}`, errorObj);
    
    // Show friendly dialog
    dialog.showErrorBox(
      'Application Error',
      `An unexpected error occurred in the front-end interface:\n\n${message}\n\nThis event has been logged. You may restart the application.`
    );
  });
}

module.exports = { setupIpc };
