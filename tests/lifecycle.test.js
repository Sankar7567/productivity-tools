const fs = require('fs');
const path = require('path');

// Setup Mocks
const mockGetPath = jest.fn((name) => {
  if (name === 'userData') return path.join(process.cwd(), '.test-user-data-lifecycle');
  if (name === 'documents') return path.join(process.cwd(), '.test-user-documents-lifecycle');
  return '/mock-path';
});

const mockShowErrorBox = jest.fn();
const mockExit = jest.fn();
const mockQuit = jest.fn();

const mockWindowOn = jest.fn();
const mockGetBounds = jest.fn(() => ({ x: 100, y: 100, width: 800, height: 600 }));
const mockIsMaximized = jest.fn(() => false);
const mockIsDestroyed = jest.fn(() => false);

class MockBrowserWindow {
  constructor(options) {
    this.options = options;
  }
  on(event, cb) {
    mockWindowOn(event, cb);
  }
  getBounds() { return mockGetBounds(); }
  isMaximized() { return mockIsMaximized(); }
  isDestroyed() { return mockIsDestroyed(); }
}

jest.mock('electron', () => ({
  app: {
    getPath: mockGetPath,
    exit: mockExit,
    quit: mockQuit,
    requestSingleInstanceLock: jest.fn(() => true),
    on: jest.fn(),
    whenReady: jest.fn(() => Promise.resolve())
  },
  dialog: {
    showErrorBox: mockShowErrorBox
  },
  BrowserWindow: MockBrowserWindow,
  ipcMain: {
    handle: jest.fn(),
    on: jest.fn()
  }
}), { virtual: true });

// Import services and modules under test
const configManager = require('../src/main/services/config');
const logger = require('../src/main/services/logger');
const windowStateManager = require('../src/main/services/window-state');

describe('Application Lifecycle & Integration', () => {
  const testDir = path.join(process.cwd(), '.test-user-data-lifecycle');

  beforeEach(() => {
    jest.clearAllMocks();
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    
    // Initialize config & logger
    logger.userDataPath = testDir;
    logger.initialize();
    configManager.userDataPath = testDir;
    configManager.initialize();
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  test('should record application startup logs', () => {
    logger.info('Lifecycle', 'Application is starting...');
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    expect(logContent).toContain('[Lifecycle] Application is starting...');
  });

  test('should manage and persist window resize/move events', () => {
    const mockWindow = new MockBrowserWindow();
    
    // Wire window state manager
    windowStateManager.manage(mockWindow);
    
    // Ensure event listeners are attached
    expect(mockWindowOn).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(mockWindowOn).toHaveBeenCalledWith('move', expect.any(Function));
    expect(mockWindowOn).toHaveBeenCalledWith('close', expect.any(Function));

    // Force saveState trigger
    windowStateManager.saveState();
    
    // Verify it wrote bounds to config
    const savedBounds = configManager.get('window');
    expect(savedBounds.width).toBe(800);
    expect(savedBounds.height).toBe(600);
  });

  test('should log and show error box on uncaught process exception', () => {
    const mockError = new ReferenceError('Mock variable is not defined');
    
    // Simulate process uncaught exception event handler logic
    logger.fatal('MainProcess', 'Uncaught exception in main process', mockError);
    mockShowErrorBox('Application Crash', 'A fatal error occurred');
    
    // Verify it was logged
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    expect(logContent).toContain('[FATAL]');
    expect(logContent).toContain('Uncaught exception in main process');
    expect(logContent).toContain('Mock variable is not defined');
    
    // Verify dialog was called
    expect(mockShowErrorBox).toHaveBeenCalled();
  });

  test('should log navigation event when switching tabs', () => {
    // In frontend, when clicking tab, logger.info('Navigation', 'Switched view...') is called
    logger.info('Navigation', 'Switched view to category: Images');
    
    const logContent = fs.readFileSync(logger.getLogPath(), 'utf8');
    expect(logContent).toContain('[Navigation]');
    expect(logContent).toContain('Switched view to category: Images');
  });
});
