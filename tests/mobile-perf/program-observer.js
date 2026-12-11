// Supplemental workload diagnosis only, not part of the native timing gate.
// Identify the shader pair, not a process-specific WebGLProgram pointer.
(()=>{
  function digest(s) {let a=2166136261>>>0,b=5381;for(let i=0;i<s.length;++i){
    a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=(Math.imul(b,33)^s.charCodeAt(i))>>>0;
  }return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0')+'-'+s.length;}
  for(const p of [globalThis.WebGL2RenderingContext?.prototype,globalThis.WebGLRenderingContext?.prototype]) {
    if(!p)continue;
    const shaders=new WeakMap(), attached=new WeakMap(), ids=new WeakMap(), state=new WeakMap();
    const wrap=(k,f)=>{const original=p[k];p[k]=function(...a){const r=original.apply(this,a);f.call(this,...a);return r;};};
    wrap('shaderSource',function(s,source){
      // Both signatures refer to the official cloud shader bodies, not a string in its generic header.
      const body=source.split(/#line\s+0[^\n]*\n/).at(-1).replace(/\s+/g,'');
      const cloudV=body.includes('color*=materialColor;varColor=color;eyeVec=-(mWorldView*inVertexPosition).xyz;');
      const cloudF=body.includes('vec4col=varColor;floatclarity=clamp(fogShadingParameter-fogShadingParameter*length(eyeVec)/fogDistance,0.0,1.0);');
      shaders.set(s,{id:digest(source),cloudV,cloudF});
    });
    wrap('attachShader',function(prog,s){
      if(!attached.has(prog))attached.set(prog,[]);attached.get(prog).push(s);
    });
    wrap('linkProgram',function(prog){
      const all=(attached.get(prog)??[]).map(s=>shaders.get(s)).filter(Boolean);
      ids.set(prog,(all.some(s=>s.cloudV)&&all.some(s=>s.cloudF)?'cloud:':'program:')+all.map(s=>s.id).sort().join('+'));
    });
    function bucket(ctx){if(!state.has(ctx))state.set(ctx,{id:'unbound',rows:{}});return state.get(ctx);}
    wrap('useProgram',function(prog){bucket(this).id=prog?(ids.get(prog)??'unidentified'):'unbound';});
    for(const name of ['drawElements','drawArrays']){
      wrap(name,function(...args){const b=bucket(this),row=b.rows[b.id]??=[0,0];
        ++row[0];row[1]+=name==='drawArrays'?args[2]:args[1];});
    }
    wrap('flush',function(){const b=bucket(this);globalThis.__worldPerfProgramRows=b.rows;b.rows={};});
  }
})();
