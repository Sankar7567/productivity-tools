const path = require('path');

class BasePlugin {
  constructor() {
    this.id = 'base-plugin';
    this.name = 'Base Plugin';
    this.description = 'Base plugin class interface.';
    this.category = 'Files';
    this.icon = '⚙️';
    this.version = '1.0.0';
    this.author = 'Core Team';
    this.supportedOS = ['all'];
    this.disabled = false;
    
    // Default empty schemas
    this.inputSchema = {};
    this.outputSchema = {};
  }

  // Simple schema validator.
  // Can be expanded to support full JSON Schema validator if needed.
  validate(input) {
    if (!input || typeof input !== 'object') {
      return { valid: false, error: 'Input must be a valid object.' };
    }

    for (const [key, rules] of Object.entries(this.inputSchema)) {
      if (rules.required && (input[key] === undefined || input[key] === null || input[key] === '')) {
        return { valid: false, error: `Required input field "${key}" is missing.` };
      }
      if (input[key] !== undefined && rules.type) {
        if (rules.type === 'array' && !Array.isArray(input[key])) {
          return { valid: false, error: `Field "${key}" must be an array.` };
        }
        if (rules.type !== 'array' && typeof input[key] !== rules.type) {
          return { valid: false, error: `Field "${key}" must be of type "${rules.type}".` };
        }
      }
    }

    return { valid: true };
  }

  // Abstract execution method
  async execute(input, progressCallback, cancellationToken) {
    throw new Error('Plugin must implement execute method.');
  }

  // Verify outputs generated are correct
  verifyOutput(output) {
    if (!output || typeof output !== 'object') {
      return { valid: false, error: 'Output must be a valid object.' };
    }

    for (const [key, rules] of Object.entries(this.outputSchema)) {
      if (rules.required && (output[key] === undefined || output[key] === null)) {
        return { valid: false, error: `Required output field "${key}" is missing.` };
      }
    }

    return { valid: true };
  }

  help() {
    return `Plugin ${this.name} (${this.version}) by ${this.author}. Description: ${this.description}`;
  }

  examples() {
    return [];
  }
}

module.exports = BasePlugin;
