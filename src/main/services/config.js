const fs = require('fs');
const path = require('path');

class ConfigManager {
  constructor(options = {}) {
    this.userDataPath = options.userDataPath || '';
    this.configPath = '';
    this.settings = {};
    
    this.defaults = {
      theme: 'dark',
      language: 'en',
      outputDir: '',
      window: {
        width: 1000,
        height: 700,
        x: undefined,
        y: undefined
      }
    };
  }

  initialize(defaultOutputDir) {
    if (!this.userDataPath) {
      try {
        const { app } = require('electron');
        this.userDataPath = app.getPath('userData');
      } catch (e) {
        this.userDataPath = path.join(process.cwd(), '.test-user-data');
      }
    }

    if (!fs.existsSync(this.userDataPath)) {
      fs.mkdirSync(this.userDataPath, { recursive: true });
    }

    this.configPath = path.join(this.userDataPath, 'config.json');
    
    this.defaults.outputDir = defaultOutputDir || path.join(this.userDataPath, 'outputs');
    
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readFileSync(this.configPath, 'utf8');
        const parsed = JSON.parse(data);
        this.settings = { ...this.defaults, ...parsed };
        this.settings.window = { ...this.defaults.window, ...parsed.window };
      } else {
        this.settings = { ...this.defaults };
        this.save();
      }
    } catch (error) {
      this.settings = { ...this.defaults };
      this.save();
    }
  }

  get(key) {
    return this.settings[key];
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }

  save() {
    if (!this.configPath) return;
    try {
      fs.writeFileSync(this.configPath, JSON.stringify(this.settings, null, 2), 'utf8');
    } catch (error) {
      console.error('Failed to save config:', error);
    }
  }

  reset() {
    this.settings = { ...this.defaults };
    this.save();
  }
}

const instance = new ConfigManager();
module.exports = instance;
module.exports.ConfigManager = ConfigManager;
