const BasePlugin = require('../../main/plugins/base-plugin');

class EchoTextPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'echo-text';
    this.name = 'Echo Text';
    this.description = 'A demonstration plugin that echoes back the provided text.';
    this.category = 'Text & OCR';
    this.icon = '📣';
    this.version = '1.0.0';
    this.author = 'Core Team';
    
    this.inputSchema = {
      text: { type: 'string', required: true }
    };
    
    this.outputSchema = {
      echoed: { type: 'string', required: true }
    };
  }

  async execute(input, context) {
    context.progress('Processing...', 50);
    context.log(`Echoing: "${input.text}"`);
    
    if (input.text.toLowerCase() === 'warning') {
      context.warn('The text contains the word "warning".');
    }
    
    context.progress('Completed.', 100);
    return { echoed: input.text };
  }

  examples() {
    return [
      { input: { text: 'Hello' }, output: { echoed: 'Hello' } }
    ];
  }
}

module.exports = EchoTextPlugin;
