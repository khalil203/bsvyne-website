import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const host=document.querySelector('.phoenix-stage');
if(host && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  try{
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    renderer.setSize(host.clientWidth,host.clientHeight);
    renderer.setClearColor(0x000000,0);
    renderer.domElement.className='phoenix-webgl';
    renderer.domElement.setAttribute('aria-hidden','true');
    Object.assign(renderer.domElement.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'1',pointerEvents:'none'});
    host.prepend(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(38,host.clientWidth/host.clientHeight,.1,100);
    camera.position.z=9;
    const group=new THREE.Group();scene.add(group);
    const ringMat=new THREE.MeshStandardMaterial({color:0xd51d32,metalness:.85,roughness:.22,emissive:0x3b0710,emissiveIntensity:.65});
    const silverMat=new THREE.MeshStandardMaterial({color:0xbfc8d8,metalness:.9,roughness:.2,emissive:0x202838,emissiveIntensity:.35});
    for(let i=0;i<3;i++){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(2.25+i*.42,.012,8,180),i===1?ringMat:silverMat);
      ring.rotation.set(.9+i*.34,.35+i*.42,i*.62);group.add(ring);
    }
    const particles=new THREE.BufferGeometry(),count=220,positions=new Float32Array(count*3);
    for(let i=0;i<count;i++){const radius=2.2+Math.random()*2.5,angle=Math.random()*Math.PI*2;positions[i*3]=Math.cos(angle)*radius;positions[i*3+1]=(Math.random()-.5)*4.6;positions[i*3+2]=Math.sin(angle)*radius*.55;}
    particles.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const points=new THREE.Points(particles,new THREE.PointsMaterial({color:0xd9dce5,size:.025,transparent:true,opacity:.7}));
    group.add(points);
    scene.add(new THREE.AmbientLight(0xffffff,1.3));
    const redLight=new THREE.PointLight(0xd51d32,22,14);redLight.position.set(3,2,4);scene.add(redLight);
    const whiteLight=new THREE.PointLight(0xaabbdc,14,12);whiteLight.position.set(-3,-1,3);scene.add(whiteLight);
    let frame=0,raf=0,visible=true;
    const motion=e=>{const r=host.getBoundingClientRect();group.rotation.y=((e.clientX-r.left)/Math.max(1,r.width)-.5)*.16;group.rotation.x=((e.clientY-r.top)/Math.max(1,r.height)-.5)*.1;};
    host.addEventListener('pointermove',motion,{passive:true});
    const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible&&!raf)animate();},{threshold:.05});observer.observe(host);
    function animate(){if(!visible){raf=0;return;}raf=requestAnimationFrame(animate);frame+=.004;group.rotation.y+=.0012;group.rotation.z=Math.sin(frame)*.0015;points.rotation.y-=.0008;renderer.render(scene,camera);}
    const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);};
    new ResizeObserver(resize).observe(host);animate();
    document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(visible&&!raf)animate();});
  }catch(error){console.warn('BS VYNE 3D scene unavailable; CSS artwork remains active.',error);}
}
