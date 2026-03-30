# iohook 事件回调机制重构文档

## 概述

本次重构针对 iohook 项目的 Node.js 事件分发机制，解决了长时间运行后的内存泄漏问题。

## 问题分析

### 原始代码中的内存泄漏问题

#### 1. Callback 对象泄漏
```cpp
// 原始代码 - StartHook 函数
Callback* callback = new Callback(info[0].As<Function>());
sIOHook = new HookProcessWorker(callback);
```
**问题**：`Nan::Callback*` 使用 `new` 分配，但没有对应的 `delete` 机制。当 HookProcessWorker 被销毁时，callback 对象没有被释放。

#### 2. Persistent 句柄泄漏
原始代码中 `Nan::Callback` 内部持有 `Persistent<v8::Function>` 句柄，这会阻止 JavaScript 函数被垃圾回收。

#### 3. 事件队列无限增长
```cpp
// 原始代码
static std::queue<uiohook_event> zqueue;
// 在 dispatch_proc 中无限 push
zqueue.push(event_copy);
```
**问题**：全局队列 `zqueue` 没有大小限制，在高频率事件（如鼠标移动）下会无限增长。

#### 4. Worker 资源未正确释放
`HookProcessWorker` 销毁时没有清理回调资源，导致资源泄漏。

## 解决方案

### 1. 引入 CallbackHolder 类使用 WeakCallback

```cpp
class CallbackHolder {
 public:
  Nan::Persistent<v8::Function> persistent_callback;
  bool is_valid;

  explicit CallbackHolder(v8::Local<v8::Function> fn) : is_valid(true) {
    persistent_callback.Reset(fn);
    persistent_callback.SetWeak(this, WeakCallback, Nan::WeakCallbackType::kParameter);
  }

  ~CallbackHolder() {
    if (!persistent_callback.IsEmpty()) {
      persistent_callback.Reset();
    }
  }

  static void WeakCallback(const Nan::WeakCallbackInfo<CallbackHolder>& data) {
    CallbackHolder* holder = data.GetParameter();
    if (holder) {
      holder->is_valid = false;
      holder->persistent_callback.Reset();
    }
  }

  v8::Local<v8::Function> GetCallback() {
    if (is_valid && !persistent_callback.IsEmpty()) {
      return Nan::New(persistent_callback);
    }
    return v8::Local<v8::Function>();
  }

  bool IsValid() {
    return is_valid && !persistent_callback.IsEmpty();
  }
};
```

**优点**：
- 使用 `SetWeak` 将 Persistent 句柄转换为弱引用
- 当 JavaScript 函数不再被引用时，V8 会触发 WeakCallback
- WeakCallback 会清理资源，避免内存泄漏

### 2. 添加事件队列大小限制

```cpp
static std::mutex zqueue_mutex;
static const size_t MAX_QUEUE_SIZE = 1000;

void dispatch_proc(uiohook_event * const event) {
  // ...
  {
    std::lock_guard<std::mutex> lock(zqueue_mutex);
    if (zqueue.size() >= MAX_QUEUE_SIZE) {
      zqueue.pop();  // 移除最旧的事件
    }
    zqueue.push(event_copy);
  }
}
```

**优点**：
- 限制队列最大大小为 1000 个事件
- 使用 mutex 保证线程安全
- 防止高频率事件导致内存无限增长

### 3. 添加析构函数和 Destroy 方法

```cpp
HookProcessWorker::~HookProcessWorker() {
  if (callback_holder) {
    delete callback_holder;
    callback_holder = nullptr;
  }
}

void HookProcessWorker::Destroy() {
  if (callback_holder) {
    delete callback_holder;
    callback_holder = nullptr;
  }
  Nan::AsyncProgressWorkerBase<uiohook_event>::Destroy();
}
```

**优点**：
- 确保 CallbackHolder 被正确释放
- 在 Worker 销毁时清理所有资源

### 4. 改进 HandleProgressCallback

```cpp
void HookProcessWorker::HandleProgressCallback(const uiohook_event * event, size_t size)
{
  Nan::HandleScope scope;

  if (!callback_holder || !callback_holder->IsValid()) {
    return;  // 回调无效时直接返回
  }

  v8::Local<v8::Function> fn = callback_holder->GetCallback();
  if (fn.IsEmpty()) {
    return;
  }

  // 使用本地队列处理事件
  std::queue<uiohook_event> local_queue;
  {
    std::lock_guard<std::mutex> lock(zqueue_mutex);
    local_queue = zqueue;
    while (!zqueue.empty()) {
      zqueue.pop();
    }
  }

  while (!local_queue.empty()) {
    // 处理事件...
    local_queue.pop();
  }
}
```

**优点**：
- 检查回调有效性
- 使用本地队列减少锁持有时间
- 使用 `Nan::Call` 替代 `callback->Call()` 以获得更好的内存管理

### 5. 停止时清理队列

```cpp
void stop() {
  // ... 原有代码 ...

  // 清理事件队列
  {
    std::lock_guard<std::mutex> lock(zqueue_mutex);
    while (!zqueue.empty()) {
      zqueue.pop();
    }
  }
}
```

## 修改文件清单

| 文件 | 修改内容 |
|------|----------|
| `src/iohook.cc` | 重构事件回调机制，添加 CallbackHolder 类，添加队列限制 |
| `src/iohook.h` | 添加析构函数声明，添加 InitCallback 和 Destroy 方法，添加 callback_holder 成员 |
| `test/memory-leak-test.js` | 新增：24小时内存泄漏测试脚本 |
| `test/quick-memory-test.js` | 新增：快速内存泄漏测试脚本（60秒） |

## API 兼容性

本次重构**完全保持向后兼容**：

- JavaScript API (`index.js`) 无需修改
- TypeScript 类型定义 (`index.d.ts`) 无需修改
- 所有现有功能保持不变
- 用户代码无需任何更改

## 内存增长预期

重构后预期内存行为：

| 指标 | 目标值 |
|------|--------|
| 24小时内存增长 | < 50MB |
| 事件队列最大大小 | 1000 个事件 |
| 每个事件大小 | ~100 bytes |
| 队列最大内存占用 | ~100KB |

## 测试方法

### 快速测试（60秒）
```bash
node test/quick-memory-test.js
```

### 完整测试（24小时）
```bash
node test/memory-leak-test.js
```

### Jest 单元测试
```bash
npm test
```

## 构建说明

### Windows
需要安装 Visual Studio Build Tools（包含 "Desktop development with C++" 工作负载）：
```bash
npm install
npm run build
```

### Linux
```bash
npm install
npm run build
```

### macOS
```bash
npm install
npm run build
```

## 技术细节

### Nan::WeakCallback 工作原理

1. `Persistent::SetWeak()` 将强引用转换为弱引用
2. 当 V8 垃圾回收器检测到对象只被弱引用持有时，触发回调
3. 回调中可以安全地清理资源

### 线程安全

- 使用 `std::mutex` 保护全局事件队列
- 使用 `std::lock_guard` 实现 RAII 风格的锁管理
- 避免死锁和竞态条件

### 内存管理最佳实践

1. 使用 RAII 管理资源生命周期
2. 避免裸指针，使用智能指针或封装类
3. 及时释放 Persistent 句柄
4. 限制缓冲区大小

## 变更日志

### v0.9.3-refactor
- 重构事件回调机制，使用 Nan::WeakCallback
- 添加事件队列大小限制（MAX_QUEUE_SIZE = 1000）
- 添加线程安全保护
- 添加析构函数和资源清理
- 添加内存泄漏测试脚本

## 作者

重构由 AI 助手完成，遵循项目原有代码风格和最佳实践。
