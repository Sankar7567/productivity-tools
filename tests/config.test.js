const fs = require('fs');
const path = require('path');

// Mock electron
jest.mock('electron', () => ({
  app: {
    getPath: (name) => {
      const path = require('path');
      if (name === 'userData') return path.join(process.cwd(), '.test-user-data-config');
      return '/mock-path';
    }
  }
}), { virtual: true });

const { ConfigManager } = require('../src/main/services/config');

describe('ConfigManager', () => {
  const testDir = path.join(process.cwd(), '.test-user-data-config');
  let config;

  beforeEach(() => {
    // Clean up test directory
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    config = new ConfigManager({ userDataPath: testDir });
    config.initialize();
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  test('should load default values on first run', () => {
    expect(config.get('theme')).toBe('dark');
    expect(config.get('language')).toBe('en');
    expect(config.get('window').width).toBe(1000);
  });

  test('should persist values when set is called', () => {
    config.set('theme', 'light');
    expect(config.get('theme')).toBe('light');

    // Create a new instance pointing to same file to check persistence
    const secondConfig = new ConfigManager({ userDataPath: testDir });
    secondConfig.initialize();
    expect(secondConfig.get('theme')).toBe('light');
  });

  test('should store window dimensions and position correctly', () => {
    const bounds = { width: 1200, height: 800, x: 100, y: 150 };
    config.set('window', bounds);

    expect(config.get('window')).toEqual(bounds);

    const secondConfig = new ConfigManager({ userDataPath: testDir });
    secondConfig.initialize();
    expect(secondConfig.get('window')).toEqual(bounds);
  });

  test('should reset back to default settings', () => {
    config.set('theme', 'light');
    config.set('language', 'fr');
    config.reset();

    expect(config.get('theme')).toBe('dark');
    expect(config.get('language')).toBe('en');
  });
});
