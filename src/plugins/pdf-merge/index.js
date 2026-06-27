const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const BasePlugin = require('../../main/plugins/base-plugin');
const outputManager = require('../../main/services/output');

class PdfMergePlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'pdf-merge';
    this.name = 'PDF Merge';
    this.description = 'Merge multiple PDF documents together into a single file while preserving page order and metadata.';
    this.category = 'Documents';
    this.icon = '📄';
    this.version = '1.0.0';
    this.author = 'Core Team';
    this.supportedOS = ['all'];

    this.inputSchema = {
      files: { type: 'array', required: true, control: 'file-list' },
      outputFilename: { type: 'string', required: true, default: 'merged.pdf' },
      outputDir: { type: 'string', required: false },
      openFolder: { type: 'boolean', required: false, default: true }
    };

    this.outputSchema = {
      filePath: { type: 'string', required: true }
    };
  }

  validate(input) {
    // 1. Check array length
    if (!input.files || !Array.isArray(input.files) || input.files.length < 2) {
      return { valid: false, error: 'At least two PDF files must be selected.' };
    }

    // 2. Check each file exists and is a PDF
    for (const file of input.files) {
      if (!fs.existsSync(file)) {
        return { valid: false, error: `Input file does not exist: "${path.basename(file)}"` };
      }
      if (path.extname(file).toLowerCase() !== '.pdf') {
        return { valid: false, error: `Invalid file format: "${path.basename(file)}" is not a PDF.` };
      }
    }

    // 3. Check output filename has .pdf extension
    if (!input.outputFilename || typeof input.outputFilename !== 'string') {
      return { valid: false, error: 'Output filename must be a non-empty string.' };
    }

    const cleanFilename = path.basename(input.outputFilename);
    if (path.extname(cleanFilename).toLowerCase() !== '.pdf') {
      return { valid: false, error: 'Output filename must end with the ".pdf" extension.' };
    }

    // 4. Validate output folder
    const targetDir = input.outputDir || outputManager.getOutputDir();
    const dirValidation = outputManager.validateDir(targetDir);
    if (!dirValidation.valid) {
      return { valid: false, error: `Invalid output folder: ${dirValidation.error}` };
    }

    const targetPath = path.join(targetDir, cleanFilename);

    // 5. Prevent self-overwrite of input files
    if (input.files.some(f => path.resolve(f) === path.resolve(targetPath))) {
      return { valid: false, error: 'Output file path matches one of the input files. Overwriting source files is prohibited.' };
    }

    // 6. Check if output already exists (overwrite protection)
    if (fs.existsSync(targetPath)) {
      return { valid: false, error: `Output file already exists: "${cleanFilename}". Choose a different filename or move/delete the existing file.` };
    }

    return { valid: true };
  }

  async execute(input, context) {
    const cleanFilename = path.basename(input.outputFilename);
    const targetDir = input.outputDir || outputManager.getOutputDir();
    const targetPath = path.join(targetDir, cleanFilename);

    context.log(`Beginning merge execution...`);
    context.log(`Output target path resolved to: ${targetPath}`);

    const mergeScriptPath = path.join(__dirname, 'merge.py');
    
    return new Promise((resolve, reject) => {
      // Spawn Python process
      const pyProcess = spawn('python', [mergeScriptPath]);
      let outputData = null;
      let lastErrorMessage = 'Execution failed.';

      // Handle cancellation
      const cancelSubscription = () => {
        context.log('Cancellation triggered. Terminating Python merge process...');
        pyProcess.kill();
      };
      
      context.cancellationToken.onCancel(cancelSubscription);

      // Write parameters JSON to python stdin
      pyProcess.stdin.write(JSON.stringify({
        files: input.files,
        outputFile: targetPath
      }));
      pyProcess.stdin.end();

      // Read output stream
      let stdoutBuffer = '';
      pyProcess.stdout.on('data', (data) => {
        stdoutBuffer += data.toString();
        const lines = stdoutBuffer.split('\n');
        // Keep the last incomplete line in buffer
        stdoutBuffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed.startsWith('PROGRESS:')) {
            const parts = trimmed.substring(9).split(':');
            const status = parts[0];
            const percent = parseInt(parts[1] || '0', 10);
            context.progress(status, percent);
          } else if (trimmed.startsWith('LOG:')) {
            context.log(trimmed.substring(4));
          } else if (trimmed.startsWith('WARNING:')) {
            context.warn(trimmed.substring(8));
          } else if (trimmed.startsWith('ERROR:')) {
            const err = trimmed.substring(6);
            lastErrorMessage = err;
            context.error(err);
          } else if (trimmed.startsWith('[OUTPUT_DATA]')) {
            try {
              outputData = JSON.parse(trimmed.substring(13));
            } catch (e) {
              context.error(`Failed to parse output JSON data: ${e.message}`);
            }
          }
        }
      });

      // Read error stream
      pyProcess.stderr.on('data', (data) => {
        const errStr = data.toString().trim();
        context.log(`[Python stderr] ${errStr}`);
      });

      // Handle process exit
      pyProcess.on('close', (code) => {
        // Cleanup cancel listener
        // (Since context is passed, we don't have to remove it manually unless we want to avoid leaks, 
        // but since execution completes, the context is garbage collected)

        if (code === 0 && outputData) {
          context.log('Merge process finished successfully.');
          
          // Open output folder if selected
          if (input.openFolder) {
            try {
              const { shell } = require('electron');
              shell.showItemInFolder(targetPath);
              context.log('Opened target folder to highlight file.');
            } catch (e) {
              context.warn(`Unable to open output folder: ${e.message}`);
            }
          }

          resolve({
            filePath: targetPath,
            generatedFiles: [targetPath],
            ...outputData
          });
        } else {
          if (context.isCancelled) {
            reject(new Error('CancellationRequested'));
          } else {
            reject(new Error(lastErrorMessage));
          }
        }
      });
    });
  }

  verifyOutput(output) {
    if (!output || !output.filePath) {
      return { valid: false, error: 'Output parameters are missing filePath.' };
    }

    if (!fs.existsSync(output.filePath)) {
      return { valid: false, error: `Verification failed: Merged file was not created: ${output.filePath}` };
    }

    const stat = fs.statSync(output.filePath);
    if (stat.size === 0) {
      return { valid: false, error: 'Verification failed: Merged file size is 0 bytes.' };
    }

    return { valid: true };
  }

  help() {
    return `
      <h3>📄 PDF Merge Plugin Guide</h3>
      <p>This utility enables you to combine multiple PDF documents together sequentially into a single consolidated file.</p>
      
      <h4>🎯 Purpose</h4>
      <p>Merge chapters, reports, bank statements, or scanned pages in precise order without altering the original source files.</p>
      
      <h4>📋 Required Inputs</h4>
      <ul>
        <li><strong>Files:</strong> Select two or more PDF files. You can reorder files dynamically using the Up/Down buttons before running.</li>
        <li><strong>Output Filename:</strong> The custom name of the generated file (must end with .pdf).</li>
        <li><strong>Output Directory:</strong> Folder where the file will be saved (defaults to your global settings folder).</li>
      </ul>
      
      <h4>✅ Validations Checked</h4>
      <ul>
        <li>Must select at least two source files.</li>
        <li>Every input file must have a .pdf extension and exist.</li>
        <li>No self-overwrites are allowed (cannot write output path to same filename as one of the inputs).</li>
        <li>Overwrite protection (fails if output filename already exists in folder).</li>
      </ul>
    `;
  }

  examples() {
    return [
      {
        input: {
          files: ['chapter1.pdf', 'chapter2.pdf', 'chapter3.pdf'],
          outputFilename: 'combined_book.pdf',
          openFolder: true
        },
        output: {
          filePath: 'C:\\Users\\...\\combined_book.pdf'
        }
      }
    ];
  }
}

module.exports = PdfMergePlugin;
