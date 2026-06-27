const { contextBridge, ipcRenderer } = require('electron');

// Expose APIs to the Renderer process securely under the new brand
contextBridge.exposeInMainWorld('omniTool', {
  config: {
    get: (key) => ipcRenderer.invoke('config:get', key),
    set: (key, value) => ipcRenderer.invoke('config:set', { key, value }),
    getAll: () => ipcRenderer.invoke('config:getAll')
  },
  output: {
    getDir: () => ipcRenderer.invoke('output:getDir'),
    setDir: (path) => ipcRenderer.invoke('output:setDir', path),
    validate: (path) => ipcRenderer.invoke('output:validate', path),
    generateSafePath: (filename) => ipcRenderer.invoke('output:generateSafePath', filename)
  },
  plugins: {
    list: () => ipcRenderer.invoke('plugins:list'),
    execute: (pluginId, input) => ipcRenderer.invoke('plugins:execute', { pluginId, input }),
    cancel: (execId) => ipcRenderer.invoke('plugins:cancel', execId),
    onProgress: (callback) => {
      const subscription = (event, data) => callback(data);
      ipcRenderer.on('plugins:progress', subscription);
      return () => ipcRenderer.removeListener('plugins:progress', subscription);
    },
    onFinished: (callback) => {
      const subscription = (event, data) => callback(data);
      ipcRenderer.on('plugins:finished', subscription);
      return () => ipcRenderer.removeListener('plugins:finished', subscription);
    }
  },
  logger: {
    log: (level, category, message, error = null) => 
      ipcRenderer.send('logger:log', { level, category, message, error }),
    info: (category, message) => 
      ipcRenderer.send('logger:log', { level: 'INFO', category, message }),
    warn: (category, message) => 
      ipcRenderer.send('logger:log', { level: 'WARN', category, message }),
    error: (category, message, error = null) => 
      ipcRenderer.send('logger:log', { level: 'ERROR', category, message, error }),
    fatal: (category, message, error = null) => 
      ipcRenderer.send('logger:log', { level: 'FATAL', category, message, error })
  },
  app: {
    reportCrash: (message, stack) => ipcRenderer.send('app:crash', { message, stack })
  }
});
