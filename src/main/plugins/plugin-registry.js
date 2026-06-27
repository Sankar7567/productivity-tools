const fs = require('fs');
const path = require('path');
const logger = require('../services/logger');
const BasePlugin = require('./base-plugin');

class PluginRegistry {
  constructor(options = {}) {
    this.plugins = new Map();
    // Default search directories
    this.pluginsDirs = options.pluginsDirs || [
      path.join(__dirname, '../../plugins'),
      path.join(process.cwd(), 'plugins') // backup/production external plugins folder
    ];
  }

  initialize() {
    this.plugins.clear();
    
    // Ensure plugin directories exist
    this.pluginsDirs.forEach(dir => {
      if (!fs.existsSync(dir)) {
        try {
          fs.mkdirSync(dir, { recursive: true });
        } catch (e) {
          logger.error('PluginRegistry', `Failed to create plugin dir: ${dir}`, e);
        }
      }
    });

    this.discoverPlugins();
  }

  discoverPlugins() {
    this.pluginsDirs.forEach(pluginsDir => {
      if (!fs.existsSync(pluginsDir)) return;

      try {
        const items = fs.readdirSync(pluginsDir);
        for (const item of items) {
          const itemPath = path.join(pluginsDir, item);
          const stat = fs.statSync(itemPath);

          if (stat.isDirectory()) {
            this.loadPluginFromDir(itemPath);
          }
        }
      } catch (err) {
        logger.error('PluginRegistry', `Error scanning plugins dir: ${pluginsDir}`, err);
      }
    });

    logger.info('PluginRegistry', `Discovery completed. ${this.plugins.size} plugins registered.`);
  }

  loadPluginFromDir(dirPath) {
    const entryFile = path.join(dirPath, 'index.js');
    if (!fs.existsSync(entryFile)) {
      // Not a valid plugin structure
      return;
    }

    try {
      // Clear require cache for hot-reloading
      delete require.cache[require.resolve(entryFile)];
      
      const PluginClass = require(entryFile);
      
      if (typeof PluginClass !== 'function') {
        logger.warn('PluginRegistry', `Invalid plugin export in ${entryFile}. Export must be a Class.`);
        return;
      }

      const instance = new PluginClass();
      
      if (!(instance instanceof BasePlugin)) {
        logger.warn('PluginRegistry', `Plugin in ${entryFile} does not extend BasePlugin.`);
        return;
      }

      // Check for disabled status
      if (instance.disabled) {
        logger.info('PluginRegistry', `Skipped disabled plugin: "${instance.name}" (${instance.id})`);
        return;
      }

      // Check version
      if (!instance.version || !instance.id) {
        logger.warn('PluginRegistry', `Plugin in ${entryFile} is missing required 'id' or 'version' metadata.`);
        return;
      }

      // Duplicate detection
      if (this.plugins.has(instance.id)) {
        const existing = this.plugins.get(instance.id);
        logger.warn(
          'PluginRegistry',
          `Duplicate plugin ID detected: "${instance.id}". ` +
          `Keeping: "${existing.name}" (from ${existing.dirPath}), ` +
          `Ignoring: "${instance.name}" (from ${dirPath})`
        );
        return;
      }

      // Save directory path on instance
      instance.dirPath = dirPath;
      
      this.plugins.set(instance.id, instance);
      logger.info('PluginRegistry', `Registered plugin: "${instance.name}" v${instance.version} [${instance.id}]`);
    } catch (err) {
      logger.error('PluginRegistry', `Failed to load plugin from ${dirPath}`, err);
    }
  }

  getPlugin(id) {
    return this.plugins.get(id);
  }

  getAllPlugins() {
    return Array.from(this.plugins.values());
  }

  reload() {
    logger.info('PluginRegistry', 'Hot-reloading plugins...');
    this.initialize();
  }
}

const instance = new PluginRegistry();
module.exports = instance;
module.exports.PluginRegistry = PluginRegistry;
