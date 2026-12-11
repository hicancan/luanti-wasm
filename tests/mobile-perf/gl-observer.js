// Test harness only. Never ship. Imported on the render thread before the official worker.
// For this engine OpenGL3DriverBase::endScene calls GL.Flush exactly once, then swaps.
// Track submission timing, not monitor refresh or GPU-completed frames.
(() => {
  const onMain = typeof document !== 'undefined';
  for (const p of [globalThis.WebGL2RenderingContext?.prototype,globalThis.WebGLRenderingContext?.prototype]) {
    if (!p) continue;
    let draws=0, vertices=0, daylight=null, batch=[], lastPost=0;
    const names=new WeakMap(), oldGet=p.getUniformLocation, old3=p.uniform3fv;
    p.getUniformLocation=function(program,name) {
      const loc=oldGet.call(this,program,name); if(loc)names.set(loc,name);return loc;
    };
    p.uniform3fv=function(loc,v,o=0,...rest) {
      if(names.get(loc)==='dayLight') daylight=[v[o],v[o+1],v[o+2]];
      return old3.apply(this,arguments);
    };
    for (const n of ['drawElements','drawArrays','flush']) {
      const old=p[n];
      p[n]=function(...args) {
        const result=old.apply(this,args);
        if(n==='flush') {
          const now=performance.timeOrigin+performance.now();
          batch.push([now,draws,this.drawingBufferWidth,this.drawingBufferHeight,vertices,daylight]);
          draws=0;vertices=0;
          if(now-lastPost>350) {
            if(onMain) (globalThis.__worldPerfFrames??=[]).push(...batch);
            else postMessage({worldPerfFrames:batch});
            batch=[]; lastPost=now;
          }
        } else {++draws;vertices+=n==='drawArrays'?args[2]:args[1];}
        return result;
      };
    }
  }
})();
