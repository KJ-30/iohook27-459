#pragma once

#include <nan.h>

#include <nan_object_wrap.h>

#include "uiohook.h"

class CallbackHolder;

class HookProcessWorker : public Nan::AsyncProgressWorkerBase<uiohook_event>
{
  public:
  
    typedef Nan::AsyncProgressWorkerBase<uiohook_event>::ExecutionProgress HookExecution;
  
    HookProcessWorker(Nan::Callback * callback);
    
    virtual ~HookProcessWorker();
  
    void Execute(const ExecutionProgress& progress);
  
    void HandleProgressCallback(const uiohook_event *event, size_t size);
  
    void Stop();
    
    void Destroy();
    
    void InitCallback(v8::Local<v8::Function> fn);
  
    const HookExecution* fHookExecution;
    
  private:
    CallbackHolder* callback_holder;
};
