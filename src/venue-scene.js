import * as THREE from 'three';

// All dimensions are metres. The published 230 × 170 × 68 m interior is the
// outer envelope; individual tier profiles remain estimates.
export function createVenue(canvas, tiers, sections) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.65;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111b24);
  scene.fog = new THREE.FogExp2(0x111b24, .0033);
  const camera = new THREE.PerspectiveCamera(70, 1, .08, 500);
  scene.add(new THREE.HemisphereLight(0xd9ecf5, 0x25352e, 2.7));
  const light = new THREE.DirectionalLight(0xfff5d8, 2.5);
  light.position.set(-45, 62, 30); scene.add(light);
  const farLight = new THREE.DirectionalLight(0xa3c9e8, 1.6);
  farLight.position.set(35, 55, -65); scene.add(farLight);
  const mat = (color, roughness=1, side=THREE.FrontSide) => new THREE.MeshStandardMaterial({color, roughness, side});
  const dark = mat(0x263039), concrete = mat(0x46515a), grass=mat(0x316744), dirt=mat(0x8f684a), white=mat(0xe8e9df), metal=mat(0x84939b,.65);
  function mesh(geometry, material, x=0,y=0,z=0){const object=new THREE.Mesh(geometry,material);object.position.set(x,y,z);scene.add(object);return object;}
  function box(w,h,d,material,x,y,z){return mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z);}
  function line(points, material, radius=.07){const result=[];for(let i=1;i<points.length;i++){const a=new THREE.Vector3(...points[i-1]),b=new THREE.Vector3(...points[i]),d=b.clone().sub(a);const m=mesh(new THREE.CylinderGeometry(radius,radius,d.length(),5),material,...a.clone().add(b).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());result.push(m);}return result;}
  const ringPoint=(angle,rx,rz,y)=>new THREE.Vector3(Math.sin(angle)*rx,y,Math.cos(angle)*rz-7);
  function ribbon(innerX,innerZ,outerX,outerZ,y0,y1,material,from=0,to=Math.PI*2,segments=128){
    const verts=[],indices=[];
    for(let i=0;i<=segments;i++){const a=from+(to-from)*i/segments;const p=ringPoint(a,innerX,innerZ,y0),q=ringPoint(a,outerX,outerZ,y1);verts.push(...p.toArray(),...q.toArray());if(i<segments){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();return mesh(g,material);
  }
  // A reusable, low-poly version of the alternating ivory/charcoal shell seats
  // in the supplied venue photo. A blank plaque evokes the seat tag without
  // presenting an invented ticket number.
  const chairMaterials=[mat(0xd6d8d3,.84),mat(0x41464a,.85)];
  const plaqueMaterial=mat(0xe8e6da,.9);
  function combine(geometries){
    const positions=[],normals=[],indices=[];let offset=0;
    for(const geometry of geometries){
      const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),index=geometry.getIndex();
      for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));}
      for(let i=0;i<index.count;i++)indices.push(index.getX(i)+offset);
      offset+=p.count;geometry.dispose();
    }
    const result=new THREE.BufferGeometry();
    result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    result.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    result.setIndex(indices);return result;
  }
  const backShape=new THREE.Shape();
  backShape.moveTo(-.25,0);backShape.lineTo(.25,0);backShape.quadraticCurveTo(.31,0,.31,.08);
  backShape.lineTo(.31,.69);backShape.quadraticCurveTo(.31,.79,.2,.79);
  backShape.lineTo(-.2,.79);backShape.quadraticCurveTo(-.31,.79,-.31,.69);
  backShape.lineTo(-.31,.08);backShape.quadraticCurveTo(-.31,0,-.25,0);
  const chairBack=new THREE.ExtrudeGeometry(backShape,{depth:.11,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,curveSegments:4});
  chairBack.translate(0,.31,.18);
  const chairPan=new THREE.BoxGeometry(.6,.12,.48);chairPan.translate(0,.4,-.14);
  const chairArms=combine([-1,1].map(side=>{
    const g=new THREE.BoxGeometry(.1,.1,.58);g.translate(side*.35,.58,-.06);return g;
  }));
  const chairPosts=combine([-1,1].map(side=>{
    const g=new THREE.BoxGeometry(.10,.38,.12);g.translate(side*.35,.19,.12);return g;
  }));
  const chairPlaque=new THREE.BoxGeometry(.16,.105,.016);chairPlaque.translate(0,1.01,.345);
  const chairParts=[chairBack,chairPan,chairArms,chairPosts];
  // Substructure and five stepped seating decks.
  for(let t=0;t<tiers.length;t++){
    const tier=tiers[t];
    const fascia=mat(t===0?0x35434a:t===1?0x3c464e:0x424b54,1,THREE.DoubleSide);
    const seatDeck=mat(0x58646b,1,THREE.DoubleSide);
    const rowCount=8;
    for(let r=0;r<rowCount;r++){
      const y=tier.height+r*.72,rx=tier.rx+r*.66,rz=tier.rz+r*.71;
      ribbon(rx,rz,rx+.72,rz+.78,y,y+.72,fascia);
      ribbon(rx+.03,rz+.03,rx+.62,rz+.67,y+.72,y+.72,seatDeck);
    }
    const chairsPerRow=640,matrices=[[],[]],dummy=new THREE.Object3D();
    for(let r=0;r<rowCount;r++)for(let j=0;j<chairsPerRow;j++){
      const a=(j+.5)*Math.PI*2/chairsPerRow;
      dummy.position.copy(ringPoint(a,tier.rx+r*.66+.52,tier.rz+r*.71+.55,tier.height+r*.72+.72));
      dummy.rotation.y=a;dummy.updateMatrix();
      const palette=((j*7+r*3+t*5)%11)<6?0:1;
      matrices[palette].push(dummy.matrix.clone());
    }
    matrices.forEach((group,palette)=>{
      for(const geometry of chairParts){
        const seats=new THREE.InstancedMesh(geometry,chairMaterials[palette],group.length);
        group.forEach((matrix,i)=>seats.setMatrixAt(i,matrix));
        seats.instanceMatrix.needsUpdate=true;seats.frustumCulled=false;scene.add(seats);
      }
    });
    const plaques=new THREE.InstancedMesh(chairPlaque,plaqueMaterial,matrices[0].length+matrices[1].length);
    [...matrices[0],...matrices[1]].forEach((matrix,i)=>plaques.setMatrixAt(i,matrix));
    plaques.instanceMatrix.needsUpdate=true;plaques.frustumCulled=false;scene.add(plaques);
    const rail=[];for(let j=0;j<=96;j++)rail.push(ringPoint(j*Math.PI*2/96,tier.rx-.18,tier.rz-.18,tier.height+1.15).toArray());line(rail,metal,.065);
    // A narrow concourse separates each deck, making the levels legible.
    if(t<tiers.length-1) ribbon(tier.rx+5,tier.rz+5,tier.rx+8,tier.rz+8,tier.height+6.3,tier.height+6.3,concrete);
  }
  const audience=new THREE.Group();scene.add(audience);
  const spectatorColors=[0x242c37,0xb83b42,0xd9d8ce,0x485d78];
  const spectatorBodies=spectatorColors.map(()=>[]),spectatorHeads=[];
  const spectatorDummy=new THREE.Object3D();
  const occupancy=[.72,.5,.34,.38,.2];
  for(let t=0;t<tiers.length;t++)for(let r=0;r<8;r++)for(let j=0;j<640;j++){
    if(((j*37+r*71+t*43)%101)/101>=occupancy[t])continue;
    const a=(j+.5)*Math.PI*2/640,tier=tiers[t];
    const p=ringPoint(a,tier.rx+r*.66+.52,tier.rz+r*.71+.55,tier.height+r*.72+.72);
    spectatorDummy.position.set(p.x,p.y+.75,p.z);spectatorDummy.rotation.y=a;spectatorDummy.updateMatrix();
    spectatorBodies[(j*13+r*5+t*3)%spectatorColors.length].push(spectatorDummy.matrix.clone());
    spectatorDummy.position.y=p.y+1.25;spectatorDummy.updateMatrix();spectatorHeads.push(spectatorDummy.matrix.clone());
  }
  spectatorBodies.forEach((matrices,i)=>{
    const people=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.2,.55,6),mat(spectatorColors[i],.95),matrices.length);
    matrices.forEach((matrix,n)=>people.setMatrixAt(n,matrix));people.instanceMatrix.needsUpdate=true;people.frustumCulled=false;audience.add(people);
  });
  const heads=new THREE.InstancedMesh(new THREE.SphereGeometry(.135,6,4),mat(0xa98973,.9),spectatorHeads.length);
  spectatorHeads.forEach((matrix,n)=>heads.setMatrixAt(n,matrix));heads.instanceMatrix.needsUpdate=true;heads.frustumCulled=false;audience.add(heads);
  // Interior perimeter, roof ribs and catwalks.
  const roof=mat(0x2e3844,1,THREE.DoubleSide);
  const roofRib=mat(0x596877);
  const roofProfile=[[85,114,43],[71,99,56],[50,73,63],[25,38,67],[0,0,68]];
  const roofParts=[ribbon(83,110,85,114,0,43,roof)];
  for(let i=0;i<roofProfile.length-1;i++){
    const [rx0,rz0,y0]=roofProfile[i],[rx1,rz1,y1]=roofProfile[i+1];
    roofParts.push(ribbon(rx0,rz0,rx1,rz1,y0,y1,roof));
  }
  for(let j=0;j<30;j++){
    const a=j*Math.PI*2/30;
    roofParts.push(...line([ringPoint(a,83,111,43).toArray(),ringPoint(a,65,94,61).toArray(),[0,68,-7]],roofRib,.11));
  }
  for(const y of [43,58]){const path=[];for(let j=0;j<=100;j++)path.push(ringPoint(j*Math.PI*2/100,y===43?83:67,y===43?111:96,y).toArray());roofParts.push(...line(path,roofRib,.16));}
  const roofLatticeMaterial=new THREE.LineBasicMaterial({color:0x9ba9ad,transparent:true,opacity:.55,depthWrite:false});
  const latticePoints=[];
  const roofVertex=(ring,angle)=>{
    const [rx,rz,y]=roofProfile[ring];return ringPoint(angle,rx,rz,y+.15);
  };
  const addLattice=(a,b)=>latticePoints.push(...a.toArray(),...b.toArray());
  for(let ring=0;ring<4;ring++)for(let j=0;j<64;j++){
    const a=j*Math.PI*2/64,b=(j+1)*Math.PI*2/64;
    addLattice(roofVertex(ring,a),roofVertex(ring,b));
  }
  for(let j=0;j<48;j++)for(let ring=0;ring<4;ring++){
    const a=j*Math.PI*2/48,b=(j+1)*Math.PI*2/48;
    addLattice(roofVertex(ring,a),roofVertex(ring+1,a));
    if(ring<3)addLattice(roofVertex(ring,a),roofVertex(ring+1,b));
  }
  const latticeGeometry=new THREE.BufferGeometry();
  latticeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(latticePoints,3));
  const roofLattice=new THREE.LineSegments(latticeGeometry,roofLatticeMaterial);scene.add(roofLattice);
  const sectionMeshes=sections.map(section=>{
    const a=section.angle*Math.PI/180,h=section.halfAngle*Math.PI/180;
    const tier=section.tier;
    const material=new THREE.MeshBasicMaterial({color:section.tier.color,side:THREE.DoubleSide,transparent:true,opacity:.34,depthWrite:false});
    const object=ribbon(tier.rx-.3,tier.rz-.3,tier.rx+5.6,tier.rz+5.8,tier.height+5.5,tier.height+5.5,material,a-h,a+h,4);
    object.userData.sectionId=section.id;object.visible=false;return object;
  });
  // The field origin is home plate; center-field distance is 122 m.
  box(166,.15,176,mat(0x22382c),0,-.18,-7);
  const edge=[];for(let i=-36;i<=36;i++){const a=i*Math.PI/144;const r=122-20*Math.abs(i)/36;edge.push([Math.sin(a)*r,0,49-Math.cos(a)*r]);}
  const fieldShape=new THREE.Shape();fieldShape.moveTo(0,49);for(const p of edge)fieldShape.lineTo(p[0],p[2]);fieldShape.closePath();
  const field=mesh(new THREE.ShapeGeometry(fieldShape,64),grass,0,.03,0);
  // ShapeGeometry lies in XY; rotating it maps its local y to world z.
  field.rotation.x=Math.PI/2;
  for(let i=0;i<edge.length-1;i++){
    const a=edge[i],b=edge[i+1];line([[a[0],.1,a[2]],[b[0],.1,b[2]]],metal,.13);
    const mid=[(a[0]+b[0])/2,2.2,(a[2]+b[2])/2],d=new THREE.Vector3(b[0]-a[0],0,b[2]-a[2]).length();
    const wall=box(d,4.3,.16,mat(0x254043),...mid);wall.rotation.y=-Math.atan2(b[2]-a[2],b[0]-a[0]);
  }
  const baseballMarkings=[];
  const dirtDiamond=mesh(new THREE.CircleGeometry(29,48),dirt,0,.075,29.6);dirtDiamond.rotation.x=-Math.PI/2;baseballMarkings.push(dirtDiamond);
  const infield=mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,.09,49),new THREE.Vector3(19.4,.09,29.6),new THREE.Vector3(0,.09,10.2),new THREE.Vector3(-19.4,.09,29.6)]),grass);baseballMarkings.push(infield);
  infield.geometry.setIndex([0,1,2,0,2,3]);infield.geometry.computeVertexNormals();infield.material.side=THREE.DoubleSide;
  for(const [x,z] of [[0,49],[19.4,29.6],[0,10.2],[-19.4,29.6]]){const base=box(1.25,.08,1.25,white,x,.18,z);base.rotation.y=Math.PI/4;baseballMarkings.push(base);}
  const mound=mesh(new THREE.CylinderGeometry(3.2,3.5,.18,32),dirt,0,.14,30.6);baseballMarkings.push(mound);
  baseballMarkings.push(...line([[0,.16,49],[-72,.16,-23]],white,.055),...line([[0,.16,49],[72,.16,-23]],white,.055));
  for(const x of [-72,72])line([[x,0,-23],[x,16,-23]],mat(0xf2d35e),.16);
  const board=box(36,19,1.3,mat(0x0b171e),0,20,-98);
  box(32,15,.08,mat(0x174454,.6),0,20,-97.27);
  line([[-18,10.5,-97.2],[18,10.5,-97.2]],metal,.18);

  // An illustrative baseball scene. It has no relationship to a real fixture,
  // score or player identity and can be switched off without changing the venue.
  const baseball=new THREE.Group();scene.add(baseball);
  const homeUniform=mat(0xf2f0e7,.8),awayUniform=mat(0x293c58,.8),skin=mat(0xb68b69,.9),cap=mat(0x172436,.8);
  function addTo(group,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;}
  function player(x,z,shirt=homeUniform){
    const group=new THREE.Group();group.position.set(x,.12,z);baseball.add(group);
    addTo(group,new THREE.CylinderGeometry(.18,.25,.62,8),shirt,0,1.1,0);
    addTo(group,new THREE.SphereGeometry(.17,8,6),skin,0,1.62,0);
    addTo(group,new THREE.CylinderGeometry(.19,.19,.07,8),cap,0,1.76,0);
    for(const side of [-1,1]){
      const arm=addTo(group,new THREE.CylinderGeometry(.065,.07,.58,6),shirt,side*.27,1.1,0);
      arm.rotation.z=side*.4;
      const leg=addTo(group,new THREE.CylinderGeometry(.075,.09,.65,6),mat(0xd5d8d7),side*.12,.45,0);
      leg.rotation.z=side*.08;
    }
    return group;
  }
  const pitcher=player(0,30.6),batter=player(1.5,49,awayUniform),catcher=player(0,52,awayUniform);
  for(const [x,z] of [[19.4,29.6],[-19.4,29.6],[0,10.2],[-30,-4],[30,-4],[-53,-30],[0,-46],[53,-30]])player(x,z);
  const bat=addTo(batter,new THREE.CylinderGeometry(.045,.025,1.05,7),mat(0xc79b5e),.55,1.2,.1);bat.rotation.z=-.65;
  const ball=addTo(baseball,new THREE.SphereGeometry(.22,10,8),mat(0xf5eee0),0,2.2,30.6);
  const scoreCanvas=document.createElement('canvas');scoreCanvas.width=512;scoreCanvas.height=256;
  const scoreCtx=scoreCanvas.getContext('2d');
  scoreCtx.fillStyle='#102732';scoreCtx.fillRect(0,0,512,256);
  scoreCtx.fillStyle='#dfff79';scoreCtx.font='bold 28px sans-serif';scoreCtx.fillText('DOMEVIEW  /  SIMULATION',24,50);
  scoreCtx.fillStyle='#f4f5ed';scoreCtx.font='bold 58px sans-serif';scoreCtx.fillText('HOME   1 : 0   AWAY',24,137);
  scoreCtx.fillStyle='#a8bdc7';scoreCtx.font='24px sans-serif';scoreCtx.fillText('BASEBALL SCENE · DEMO',24,205);
  const scoreTexture=new THREE.CanvasTexture(scoreCanvas);scoreTexture.colorSpace=THREE.SRGBColorSpace;
  const scoreScreen=addTo(baseball,new THREE.PlaneGeometry(31.5,14.5),new THREE.MeshBasicMaterial({map:scoreTexture,side:THREE.DoubleSide}),0,20,-97.16);
  const stadiumLights=[];
  for(let j=0;j<8;j++){
    const a=j*Math.PI*2/8,p=ringPoint(a,62,91,56);
    const lamp=addTo(baseball,new THREE.BoxGeometry(4,.35,1.2),new THREE.MeshBasicMaterial({color:0xe9f7ff}),p.x,p.y,p.z);
    lamp.rotation.y=a;stadiumLights.push(lamp);
  }
  const concert=new THREE.Group();scene.add(concert);
  const concertFloor=mat(0x222832,.95),stageMaterial=mat(0x202331,.8);
  addTo(concert,new THREE.BoxGeometry(116,.22,124),concertFloor,0,.22,-5);
  addTo(concert,new THREE.BoxGeometry(65,1.8,22),stageMaterial,0,1.2,-53);
  addTo(concert,new THREE.BoxGeometry(66,23,1),mat(0x080d19),0,13,-66);
  const concertCanvas=document.createElement('canvas');concertCanvas.width=512;concertCanvas.height=256;
  const concertCtx=concertCanvas.getContext('2d');
  const stageGradient=concertCtx.createRadialGradient(256,128,10,256,128,260);
  stageGradient.addColorStop(0,'#6077b5');stageGradient.addColorStop(.45,'#252b66');stageGradient.addColorStop(1,'#080d22');
  concertCtx.fillStyle=stageGradient;concertCtx.fillRect(0,0,512,256);
  concertCtx.strokeStyle='#d0b2ff';concertCtx.lineWidth=4;
  for(let i=0;i<6;i++){concertCtx.beginPath();concertCtx.arc(256,128,38+i*27,0,Math.PI*2);concertCtx.stroke();}
  concertCtx.fillStyle='#ffffff';concertCtx.font='bold 54px sans-serif';concertCtx.fillText('DOMEVIEW LIVE',52,140);
  concertCtx.font='22px sans-serif';concertCtx.fillText('CONCERT SCENE · DEMO',118,205);
  const concertTexture=new THREE.CanvasTexture(concertCanvas);concertTexture.colorSpace=THREE.SRGBColorSpace;
  addTo(concert,new THREE.PlaneGeometry(60,20),new THREE.MeshBasicMaterial({map:concertTexture,side:THREE.DoubleSide}),0,13,-65.42);
  for(const x of [-31,31])addTo(concert,new THREE.BoxGeometry(.45,25,.45),metal,x,14,-63);
  addTo(concert,new THREE.BoxGeometry(64,.45,.5),metal,0,26,-63);
  const concertBeams=[];
  for(let i=0;i<7;i++){
    const color=new THREE.Color().setHSL(i/7,.8,.65);
    const beam=addTo(concert,new THREE.ConeGeometry(4.3,20,16,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide}),-24+i*8,15,-57);
    concertBeams.push(beam);
    addTo(concert,new THREE.BoxGeometry(5,.18,.25),new THREE.MeshBasicMaterial({color}),-24+i*8,3,-42);
  }
  for(const x of [-16,-5,5,16]){
    const person=new THREE.Group();person.position.set(x,2.2,-54);concert.add(person);
    addTo(person,new THREE.CylinderGeometry(.24,.32,1.05,8),mat(0xd8e0e9),0,.95,0);
    addTo(person,new THREE.SphereGeometry(.19,8,6),skin,0,1.65,0);
  }
  // Sparse standing silhouettes indicate an audience without claiming a real
  // concert floor seating chart or ticket allocation.
  const crowdCount=420,crowdBody=new THREE.InstancedMesh(new THREE.CylinderGeometry(.18,.2,.72,5),mat(0x68718e),crowdCount);
  const crowdHead=new THREE.InstancedMesh(new THREE.SphereGeometry(.14,6,4),skin,crowdCount);
  const crowdDummy=new THREE.Object3D();
  for(let i=0;i<crowdCount;i++){
    const column=i%21,row=Math.floor(i/21),x=(column-10)*2.35+(row%2)*.6,z=35-row*3.5;
    crowdDummy.position.set(x,1.08,z);crowdDummy.updateMatrix();crowdBody.setMatrixAt(i,crowdDummy.matrix);
    crowdDummy.position.y=1.61;crowdDummy.updateMatrix();crowdHead.setMatrixAt(i,crowdDummy.matrix);
  }
  crowdBody.instanceMatrix.needsUpdate=true;crowdHead.instanceMatrix.needsUpdate=true;
  concert.add(crowdBody,crowdHead);
  let simulationMode='venue';
  function setSimulationMode(mode){simulationMode=mode;baseball.visible=mode==='baseball';concert.visible=mode==='concert';audience.visible=mode!=='venue';for(const mark of baseballMarkings)mark.visible=mode!=='concert';}
  function updateSimulation(seconds){
    if(simulationMode==='concert'){
      for(let i=0;i<concertBeams.length;i++){
        concertBeams[i].rotation.z=Math.sin(seconds*1.7+i*.8)*.22;
        concertBeams[i].material.opacity=.14+.09*(1+Math.sin(seconds*2+i))*.5;
      }
      return;
    }
    if(simulationMode!=='baseball')return;
    const phase=seconds%5.2;
    pitcher.rotation.z=phase<1.2?Math.sin(phase*5)*.13:0;
    batter.rotation.y=phase>1.45&&phase<2.2?Math.sin((phase-1.45)/.75*Math.PI)*.75:0;
    if(phase<1.45){ball.position.set(0,2.1,30.6);ball.visible=false;}
    else if(phase<2.1){const t=(phase-1.45)/.65;ball.position.set(t*1.2,2.1+.25*Math.sin(t*Math.PI),30.6+(49-30.6)*t);ball.visible=true;}
    else if(phase<4.8){const t=(phase-2.1)/2.7;ball.position.set(1.2+t*24,2.2+21*Math.sin(t*Math.PI),49-t*98);ball.visible=true;}
    else ball.visible=false;
  }
  setSimulationMode('venue');

  function render(position, target, yaw=0, pitch=0, zoom=1){
    camera.position.set(position.x,position.y,position.z);
    const direction=new THREE.Vector3(target.x-position.x,target.y-position.y,target.z-position.z).normalize();
    direction.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
    const right=new THREE.Vector3().crossVectors(direction,new THREE.Vector3(0,1,0)).normalize();
    direction.applyAxisAngle(right,pitch);
    camera.lookAt(camera.position.clone().add(direction));
    camera.fov=THREE.MathUtils.clamp(70/zoom,38,95);camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  const raycaster=new THREE.Raycaster();
  function renderOverview(yaw=0, tilt=0, zoom=1, selectedId=null){
    const reveal=THREE.MathUtils.clamp((zoom-1.05)/1.15,0,1);
    roof.transparent=reveal>.001;roof.opacity=1-reveal*.95;roof.depthWrite=reveal<.001;
    roofRib.transparent=reveal>.001;roofRib.opacity=1-reveal*.76;roofRib.depthWrite=reveal<.001;
    roofLatticeMaterial.opacity=.9-reveal*.66;
    for(const part of roofParts)part.visible=true;
    for(const part of sectionMeshes){part.visible=zoom<5.5;part.material.opacity=part.userData.sectionId===selectedId?.45:.2;}
    const focus=sections.find(section=>section.id===selectedId);
    const focusBlend=THREE.MathUtils.smoothstep(zoom,1.4,4);
    const target=new THREE.Vector3(0,19,-7);
    if(focus){const angle=focus.angle*Math.PI/180;target.lerp(ringPoint(angle,focus.tier.rx+3,focus.tier.rz+3,focus.tier.height+4),focusBlend);}
    const elevation=THREE.MathUtils.clamp(.78+tilt-focusBlend*.15,.22,1.42);
    const distance=THREE.MathUtils.clamp(280/zoom,12,480);
    camera.up.set(0,0,-1);
    camera.position.set(target.x+Math.sin(yaw)*Math.cos(elevation)*distance,target.y+Math.sin(elevation)*distance,target.z+Math.cos(yaw)*Math.cos(elevation)*distance);
    if(focus){
      const nearAngle=focus.angle*Math.PI/180+yaw;
      const near=new THREE.Vector3(target.x-Math.sin(nearAngle)*distance*.68,target.y+distance*.62+tilt*distance*.25,target.z-Math.cos(nearAngle)*distance*.68);
      camera.position.lerp(near,THREE.MathUtils.smoothstep(zoom,3.5,6));
    }
    camera.lookAt(target);camera.fov=58;camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  function renderSeat(position,target,yaw=0,pitch=0,zoom=1){
    roof.transparent=false;roof.opacity=1;roof.depthWrite=true;
    roofRib.transparent=false;roofRib.opacity=1;roofRib.depthWrite=true;
    roofLatticeMaterial.opacity=.72;
    for(const part of sectionMeshes)part.visible=false;
    camera.up.set(0,1,0);render(position,target,yaw,pitch,zoom);
  }
  function pickSection(x,y,width,height){
    raycaster.setFromCamera(new THREE.Vector2(x/width*2-1,-(y/height*2-1)),camera);
    return raycaster.intersectObjects(sectionMeshes,false)[0]?.object.userData.sectionId || null;
  }
  function resize(w,h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  return {renderOverview,renderSeat,pickSection,resize,setSimulationMode,updateSimulation};
}
