const crypto = require('crypto');
const logger = require('../services/logger');
const pluginRegistry = require('./plugin-registry');
const { ExecutionEngine, CancellationToken } = require('./execution-engine');
const ToolResult = require('./tool-result');

class PluginManager {
  constructor(registry = pluginRegistry) {
    this.registry = registry;
    this.activeExecutions = new Map(); // execId => CancellationToken
  }

  initialize() {
    this.registry.initialize();
  }

  getAllPlugins() {
    return this.registry.getAllPlugins().map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      icon: p.icon,
      version: p.version,
      author: p.author,
      supportedOS: p.supportedOS,
      inputSchema: p.inputSchema,
      outputSchema: p.outputSchema,
      help: typeof p.help === 'function' ? p.help() : '',
      examples: typeof p.examples === 'function' ? p.examples() : []
    }));
  }

  async run(pluginId, input, browserWindow) {
    const execId = crypto.randomUUID();
    const plugin = this.registry.getPlugin(pluginId);

    if (!plugin) {
      const errorMsg = `Plugin with ID "${pluginId}" not found.`;
      logger.error('PluginManager', errorMsg);
      // Immediately return an error result to the window via a delayed task
      setImmediate(() => {
        if (browserWindow && !browserWindow.isDestroyed()) {
          browserWindow.webContents.send('plugins:finished', {
            execId,
            result: ToolResult.fail(errorMsg)
          });
        }
      });
      return execId;
    }

    const cancellationToken = new CancellationToken();
    this.activeExecutions.set(execId, cancellationToken);

    logger.info('PluginManager', `Started plugin execution [ID: ${execId}] for: "${plugin.name}"`);

    // Async execution execution pipeline so we don't block the IPC return
    (async () => {
      try {
        const progressCallback = (status, percent) => {
          if (browserWindow && !browserWindow.isDestroyed()) {
            browserWindow.webContents.send('plugins:progress', {
              execId,
              status,
              percent
            });
          }
        };

        const result = await ExecutionEngine.run(plugin, input, progressCallback, cancellationToken);
        
        if (browserWindow && !browserWindow.isDestroyed()) {
          browserWindow.webContents.send('plugins:finished', {
            execId,
            result
          });
        }
      } catch (err) {
        logger.error('PluginManager', `Unhandled crash in plugin execution pipeline for ${pluginId}`, err);
        if (browserWindow && !browserWindow.isDestroyed()) {
          browserWindow.webContents.send('plugins:finished', {
            execId,
            result: ToolResult.fail(`Fatal error: ${err.message}`)
          });
        }
      } finally {
        this.activeExecutions.delete(execId);
      }
    })();

    // Return the execution ID immediately
    return execId;
  }

  cancel(execId) {
    const token = this.activeExecutions.get(execId);
    if (token) {
      token.cancel();
      this.activeExecutions.delete(execId);
      logger.info('PluginManager', `Cancellation requested for execution [ID: ${execId}]`);
      return true;
    }
    logger.warn('PluginManager', `Attempted to cancel execution [ID: ${execId}] but it was not found.`);
    return false;
  }
}

const instance = new PluginManager();
module.exports = instance;
module.exports.PluginManager = PluginManager;
