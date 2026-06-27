const fs = require('fs');
const BasePlugin = require('../../main/plugins/base-plugin');
const outputManager = require('../../main/services/output');

class GenerateSampleFilePlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'generate-sample-file';
    this.name = 'Generate Sample File';
    this.description = 'Creates a sample file with custom text inside the configured output folder.';
    this.category = 'Files';
    this.icon = '📄';
    this.version = '1.0.0';
    this.author = 'Core Team';
    
    this.inputSchema = {
      filename: { type: 'string', required: true },
      content: { type: 'string', required: true }
    };
    
    this.outputSchema = {
      filePath: { type: 'string', required: true }
    };
  }

  async execute(input, context) {
    context.progress('Resolving safe path...', 20);
    const safePath = outputManager.generateSafePath(input.filename);
    context.log(`Target safe path resolved: ${safePath}`);

    // Simulate check cancellation
    if (context.isCancelled) {
      throw new Error('CancellationRequested');
    }

    context.progress('Writing file to disk...', 60);
    context.log('Writing content...');
    fs.writeFileSync(safePath, input.content, 'utf8');
    
    context.log(`Successfully generated file: ${safePath}`);
    context.progress('Completed.', 100);

    return { 
      filePath: safePath,
      generatedFiles: [safePath] // ExecutionEngine automatically extracts this field for ToolResult.generatedFiles
    };
  }

  examples() {
    return [
      { input: { filename: 'test.txt', content: 'Hello World' }, output: { filePath: 'C:\\...\\test.txt' } }
    ];
  }
}

module.exports = GenerateSampleFilePlugin;
