// Test harness only. Never ship. Imported on the render thread before the official worker.
// For this engine OpenGL3DriverBase::endScene calls GL.Flush exactly once, then swaps.
// Track submission timing, not monitor refresh or GPU-completed frames.
(() => {
  const onMain = typeof document !== 'undefined';
  for (const p of [globalThis.WebGL2RenderingContext?.prototype,globalThis.WebGLRenderingContext?.prototype]) {
    if (!p) continue;
    let draws=0, batch=[], lastPost=0;
    for (const n of ['drawElements','drawArrays','flush']) {
      const old=p[n];
      p[n]=function(...args) {
        const result=old.apply(this,args);
        if(n==='flush') {
          const now=performance.timeOrigin+performance.now();
          batch.push([now,draws,this.drawingBufferWidth,this.drawingBufferHeight]);
          draws=0;
          if(now-lastPost>350) {
            if(onMain) (globalThis.__worldPerfFrames??=[]).push(...batch);
            else postMessage({worldPerfFrames:batch});
            batch=[]; lastPost=now;
          }
        } else ++draws;
        return result;
      };
    }
  }
})();
