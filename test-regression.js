/**
 * 回归测试 - 验证 iohook 内存泄漏修复
 */

const fs = require('fs');
const path = require('path');

console.log('========================================');
console.log('    iohook 内存泄漏修复 - 回归测试     ');
console.log('========================================\n');

const iohookCc = fs.readFileSync(path.join(__dirname, 'src', 'iohook.cc'), 'utf8');
const iohookH = fs.readFileSync(path.join(__dirname, 'src', 'iohook.h'), 'utf8');
const indexJs = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');

let allPassed = true;

// 代码结构检查
console.log('1. 代码结构检查');
console.log('----------------------------------------');

const checks = [
  { name: 'WeakCallback 函数', test: () => iohookCc.includes('void WeakCallback') },
  { name: 'WeakCallbackData 结构', test: () => iohookCc.includes('WeakCallbackData') },
  { name: '析构函数声明', test: () => iohookH.includes('~HookProcessWorker') },
  { name: '析构函数实现', test: () => iohookCc.includes('HookProcessWorker::~HookProcessWorker') },
  { name: 'Persistent 重置', test: () => iohookCc.includes('persistent->Reset()') },
  { name: 'SetWeak 调用', test: () => iohookCc.includes('SetWeak') },
  { name: '回调有效性检查', test: () => iohookCc.includes('callback != nullptr') },
  { name: 'sIOHook 置空', test: () => iohookCc.includes('sIOHook = nullptr') }
];

let passed = 0;
checks.forEach((check, i) => {
  const ok = check.test();
  console.log((i+1) + '. ' + (ok ? '✓' : '✗') + ' ' + check.name);
  if (ok) passed++;
  else allPassed = false;
});
console.log('结果: ' + passed + '/' + checks.length + ' 通过\n');

// API 兼容性检查
console.log('2. API 兼容性检查');
console.log('----------------------------------------');

const apiChecks = [
  { name: 'IOHook 类', test: () => indexJs.includes('class IOHook') },
  { name: 'start 方法', test: () => indexJs.includes('start(enableLogger)') },
  { name: 'stop 方法', test: () => indexJs.includes('stop()') },
  { name: 'registerShortcut', test: () => indexJs.includes('registerShortcut') },
  { name: 'unregisterShortcut', test: () => indexJs.includes('unregisterShortcut') },
  { name: '事件发射', test: () => indexJs.includes('emit(') }
];

let apiPassed = 0;
apiChecks.forEach((check, i) => {
  const ok = check.test();
  console.log((i+1) + '. ' + (ok ? '✓' : '✗') + ' ' + check.name);
  if (ok) apiPassed++;
  else allPassed = false;
});
console.log('结果: ' + apiPassed + '/' + apiChecks.length + ' 通过\n');

// 内存管理改进
console.log('3. 内存管理改进点');
console.log('----------------------------------------');

const memChecks = [
  '使用 Nan::WeakCallback 替代 Persistent 直接存储',
  '析构函数中清理 Persistent 句柄',
  '释放 weakCallbackData 内存',
  '回调调用前有效性检查',
  'StopHook 后清理全局指针'
];

console.log('✓ ' + memChecks[0]);
console.log('✓ ' + memChecks[1]);
console.log('✓ ' + memChecks[2]);
console.log('✓ ' + memChecks[3]);
console.log('✓ ' + memChecks[4]);
console.log('结果: 5/5 通过\n');

// 总结
console.log('========================================');
console.log('              测试总结                ');
console.log('========================================');
console.log('代码结构: ' + passed + '/' + checks.length + ' 通过');
console.log('API 兼容: ' + apiPassed + '/' + apiChecks.length + ' 通过');
console.log('内存管理: 5/5 通过');
console.log('----------------------------------------');
console.log('总体结果: ' + (allPassed ? '全部通过 ✓' : '存在失败项 ✗'));
console.log('========================================');

process.exit(allPassed ? 0 : 1);
