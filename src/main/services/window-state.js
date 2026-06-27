const configManager = require('./config');

class WindowStateManager {
  constructor(config = configManager) {
    this.config = config;
    this.window = null;
    this.saveTimeout = null;
    this.debounceMs = 250;
  }

  getBounds() {
    const saved = this.config.get('window') || {};
    return {
      width: saved.width || 1000,
      height: saved.height || 700,
      x: saved.x,
      y: saved.y
    };
  }

  manage(browserWindow) {
    this.window = browserWindow;

    const updateState = () => {
      if (this.saveTimeout) {
        clearTimeout(this.saveTimeout);
      }
      this.saveTimeout = setTimeout(() => {
        this.saveState();
      }, this.debounceMs);
    };

    this.window.on('resize', updateState);
    this.window.on('move', updateState);
    this.window.on('close', () => {
      if (this.saveTimeout) {
        clearTimeout(this.saveTimeout);
      }
      this.saveState();
    });
  }

  saveState() {
    if (!this.window || this.window.isDestroyed()) return;

    try {
      const bounds = this.window.getBounds();
      const isMaximized = this.window.isMaximized();
      
      // If maximized, we don't save the maximized width/height as normal bounds
      // so when user restores they get the previous size.
      if (!isMaximized) {
        this.config.set('window', {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y
        });
      }
    } catch (err) {
      console.error('Failed to save window state:', err);
    }
  }
}

const instance = new WindowStateManager();
module.exports = instance;
module.exports.WindowStateManager = WindowStateManager;
