class ToolResult {
  constructor({
    success = false,
    executionTime = 0,
    generatedFiles = [],
    warnings = [],
    errors = [],
    logs = [],
    progressSummary = ''
  } = {}) {
    this.success = success;
    this.executionTime = executionTime; // In milliseconds
    this.generatedFiles = Array.isArray(generatedFiles) ? generatedFiles : [];
    this.warnings = Array.isArray(warnings) ? warnings : [];
    this.errors = Array.isArray(errors) ? errors : [];
    this.logs = Array.isArray(logs) ? logs : [];
    this.progressSummary = progressSummary || '';
  }

  static fail(message, errors = [], logs = []) {
    return new ToolResult({
      success: false,
      errors: [message, ...errors],
      logs
    });
  }
}

module.exports = ToolResult;
