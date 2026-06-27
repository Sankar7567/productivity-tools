const BasePlugin = require('../../main/plugins/base-plugin');

class Sleep5SecondsPlugin extends BasePlugin {
  constructor() {
    super();
    this.id = 'sleep-5-seconds';
    this.name = 'Sleep 5 Seconds';
    this.description = 'A demonstration plugin that simulates a long-running, cancellable task.';
    this.category = 'Documents';
    this.icon = '😴';
    this.version = '1.0.0';
    this.author = 'Core Team';
    
    this.inputSchema = {
      seconds: { type: 'number', required: false }
    };
    
    this.outputSchema = {
      completed: { type: 'boolean', required: true }
    };
  }

  async execute(input, context) {
    const totalSeconds = input.seconds || 5;
    context.log(`Starting simulated sleep for ${totalSeconds} seconds...`);
    
    const sleepIntervalMs = 100; // Check cancellation every 100ms for high responsiveness
    
    for (let i = 1; i <= totalSeconds; i++) {
      context.progress(`Processing... Step ${i} of ${totalSeconds}`, Math.round(((i - 1) / totalSeconds) * 100));
      
      // Sleep for 1 second in 100ms increments
      for (let ms = 0; ms < 1000; ms += sleepIntervalMs) {
        if (context.isCancelled) {
          context.log('Cancellation signal received during sleep loop.');
          throw new Error('CancellationRequested');
        }
        await new Promise(resolve => setTimeout(resolve, sleepIntervalMs));
      }
      
      context.log(`Completed second ${i} of ${totalSeconds}`);
    }

    context.progress('Completed.', 100);
    return { completed: true };
  }

  examples() {
    return [
      { input: { seconds: 3 }, output: { completed: true } }
    ];
  }
}

module.exports = Sleep5SecondsPlugin;
