#pragma once

#include <nan.h>

#include <nan_object_wrap.h>

#include "uiohook.h"

// Forward declaration for weak callback data
struct WeakCallbackData;

class HookProcessWorker : public Nan::AsyncProgressWorkerBase<uiohook_event>
{
  public:
  
    typedef Nan::AsyncProgressWorkerBase<uiohook_event>::ExecutionProgress HookExecution;
  
    HookProcessWorker(Nan::Callback * callback);
    
    ~HookProcessWorker();
  
    void Execute(const ExecutionProgress& progress);
  
    void HandleProgressCallback(const uiohook_event *event, size_t size);
  
    void Stop();
  
    const HookExecution* fHookExecution;
    
    // Weak callback data for proper memory management
    WeakCallbackData* weakCallbackData;
};
