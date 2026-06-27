const fs = require('fs');
const path = require('path');

const { OutputManager } = require('../src/main/services/output');

describe('OutputManager', () => {
  const testUserDataDir = path.join(process.cwd(), '.test-user-data-output');
  const defaultOutputDir = path.join(testUserDataDir, 'outputs');
  let mockConfig;
  let outputManager;

  beforeEach(() => {
    if (fs.existsSync(testUserDataDir)) {
      fs.rmSync(testUserDataDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testUserDataDir, { recursive: true });

    // Mock config manager
    let configStore = {
      outputDir: defaultOutputDir
    };
    mockConfig = {
      get: (key) => configStore[key],
      set: (key, val) => { configStore[key] = val; }
    };

    outputManager = new OutputManager(mockConfig);
  });

  afterAll(() => {
    if (fs.existsSync(testUserDataDir)) {
      fs.rmSync(testUserDataDir, { recursive: true, force: true });
    }
  });

  test('should return default output directory from config', () => {
    expect(outputManager.getOutputDir()).toBe(defaultOutputDir);
  });

  test('should validate absolute writeable directory and create it', () => {
    const customDir = path.join(testUserDataDir, 'custom-outputs');
    const validation = outputManager.validateDir(customDir);
    expect(validation.valid).toBe(true);
    expect(fs.existsSync(customDir)).toBe(true);
  });

  test('should reject relative output directory paths', () => {
    const invalidDir = './relative-outputs';
    const validation = outputManager.validateDir(invalidDir);
    expect(validation.valid).toBe(false);
    expect(validation.error).toContain('absolute path');
  });

  test('should update config when valid new output path is set', () => {
    const customDir = path.join(testUserDataDir, 'new-outputs');
    outputManager.setOutputDir(customDir);
    expect(outputManager.getOutputDir()).toBe(customDir);
    expect(fs.existsSync(customDir)).toBe(true);
  });

  test('should fail setting output directory if invalid', () => {
    expect(() => {
      outputManager.setOutputDir('invalid-rel');
    }).toThrow('absolute path');
  });

  test('should generate a safe non-conflicting path for duplicate filenames', () => {
    // Ensure dir exists
    const dir = outputManager.getOutputDir();
    outputManager.ensureDirExists(dir);

    const file1 = 'report.pdf';
    const path1 = outputManager.generateSafePath(file1);
    expect(path1).toBe(path.join(dir, 'report.pdf'));

    // Create file at path1
    fs.writeFileSync(path1, 'dummy data', 'utf8');

    // Generate safe path again - should increment to report_1.pdf
    const path2 = outputManager.generateSafePath(file1);
    expect(path2).toBe(path.join(dir, 'report_1.pdf'));
    fs.writeFileSync(path2, 'dummy data 2', 'utf8');

    // Generate safe path again - should increment to report_2.pdf
    const path3 = outputManager.generateSafePath(file1);
    expect(path3).toBe(path.join(dir, 'report_2.pdf'));
  });

  test('should prevent path traversal when generating safe paths', () => {
    const dir = outputManager.getOutputDir();
    outputManager.ensureDirExists(dir);

    const maliciousName = '../../etc/passwd';
    const safePath = outputManager.generateSafePath(maliciousName);
    
    // It should resolve as target directory + base name (passwd), not escaping the directory
    expect(safePath).toBe(path.join(dir, 'passwd'));
  });
});
