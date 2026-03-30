const ioHook = require('./index');

let eventCount = 0;
let startTime = Date.now();
let lastMemoryCheck = Date.now();
const MEMORY_CHECK_INTERVAL = 60000;
const MAX_MEMORY_GROWTH_MB = 50;
const TEST_DURATION_HOURS = 24;

function formatBytes(bytes) {
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function getMemoryUsage() {
  const usage = process.memoryUsage();
  return {
    rss: formatBytes(usage.rss),
    heapTotal: formatBytes(usage.heapTotal),
    heapUsed: formatBytes(usage.heapUsed),
    external: formatBytes(usage.external),
    arrayBuffers: formatBytes(usage.arrayBuffers)
  };
}

let initialMemory = null;
let maxMemoryGrowth = 0;

function checkMemory() {
  const currentMemory = process.memoryUsage();
  
  if (!initialMemory) {
    initialMemory = currentMemory.heapUsed;
    console.log('Initial heap usage:', formatBytes(initialMemory));
    return;
  }
  
  const growth = currentMemory.heapUsed - initialMemory;
  const growthMB = growth / 1024 / 1024;
  
  if (growthMB > maxMemoryGrowth) {
    maxMemoryGrowth = growthMB;
  }
  
  console.log('\n=== Memory Check ===');
  console.log('Time elapsed:', ((Date.now() - startTime) / 1000 / 60).toFixed(2), 'minutes');
  console.log('Events processed:', eventCount);
  console.log('Current memory:', getMemoryUsage());
  console.log('Memory growth:', formatBytes(growth));
  console.log('Max memory growth:', maxMemoryGrowth.toFixed(2), 'MB');
  
  if (growthMB > MAX_MEMORY_GROWTH_MB) {
    console.error('\n!!! MEMORY LEAK DETECTED !!!');
    console.error('Memory growth exceeded threshold of', MAX_MEMORY_GROWTH_MB, 'MB');
    console.error('Current growth:', growthMB.toFixed(2), 'MB');
  }
}

function runMemoryTest() {
  console.log('Starting memory leak test...');
  console.log('Test duration:', TEST_DURATION_HOURS, 'hours');
  console.log('Max allowed memory growth:', MAX_MEMORY_GROWTH_MB, 'MB');
  console.log('Memory check interval:', MEMORY_CHECK_INTERVAL / 1000, 'seconds');
  console.log('');
  
  ioHook.on('keydown', (event) => {
    eventCount++;
    if (eventCount % 1000 === 0) {
      console.log('Processed', eventCount, 'events');
    }
  });
  
  ioHook.on('keyup', (event) => {
    eventCount++;
  });
  
  ioHook.on('mousemove', (event) => {
    eventCount++;
  });
  
  ioHook.on('mouseclick', (event) => {
    eventCount++;
  });
  
  ioHook.start(false);
  
  setTimeout(() => {
    initialMemory = process.memoryUsage().heapUsed;
    console.log('Initial memory baseline set:', formatBytes(initialMemory));
  }, 5000);
  
  setInterval(checkMemory, MEMORY_CHECK_INTERVAL);
  
  const testDurationMs = TEST_DURATION_HOURS * 60 * 60 * 1000;
  setTimeout(() => {
    console.log('\n=== TEST COMPLETE ===');
    console.log('Total events processed:', eventCount);
    console.log('Final memory:', getMemoryUsage());
    console.log('Max memory growth:', maxMemoryGrowth.toFixed(2), 'MB');
    
    if (maxMemoryGrowth <= MAX_MEMORY_GROWTH_MB) {
      console.log('\n✓ TEST PASSED: Memory growth within acceptable limits');
    } else {
      console.log('\n✗ TEST FAILED: Memory growth exceeded threshold');
    }
    
    ioHook.stop();
    process.exit(maxMemoryGrowth <= MAX_MEMORY_GROWTH_MB ? 0 : 1);
  }, testDurationMs);
}

process.on('SIGINT', () => {
  console.log('\n=== Test Interrupted ===');
  console.log('Total events processed:', eventCount);
  console.log('Final memory:', getMemoryUsage());
  console.log('Max memory growth:', maxMemoryGrowth.toFixed(2), 'MB');
  ioHook.stop();
  process.exit(0);
});

runMemoryTest();
