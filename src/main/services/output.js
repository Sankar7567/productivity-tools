const fs = require('fs');
const path = require('path');
const configManager = require('./config');

class OutputManager {
  constructor(config = configManager) {
    this.config = config;
  }

  getOutputDir() {
    return this.config.get('outputDir');
  }

  setOutputDir(dirPath) {
    const validation = this.validateDir(dirPath);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    
    // Ensure it exists
    this.ensureDirExists(dirPath);
    this.config.set('outputDir', dirPath);
    return dirPath;
  }

  validateDir(dirPath) {
    if (!dirPath || typeof dirPath !== 'string') {
      return { valid: false, error: 'Path must be a non-empty string.' };
    }

    if (!path.isAbsolute(dirPath)) {
      return { valid: false, error: 'Path must be an absolute path.' };
    }

    try {
      // Try to create the directory if it does not exist to check validity
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      // Check if it is a directory
      const stats = fs.statSync(dirPath);
      if (!stats.isDirectory()) {
        return { valid: false, error: 'Path is not a directory.' };
      }

      // Test write access
      fs.accessSync(dirPath, fs.constants.W_OK);
      
      return { valid: true };
    } catch (err) {
      return { valid: false, error: `Directory is not writeable: ${err.message}` };
    }
  }

  ensureDirExists(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  generateSafePath(filename) {
    const outputDir = this.getOutputDir();
    if (!outputDir) {
      throw new Error('Output directory is not set or initialized.');
    }

    this.ensureDirExists(outputDir);

    // Sanitize filename to prevent directory traversal
    const safeName = path.basename(filename);
    let targetPath = path.join(outputDir, safeName);
    
    const ext = path.extname(safeName);
    const base = path.basename(safeName, ext);

    let counter = 1;
    while (fs.existsSync(targetPath)) {
      targetPath = path.join(outputDir, `${base}_${counter}${ext}`);
      counter++;
    }

    return targetPath;
  }
}

const instance = new OutputManager();
module.exports = instance;
module.exports.OutputManager = OutputManager;
