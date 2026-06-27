const BasePlugin = require('../../main/plugins/base-plugin');

class HelloWorldPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'hello-world';
    this.name = 'Hello World';
    this.description = 'A demonstration plugin that returns a friendly greeting.';
    this.category = 'Text & OCR';
    this.icon = '👋';
    this.version = '1.0.0';
    this.author = 'Core Team';
    
    this.inputSchema = {
      name: { type: 'string', required: false }
    };
    
    this.outputSchema = {
      message: { type: 'string', required: true }
    };
  }

  async execute(input, context) {
    context.progress('Loading...', 20);
    context.log('Analyzing input name...');
    
    const name = input.name || 'World';
    
    context.progress('Processing greeting...', 60);
    context.log(`Constructing greeting for: ${name}`);
    
    const message = `Hello, ${name}! Welcome to the OmniTool Platform.`;
    
    context.progress('Completed.', 100);
    return { message };
  }

  examples() {
    return [
      { input: { name: 'Alice' }, output: { message: 'Hello, Alice! Welcome to the OmniTool Platform.' } }
    ];
  }
}

module.exports = HelloWorldPlugin;
