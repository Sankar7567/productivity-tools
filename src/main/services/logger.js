const fs = require('fs');
const path = require('path');

class Logger {
  constructor(options = {}) {
    this.userDataPath = options.userDataPath || '';
    this.logsDir = '';
    this.logFilePath = '';
  }

  initialize() {
    if (!this.userDataPath) {
      try {
        const { app } = require('electron');
        this.userDataPath = app.getPath('userData');
      } catch (e) {
        this.userDataPath = path.join(process.cwd(), '.test-user-data');
      }
    }

    this.logsDir = path.join(this.userDataPath, 'logs');
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }

    this.logFilePath = path.join(this.logsDir, 'app.log');
  }

  getLogPath() {
    return this.logFilePath;
  }

  log(level, category, message, error = null) {
    if (!this.logFilePath) {
      // If logger is not initialized, log to console
      console.log(`[UNINITIALIZED] [${level}] [${category}] ${message}`);
      return;
    }

    const timestamp = new Date().toISOString();
    let logLine = `[${timestamp}] [${level}] [${category}] ${message}`;
    
    if (error) {
      logLine += `\nError Stack:\n${error.stack || error.toString()}`;
    }
    
    logLine += '\n';

    // Print to console in dev mode
    if (process.env.NODE_ENV === 'development') {
      if (level === 'ERROR' || level === 'FATAL') {
        console.error(logLine.trim());
      } else if (level === 'WARN') {
        console.warn(logLine.trim());
      } else {
        console.log(logLine.trim());
      }
    }

    try {
      fs.appendFileSync(this.logFilePath, logLine, 'utf8');
    } catch (e) {
      console.error('Failed to write log to file:', e);
    }
  }

  info(category, message) {
    this.log('INFO', category, message);
  }

  warn(category, message) {
    this.log('WARN', category, message);
  }

  error(category, message, err = null) {
    this.log('ERROR', category, message, err);
  }

  fatal(category, message, err = null) {
    this.log('FATAL', category, message, err);
  }
}

const instance = new Logger();
module.exports = instance;
module.exports.Logger = Logger;
