const fs = require('fs');
const path = require('path');

// Mock electron
jest.mock('electron', () => ({
  app: {
    getPath: (name) => {
      const path = require('path');
      if (name === 'userData') return path.join(process.cwd(), '.test-user-data-logger');
      return '/mock-path';
    }
  }
}), { virtual: true });

const { Logger } = require('../src/main/services/logger');

describe('Logger Service', () => {
  const testDir = path.join(process.cwd(), '.test-user-data-logger');
  let logger;

  beforeEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    logger = new Logger({ userDataPath: testDir });
    logger.initialize();
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  test('should create the logs folder and file automatically', () => {
    const logPath = logger.getLogPath();
    expect(fs.existsSync(path.dirname(logPath))).toBe(true);
    
    // Log a message to create the file
    logger.info('Test', 'Initializer check');
    expect(fs.existsSync(logPath)).toBe(true);
  });

  test('should write structured information log', () => {
    logger.info('Lifecycle', 'App has started');
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    
    expect(logContent).toContain('[INFO]');
    expect(logContent).toContain('[Lifecycle]');
    expect(logContent).toContain('App has started');
    // Verify ISO timestamp format in brackets (rough check)
    expect(logContent).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  test('should log errors with complete stack trace', () => {
    const error = new Error('Test exceptional condition');
    logger.error('Database', 'Failed to retrieve connection', error);
    
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    expect(logContent).toContain('[ERROR]');
    expect(logContent).toContain('[Database]');
    expect(logContent).toContain('Failed to retrieve connection');
    expect(logContent).toContain('Error Stack:');
    expect(logContent).toContain('Test exceptional condition');
  });

  test('should handle fatal crashes', () => {
    const error = new TypeError('Cannot read property of undefined');
    logger.fatal('MainProcess', 'Critical error', error);
    
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    expect(logContent).toContain('[FATAL]');
    expect(logContent).toContain('[MainProcess]');
    expect(logContent).toContain('Critical error');
  });
});
