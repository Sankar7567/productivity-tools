const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Mock electron to bypass electron AppData requirements in Node test environment
jest.mock('electron', () => ({
  app: {
    getPath: (name) => {
      const p = require('path');
      if (name === 'userData') return p.join(process.cwd(), '.test-user-data-pdf');
      if (name === 'documents') return p.join(process.cwd(), '.test-documents-pdf');
      return '/mock-path';
    }
  }
}), { virtual: true });

const PdfMergePlugin = require('../src/plugins/pdf-merge/index');
const { ExecutionEngine, CancellationToken } = require('../src/main/plugins/execution-engine');
const { PluginRegistry } = require('../src/main/plugins/plugin-registry');
const ToolResult = require('../src/main/plugins/tool-result');
const outputManager = require('../src/main/services/output');
const configManager = require('../src/main/services/config');

describe('PDF Merge Plugin', () => {
  const testDir = path.join(process.cwd(), '.test-pdf-sandbox');
  const assetsDir = path.join(testDir, 'assets');
  const outputsDir = path.join(testDir, 'outputs');
  
  // Test PDF file paths
  const pdf1 = path.join(assetsDir, 'pdf_1page.pdf');
  const pdf2 = path.join(assetsDir, 'pdf_2page.pdf');
  const pdf5 = path.join(assetsDir, 'pdf_5page.pdf');
  const pdfDuplicate = path.join(testDir, 'duplicate_folder', 'pdf_1page.pdf');
  const pdfEncrypted = path.join(assetsDir, 'encrypted.pdf');
  const pdfCorrupt = path.join(assetsDir, 'corrupt.pdf');
  const nonPdf = path.join(assetsDir, 'invalid.txt');
  const missingPdf = path.join(assetsDir, 'non_existent.pdf');

  beforeAll(() => {
    // 1. Clean up sandbox
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.mkdirSync(outputsDir, { recursive: true });
    fs.mkdirSync(path.dirname(pdfDuplicate), { recursive: true });

    // 2. Generate PDF assets using python pypdf script written to file
    const assetScriptPath = path.join(testDir, 'generate_assets.py');
    const assetScript = `
import os
from pypdf import PdfWriter

def create_pdf(path, pages, encrypt=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=100, height=100)
    if encrypt:
        writer.encrypt("password123")
    with open(path, "wb") as f:
        writer.write(f)

create_pdf(r"${pdf1.replace(/\\/g, '\\\\')}", 1)
create_pdf(r"${pdf2.replace(/\\/g, '\\\\')}", 2)
create_pdf(r"${pdf5.replace(/\\/g, '\\\\')}", 5)
create_pdf(r"${pdfDuplicate.replace(/\\/g, '\\\\')}", 1)
create_pdf(r"${pdfEncrypted.replace(/\\/g, '\\\\')}", 1, encrypt=True)
`;
    fs.writeFileSync(assetScriptPath, assetScript, 'utf8');
    try {
      execSync(`python "${assetScriptPath}"`);
    } catch (e) {
      console.error('Failed to create PDF assets via Python:', e.message);
    }

    // Write text file
    fs.writeFileSync(nonPdf, 'Hello world text file', 'utf8');
    // Write corrupt file
    fs.writeFileSync(pdfCorrupt, '%PDF-1.4\nthis is not a valid pdf cross reference table', 'utf8');

    // Initialize mock configs
    configManager.userDataPath = path.join(testDir, 'user-data');
    configManager.initialize(outputsDir);
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe('Registration & Metadata', () => {
    test('should automatically register in the PluginRegistry', () => {
      const registry = new PluginRegistry();
      registry.initialize();
      
      const pdfMerge = registry.getPlugin('pdf-merge');
      expect(pdfMerge).toBeDefined();
      expect(pdfMerge.id).toBe('pdf-merge');
      expect(pdfMerge.category).toBe('Documents');
      expect(pdfMerge.icon).toBe('📄');
    });
  });

  describe('Validation Rules', () => {
    let plugin;

    beforeEach(() => {
      plugin = new PdfMergePlugin();
    });

    test('should reject list with less than two PDFs', () => {
      const res = plugin.validate({ files: [pdf1], outputFilename: 'merged.pdf' });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('At least two PDF files');
    });

    test('should reject non-existent input files', () => {
      const res = plugin.validate({ files: [pdf1, missingPdf], outputFilename: 'merged.pdf' });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('does not exist');
    });

    test('should reject files with invalid extensions', () => {
      const res = plugin.validate({ files: [pdf1, nonPdf], outputFilename: 'merged.pdf' });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('not a PDF');
    });

    test('should reject output filenames that do not end in .pdf', () => {
      const res = plugin.validate({ files: [pdf1, pdf2], outputFilename: 'merged.txt' });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('must end with the ".pdf"');
    });

    test('should prevent self-overwrite of input files', () => {
      const res = plugin.validate({ 
        files: [pdf1, pdf2], 
        outputFilename: 'pdf_1page.pdf', // same name
        outputDir: assetsDir // same folder
      });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('prohibited');
    });

    test('should enforce overwrite protection if output already exists', () => {
      // Create file in outputs dir to force conflict
      const conflictFile = path.join(outputsDir, 'conflict.pdf');
      fs.writeFileSync(conflictFile, 'dummy', 'utf8');

      const res = plugin.validate({ 
        files: [pdf1, pdf2], 
        outputFilename: 'conflict.pdf',
        outputDir: outputsDir
      });
      expect(res.valid).toBe(false);
      expect(res.error).toContain('already exists');
    });
  });

  describe('Execution pipeline', () => {
    let plugin;

    beforeEach(() => {
      plugin = new PdfMergePlugin();
    });

    test('should merge two PDFs successfully and verify page sums', async () => {
      const input = {
        files: [pdf1, pdf2],
        outputFilename: 'merged_2files.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const progressCb = jest.fn();
      const result = await ExecutionEngine.run(plugin, input, progressCb);

      expect(result.success).toBe(true);
      expect(result.generatedFiles.length).toBe(1);
      expect(fs.existsSync(result.generatedFiles[0])).toBe(true);

      // Verify page count sum is 3 (1 page + 2 pages)
      const outputPageCount = parseInt(
        execSync(`python -c "from pypdf import PdfReader; print(len(PdfReader(r'${result.generatedFiles[0]}').pages))"`).toString().trim()
      );
      expect(outputPageCount).toBe(3);
    });

    test('should merge five PDFs successfully', async () => {
      const input = {
        // [pdf1, pdf2, pdf5, pdf1, pdf2] -> Total 1 + 2 + 5 + 1 + 2 = 11 pages
        files: [pdf1, pdf2, pdf5, pdf1, pdf2],
        outputFilename: 'merged_5files.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const result = await ExecutionEngine.run(plugin, input, () => {});
      expect(result.success).toBe(true);

      const outputPageCount = parseInt(
        execSync(`python -c "from pypdf import PdfReader; print(len(PdfReader(r'${result.generatedFiles[0]}').pages))"`).toString().trim()
      );
      expect(outputPageCount).toBe(11);
    });

    test('should merge duplicate filenames in different directories', async () => {
      const input = {
        files: [pdf1, pdfDuplicate], // both named pdf_1page.pdf but in different paths
        outputFilename: 'merged_duplicates.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const result = await ExecutionEngine.run(plugin, input, () => {});
      expect(result.success).toBe(true);

      const outputPageCount = parseInt(
        execSync(`python -c "from pypdf import PdfReader; print(len(PdfReader(r'${result.generatedFiles[0]}').pages))"`).toString().trim()
      );
      expect(outputPageCount).toBe(2);
    });

    test('should fail execution and log error if input PDF is encrypted', async () => {
      const input = {
        files: [pdf1, pdfEncrypted],
        outputFilename: 'merged_encrypted.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const result = await ExecutionEngine.run(plugin, input, () => {});

      expect(result.success).toBe(false);
      expect(result.errors.some(e => e.includes('encrypted') || e.includes('password'))).toBe(true);
    });

    test('should fail execution and log error if input PDF is corrupted', async () => {
      const input = {
        files: [pdf1, pdfCorrupt],
        outputFilename: 'merged_corrupt.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const result = await ExecutionEngine.run(plugin, input, () => {});

      expect(result.success).toBe(false);
      expect(result.errors.some(e => e.includes('Corrupted') || e.includes('invalid'))).toBe(true);
    });

    test('should abort execution when cancellation is triggered', async () => {
      const input = {
        files: [pdf1, pdf2, pdf5],
        outputFilename: 'merged_cancelled.pdf',
        outputDir: outputsDir,
        openFolder: false
      };

      const token = new CancellationToken();
      const runPromise = ExecutionEngine.run(plugin, input, () => {}, token);
      
      // Cancel immediately
      token.cancel();

      const result = await runPromise;
      expect(result.success).toBe(false);
      expect(result.progressSummary).toBe('Cancelled.');
    });
  });
});
