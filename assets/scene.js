// BS VYNE — self-contained WebGL phoenix orbit, no third-party runtime.
(() => {
  const host=document.querySelector('.phoenix-stage');
  if(!host || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas=document.createElement('canvas');
  canvas.className='phoenix-webgl';
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'1',pointerEvents:'none'});
  host.prepend(canvas);
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl){canvas.remove();return;}
  const vs='attribute vec3 p; uniform mat4 m; void main(){gl_Position=m*vec4(p,1.0); gl_PointSize=2.0;}';
  const fs='precision mediump float; uniform vec4 c; void main(){gl_FragColor=c;}';
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s;};
  const program=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);
  gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const buffer=gl.createBuffer(),loc=gl.getAttribLocation(program,'p'),matLoc=gl.getUniformLocation(program,'m'),colorLoc=gl.getUniformLocation(program,'c');
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);
  const perspective=(fov,aspect,near,far)=>{const q=1/Math.tan(fov/2),nf=1/(near-far);return [q/aspect,0,0,0,0,q,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];};
  const multiply=(a,b)=>{const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;};
  const rotate=(x,y,z)=>{const cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);return [cy*cz,cy*sz,-sy,0,sx*sy*cz-cx*sz,sx*sy*sz+cx*cz,sx*cy,0,cx*sy*cz+sx*sz,cx*sy*sz-sx*cz,cx*cy,0,0,0,0,1];};
  const translate=(z)=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,z,1];
  const rings=[{r:2.05,tilt:[1.12,.15,-.25],color:[.86,.12,.2,.72]},{r:2.45,tilt:[.7,.95,.42],color:[.78,.83,.92,.48]},{r:1.72,tilt:[1.5,-.7,.9],color:[.95,.45,.48,.58]}];
  const ringData=rings.map(r=>{const a=[];for(let i=0;i<240;i++){const t=i/240*Math.PI*2;a.push(Math.cos(t)*r.r,Math.sin(t)*r.r*.48,Math.sin(t*2)*.06);}return new Float32Array(a);});
  const dots=new Float32Array(180*3);for(let i=0;i<180;i++){const a=Math.random()*Math.PI*2,r=2.0+Math.random()*1.25;dots[i*3]=Math.cos(a)*r;dots[i*3+1]=(Math.random()-.5)*3.6;dots[i*3+2]=Math.sin(a)*r*.45;}
  let width=1,height=1,raf=0,visible=true,t=0,mx=0,my=0;
  const resize=()=>{const d=Math.min(devicePixelRatio||1,1.5);width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight);canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);gl.viewport(0,0,canvas.width,canvas.height);};
  new ResizeObserver(resize).observe(host);resize();
  host.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect();mx=(e.clientX-r.left)/r.width-.5;my=(e.clientY-r.top)/r.height-.5;},{passive:true});
  const draw=(data,color,mode)=>{gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);gl.uniform4fv(colorLoc,color);gl.drawArrays(mode,0,data.length/3);};
  function frame(){if(!visible){raf=0;return;}raf=requestAnimationFrame(frame);t+=.006;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const proj=perspective(.68,width/height,.1,30),rot=rotate(.08+my*.12,t*.2+mx*.16,Math.sin(t*.3)*.08),view=translate(-7.8),m=multiply(proj,multiply(view,rot));gl.uniformMatrix4fv(matLoc,false,new Float32Array(m));rings.forEach((r,i)=>draw(ringData[i],r.color,gl.LINE_LOOP));draw(dots,[.9,.91,.98,.65],gl.POINTS);}
  const io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible&&!raf)frame();else if(!visible&&raf){cancelAnimationFrame(raf);raf=0;}},{threshold:.02});io.observe(host);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(visible&&!raf)frame();});
  frame();
})();
