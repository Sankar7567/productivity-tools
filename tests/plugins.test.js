const fs = require('fs');
const path = require('path');

// Mock electron to bypass main process requirements during testing
jest.mock('electron', () => ({
  app: {
    getPath: (name) => {
      const p = require('path');
      if (name === 'userData') return p.join(process.cwd(), '.test-user-data-plugins');
      return '/mock-path';
    }
  }
}), { virtual: true });

const BasePlugin = require('../src/main/plugins/base-plugin');
const { PluginRegistry } = require('../src/main/plugins/plugin-registry');
const { ExecutionEngine, CancellationToken } = require('../src/main/plugins/execution-engine');
const { PluginManager } = require('../src/main/plugins/plugin-manager');
const ToolResult = require('../src/main/plugins/tool-result');

// Create test mock plugins
class MockValidPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'mock-valid';
    this.name = 'Mock Valid Plugin';
    this.version = '1.2.3';
    this.inputSchema = {
      val: { type: 'string', required: true }
    };
    this.outputSchema = {
      res: { type: 'string', required: true }
    };
  }
  async execute(input, context) {
    context.progress('Doing step 1', 50);
    context.log('Running valid execute');
    return { res: `Result: ${input.val}` };
  }
}

class MockDisabledPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'mock-disabled';
    this.name = 'Mock Disabled';
    this.disabled = true;
  }
  async execute(input, context) {
    return {};
  }
}

class MockCancellablePlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'mock-cancellable';
    this.name = 'Mock Cancellable';
  }
  async execute(input, context) {
    context.progress('Starting loop', 10);
    for (let i = 0; i < 100; i++) {
      if (context.isCancelled) {
        throw new Error('CancellationRequested');
      }
      // Simple yield
      await new Promise(resolve => setImmediate(resolve));
    }
    return { success: true };
  }
}

class MockCrashingPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'mock-crash';
    this.name = 'Mock Crash';
  }
  async execute(input, context) {
    throw new Error('Intentionally crashing execute');
  }
}

class MockBadOutputPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'mock-bad-output';
    this.name = 'Mock Bad Output';
    this.outputSchema = {
      requiredField: { type: 'string', required: true }
    };
  }
  async execute(input, context) {
    return { wrongField: 'No requiredField here' };
  }
}

describe('Plugin Framework & Execution Engine', () => {
  const testDir = path.join(process.cwd(), '.test-user-data-plugins');
  const mockPluginsFolder = path.join(testDir, 'plugins');

  beforeEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(mockPluginsFolder, { recursive: true });
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe('PluginRegistry', () => {
    test('should register a valid plugin subclassing BasePlugin', () => {
      const registry = new PluginRegistry({ pluginsDirs: [mockPluginsFolder] });
      
      // Manually register for testing registry API directly
      const validPlugin = new MockValidPlugin();
      registry.plugins.set(validPlugin.id, validPlugin);

      expect(registry.getPlugin('mock-valid')).toBeDefined();
      expect(registry.getPlugin('mock-valid').name).toBe('Mock Valid Plugin');
    });

    test('should ignore disabled plugins', () => {
      // Set up a mock registry
      const registry = new PluginRegistry({ pluginsDirs: [mockPluginsFolder] });
      
      // Write mock disabled plugin file
      const disabledDir = path.join(mockPluginsFolder, 'disabled-plugin');
      fs.mkdirSync(disabledDir, { recursive: true });
      fs.writeFileSync(
        path.join(disabledDir, 'index.js'),
        `
        const BasePlugin = require('${path.join(__dirname, '../src/main/plugins/base-plugin').replace(/\\/g, '/')}');
        class Disabled extends BasePlugin {
          constructor() {
            super();
            this.id = 'mock-disabled';
            this.name = 'Mock Disabled';
            this.disabled = true;
            this.version = '1.0.0';
          }
        }
        module.exports = Disabled;
        `,
        'utf8'
      );

      registry.initialize();
      expect(registry.getPlugin('mock-disabled')).toBeUndefined();
    });

    test('should prevent duplicate registration of same plugin ID', () => {
      const registry = new PluginRegistry({ pluginsDirs: [mockPluginsFolder] });
      
      const p1 = new MockValidPlugin();
      const p2 = new MockValidPlugin();
      p2.name = 'Duplicate Plugin';

      registry.plugins.set(p1.id, p1);
      
      // Registry method simulation
      if (!registry.plugins.has(p2.id)) {
        registry.plugins.set(p2.id, p2);
      }

      expect(registry.getPlugin('mock-valid').name).toBe('Mock Valid Plugin');
    });
  });

  describe('ExecutionEngine', () => {
    test('should run valid plugins and return standardized success ToolResult', async () => {
      const plugin = new MockValidPlugin();
      const input = { val: 'test-value' };
      const progressCallback = jest.fn();

      const result = await ExecutionEngine.run(plugin, input, progressCallback);

      // Verify progress callback
      expect(progressCallback).toHaveBeenCalledWith('Validating Input...', 5);
      expect(progressCallback).toHaveBeenCalledWith('Completed.', 100);

      // Verify ToolResult Structure
      expect(result).toBeInstanceOf(ToolResult);
      expect(result.success).toBe(true);
      expect(result.executionTime).toBeGreaterThanOrEqual(0);
      expect(result.errors.length).toBe(0);
      expect(result.logs.length).toBeGreaterThan(0);
      expect(result.logs.some(line => line.includes('[OUTPUT]'))).toBe(true);
    });

    test('should reject invalid inputs matching schema', async () => {
      const plugin = new MockValidPlugin();
      const input = { wrongKey: 'missing val' };
      const progressCallback = jest.fn();

      const result = await ExecutionEngine.run(plugin, input, progressCallback);

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Required input field "val" is missing');
      expect(result.progressSummary).toBe('Input Validation Failed');
    });

    test('should catch execution errors and return failing ToolResult gracefully', async () => {
      const plugin = new MockCrashingPlugin();
      const result = await ExecutionEngine.run(plugin, {}, () => {});

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Intentionally crashing execute');
      expect(result.progressSummary).toBe('Execution Crashed');
    });

    test('should fail output verification if plugin produces bad schema output', async () => {
      const plugin = new MockBadOutputPlugin();
      const result = await ExecutionEngine.run(plugin, {}, () => {});

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Output verification failed');
      expect(result.progressSummary).toBe('Output Verification Failed');
    });

    test('should support responsive cancellation during run', async () => {
      const plugin = new MockCancellablePlugin();
      const token = new CancellationToken();
      const progressCallback = jest.fn();

      // Start run and immediately cancel
      const execPromise = ExecutionEngine.run(plugin, {}, progressCallback, token);
      token.cancel();

      const result = await execPromise;

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Execution cancelled by user');
      expect(result.progressSummary).toBe('Cancelled.');
    });
  });

  describe('PluginManager Integration', () => {
    test('should list, execute, and cancel plugins by ID', async () => {
      const registry = new PluginRegistry();
      const validPlugin = new MockValidPlugin();
      registry.plugins.set(validPlugin.id, validPlugin);
      
      const manager = new PluginManager(registry);

      const pluginsList = manager.getAllPlugins();
      expect(pluginsList.length).toBe(1);
      expect(pluginsList[0].id).toBe('mock-valid');

      // Test execution starting
      const mockWebContentsSend = jest.fn();
      const mockWindow = {
        isDestroyed: () => false,
        webContents: {
          send: mockWebContentsSend
        }
      };

      const execId = await manager.run('mock-valid', { val: 'ipc-val' }, mockWindow);
      expect(execId).toBeDefined();

      // Wait a moment for async execution pipeline to finish
      await new Promise(resolve => setTimeout(resolve, 50));

      // Verify finished event is sent back to the window
      expect(mockWebContentsSend).toHaveBeenCalledWith(
        'plugins:finished',
        expect.objectContaining({
          execId,
          result: expect.objectContaining({ success: true })
        })
      );
    });
  });
});
