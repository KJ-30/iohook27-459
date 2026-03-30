const ioHook = require('./index');

console.log('=== Quick Memory Leak Test ===\n');

let eventCount = 0;
const TEST_DURATION_MS = 60000;
const SAMPLE_INTERVAL_MS = 5000;

let memorySamples = [];

function formatBytes(bytes) {
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function takeSample() {
  const mem = process.memoryUsage();
  memorySamples.push({
    time: Date.now(),
    heapUsed: mem.heapUsed,
    heapTotal: mem.heapTotal,
    rss: mem.rss
  });
  console.log(`Sample ${memorySamples.length}: Heap=${formatBytes(mem.heapUsed)}, RSS=${formatBytes(mem.rss)}`);
}

function analyzeResults() {
  if (memorySamples.length < 2) {
    console.log('Not enough samples');
    return;
  }
  
  const first = memorySamples[0];
  const last = memorySamples[memorySamples.length - 1];
  const growth = last.heapUsed - first.heapUsed;
  const growthMB = growth / 1024 / 1024;
  
  console.log('\n=== Analysis ===');
  console.log(`Samples collected: ${memorySamples.length}`);
  console.log(`Initial heap: ${formatBytes(first.heapUsed)}`);
  console.log(`Final heap: ${formatBytes(last.heapUsed)}`);
  console.log(`Heap growth: ${formatBytes(growth)} (${growthMB.toFixed(2)} MB)`);
  
  const avgGrowthPerMin = growthMB * (60000 / TEST_DURATION_MS);
  console.log(`Average growth per minute: ${avgGrowthPerMin.toFixed(4)} MB`);
  
  const projected24HourGrowth = avgGrowthPerMin * 60 * 24;
  console.log(`Projected 24-hour growth: ${projected24HourGrowth.toFixed(2)} MB`);
  
  if (projected24HourGrowth <= 50) {
    console.log('\n✓ PASS: Projected memory growth is within 50MB limit');
    return true;
  } else {
    console.log('\n✗ FAIL: Projected memory growth exceeds 50MB limit');
    return false;
  }
}

ioHook.on('keydown', (event) => {
  eventCount++;
});

ioHook.on('keyup', (event) => {
  eventCount++;
});

ioHook.on('mousemove', (event) => {
  eventCount++;
});

console.log('Starting ioHook...');
ioHook.start(false);

setTimeout(() => {
  console.log('Taking initial sample...');
  takeSample();
  
  const sampleInterval = setInterval(() => {
    takeSample();
  }, SAMPLE_INTERVAL_MS);
  
  setTimeout(() => {
    clearInterval(sampleInterval);
    console.log(`\nTotal events processed: ${eventCount}`);
    const passed = analyzeResults();
    ioHook.stop();
    process.exit(passed ? 0 : 1);
  }, TEST_DURATION_MS);
}, 2000);
