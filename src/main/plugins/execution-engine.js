const logger = require('../services/logger');
const ToolResult = require('./tool-result');

class CancellationToken {
  constructor() {
    this.isCancelled = false;
    this.cancelCallbacks = [];
  }

  cancel() {
    if (this.isCancelled) return;
    this.isCancelled = true;
    this.cancelCallbacks.forEach(cb => {
      try {
        cb();
      } catch (e) {
        logger.error('CancellationToken', 'Error in cancel callback', e);
      }
    });
  }

  onCancel(cb) {
    this.cancelCallbacks.push(cb);
  }
}

class PluginContext {
  constructor(cancellationToken, progressCallback) {
    this.cancellationToken = cancellationToken;
    this.progressCallback = progressCallback;
    this.logs = [];
    this.warnings = [];
    this.errors = [];
    this.progressSummary = 'Starting...';
  }

  log(message) {
    this.logs.push(`[LOG] ${message}`);
    logger.info('PluginExecution', message);
  }

  warn(message) {
    this.warnings.push(message);
    this.logs.push(`[WARN] ${message}`);
    logger.warn('PluginExecution', message);
  }

  error(message) {
    this.errors.push(message);
    this.logs.push(`[ERROR] ${message}`);
    logger.error('PluginExecution', message);
  }

  progress(status, percent = 0) {
    this.progressSummary = status;
    this.progressCallback(status, percent);
  }

  get isCancelled() {
    return this.cancellationToken.isCancelled;
  }
}

class ExecutionEngine {
  static async run(plugin, input, progressCallback, cancellationToken = new CancellationToken()) {
    const startTime = Date.now();
    const context = new PluginContext(cancellationToken, progressCallback);

    context.log(`Starting execution pipeline for plugin: "${plugin.name}" (${plugin.id})`);

    // 1. Input Validation
    context.progress('Validating Input...', 5);
    try {
      const validation = plugin.validate(input);
      if (!validation.valid) {
        context.error(`Input validation failed: ${validation.error}`);
        return new ToolResult({
          success: false,
          executionTime: Date.now() - startTime,
          errors: context.errors,
          warnings: context.warnings,
          logs: context.logs,
          progressSummary: 'Input Validation Failed'
        });
      }
    } catch (err) {
      context.error(`Exception during input validation: ${err.message}`);
      return new ToolResult({
        success: false,
        executionTime: Date.now() - startTime,
        errors: context.errors,
        warnings: context.warnings,
        logs: context.logs,
        progressSummary: 'Validation Error'
      });
    }

    // Check cancellation
    if (context.isCancelled) {
      return this.createCancelledResult(startTime, context);
    }

    // 2. Execute Plugin
    context.progress('Executing Tool...', 20);
    let output = null;
    try {
      // Execute the plugin with context
      output = await plugin.execute(input, context);
    } catch (err) {
      if (context.isCancelled || err.message === 'CancellationRequested') {
        return this.createCancelledResult(startTime, context);
      }
      context.error(`Execution failed with uncaught exception: ${err.message}`);
      return new ToolResult({
        success: false,
        executionTime: Date.now() - startTime,
        errors: context.errors,
        warnings: context.warnings,
        logs: context.logs,
        progressSummary: 'Execution Crashed'
      });
    }

    // Check cancellation again
    if (context.isCancelled) {
      return this.createCancelledResult(startTime, context);
    }

    // 3. Output Verification
    context.progress('Verifying Output...', 90);
    try {
      const outputVerify = plugin.verifyOutput(output);
      if (!outputVerify.valid) {
        context.error(`Output verification failed: ${outputVerify.error}`);
        return new ToolResult({
          success: false,
          executionTime: Date.now() - startTime,
          errors: context.errors,
          warnings: context.warnings,
          logs: context.logs,
          progressSummary: 'Output Verification Failed'
        });
      }
    } catch (err) {
      context.error(`Exception during output verification: ${err.message}`);
      return new ToolResult({
        success: false,
        executionTime: Date.now() - startTime,
        errors: context.errors,
        warnings: context.warnings,
        logs: context.logs,
        progressSummary: 'Verification Error'
      });
    }

    // Log the JSON output so that the renderer UI can display it
    context.log(`[OUTPUT] ${JSON.stringify(output || {})}`);

    // 4. Create Success Result
    const duration = Date.now() - startTime;
    context.progress('Completed.', 100);
    context.log(`Plugin "${plugin.name}" completed successfully in ${duration}ms.`);

    // Extract generatedFiles if present in output
    const generatedFiles = (output && Array.isArray(output.generatedFiles)) 
      ? output.generatedFiles 
      : [];

    return new ToolResult({
      success: true,
      executionTime: duration,
      generatedFiles,
      warnings: context.warnings,
      errors: context.errors,
      logs: context.logs,
      progressSummary: 'Completed.'
    });
  }

  static createCancelledResult(startTime, context) {
    context.warn('Execution was cancelled by the user.');
    return new ToolResult({
      success: false,
      executionTime: Date.now() - startTime,
      warnings: context.warnings,
      errors: ['Execution cancelled by user.'],
      logs: context.logs,
      progressSummary: 'Cancelled.'
    });
  }
}

module.exports = {
  ExecutionEngine,
  CancellationToken,
  PluginContext
};
