import * as THREE from 'three';
import { tierArcs, tierContainsAngle, tierHeightOffset } from './venue-layout.js';

// All dimensions are metres. The published 230 × 170 × 68 m interior is the
// outer envelope; individual tier profiles remain estimates.
export function createVenue(canvas, tiers, sections) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  const scene = new THREE.Scene();
  // Bright, daylight-lit indoor dome: a light neutral sky and soft fog keep the
  // interior airy and high-key, matching the reference venue's open feel.
  scene.background = new THREE.Color(0x5c666e);
  scene.fog = new THREE.FogExp2(0x5c666e, .0015);
  const camera = new THREE.PerspectiveCamera(70, 1, .08, 500);
  scene.add(new THREE.HemisphereLight(0xf3f8fa, 0x586169, 2.7));
  const light = new THREE.DirectionalLight(0xfff7e4, 2.1);
  light.position.set(-45, 62, 30); scene.add(light);
  const farLight = new THREE.DirectionalLight(0xc4ddec, 1.35);
  farLight.position.set(35, 55, -65); scene.add(farLight);
  const mat = (color, roughness=1, side=THREE.FrontSide) => new THREE.MeshStandardMaterial({color, roughness, side});
  const dark = mat(0x20272a), concrete = mat(0xccd0d1), grass=new THREE.MeshBasicMaterial({color:0x508d45,side:THREE.DoubleSide,toneMapped:false}), dirt=mat(0xa26644), white=mat(0xeeeee6), metal=mat(0x8e999e,.6);
  const railMaterial=mat(0x1b2024,.72);
  // mesh/box/line/ribbon add to currentParent; temporarily repoint it to group
  // the playing field so the whole diamond can be offset in one place.
  let currentParent=scene;
  function mesh(geometry, material, x=0,y=0,z=0){const object=new THREE.Mesh(geometry,material);object.position.set(x,y,z);currentParent.add(object);return object;}
  function box(w,h,d,material,x,y,z){return mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z);}
  function line(points, material, radius=.07){const result=[];for(let i=1;i<points.length;i++){const a=new THREE.Vector3(...points[i-1]),b=new THREE.Vector3(...points[i]),d=b.clone().sub(a);const m=mesh(new THREE.CylinderGeometry(radius,radius,d.length(),5),material,...a.clone().add(b).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());result.push(m);}return result;}
  function arcRail(rx,rz,y,material,from,to,tierId){
    const span=to-from,segments=Math.max(8,Math.ceil(span*96/(Math.PI*2)));
    const points=Array.from({length:segments+1},(_,j)=>{
      const angle=from+span*j/segments;
      return ringPoint(angle,rx,rz,y+tierHeightOffset(tierId,angle));
    });
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,false),segments*2,.055,5,false),material);
  }
  const ringPoint=(angle,rx,rz,y)=>new THREE.Vector3(Math.sin(angle)*rx,y,Math.cos(angle)*rz-7);
  const tierSeatLift=tierId=>tierId==='L3'?0.7:0;
  // Schematic urban surroundings give the exterior view scale and context.
  // Street and building positions are illustrative, not survey coordinates.
  const streets=new THREE.Group();scene.add(streets);
  const outside=(geometry,material,x=0,y=0,z=0)=>{const object=new THREE.Mesh(geometry,material);object.position.set(x,y,z);streets.add(object);return object;};
  const outsideBox=(w,h,d,material,x,y,z)=>outside(new THREE.BoxGeometry(w,h,d),material,x,y,z);
  const pavement=mat(0x59636a),road=mat(0x283039),lane=new THREE.MeshBasicMaterial({color:0xb0b4aa}),treeGreen=mat(0x385745),treeTrunk=mat(0x675b49);
  outsideBox(460,.2,490,mat(0x3a4649),0,-1.15,-7);
  for(const x of [-133,133]){
    outsideBox(27,.12,480,road,x,-.91,-7);
    outsideBox(4,.13,480,pavement,x-18,-.83,-7);
    outsideBox(4,.13,480,pavement,x+18,-.83,-7);
    for(let z=-225;z<=215;z+=20)outsideBox(.23,.02,9,lane,x,-.83,z);
  }
  for(const z of [-155,141]){
    outsideBox(440,.12,27,road,0,-.9,z);
    outsideBox(440,.13,4,pavement,0,-.82,z-18);
    outsideBox(440,.13,4,pavement,0,-.82,z+18);
    for(let x=-210;x<=210;x+=20)outsideBox(9,.02,.23,lane,x,-.82,z);
  }
  const buildingColors=[0x50616a,0x56636c,0x46545d,0x647079,0x4c5c63];
  const windowMaterial=new THREE.MeshBasicMaterial({color:0x9bb2b4});
  const addBuilding=(x,z,w,d,h,index)=>{
    outsideBox(w,h,d,mat(buildingColors[index%buildingColors.length]),x,h/2-.72,z);
    outsideBox(w*.72,.35,d*.67,pavement,x,h-.5,z);
    for(let floor=3;floor<h-2;floor+=3.6){
      outsideBox(w*.75,.38,.06,windowMaterial,x,floor,z+d/2+.04);
      outsideBox(w*.75,.38,.06,windowMaterial,x,floor,z-d/2-.04);
    }
  };
  for(let i=0;i<5;i++)for(const side of [-1,1])addBuilding(side*188,-183+i*86,25+(i%2)*7,48,19+(i*11)%25,i+(side+1)*3);
  for(let i=0;i<5;i++)for(const side of [-1,1])addBuilding(-172+i*86,side===-1?-216:202,41,29,16+(i*9)%27,i+(side+1)*4);
  for(const x of [-112,112])for(let z=-118;z<=104;z+=37){
    outside(new THREE.CylinderGeometry(.17,.21,5,6),treeTrunk,x,1.65,z);
    outside(new THREE.SphereGeometry(2.1,7,6),treeGreen,x,5,z);
  }
  for(const x of [-148,148])for(let z=-110;z<=100;z+=53){
    outside(new THREE.CylinderGeometry(.1,.12,8,6),metal,x,3.1,z);
    outsideBox(2,.17,.65,new THREE.MeshBasicMaterial({color:0xdbe4d7}),x,7.2,z);
  }
  function ribbon(innerX,innerZ,outerX,outerZ,y0,y1,material,from=0,to=Math.PI*2,segments=128,heightOffset=()=>0){
    const verts=[],indices=[];
    for(let i=0;i<=segments;i++){const a=from+(to-from)*i/segments,offset=heightOffset(a);const p=ringPoint(a,innerX,innerZ,y0+offset),q=ringPoint(a,outerX,outerZ,y1+offset);verts.push(...p.toArray(),...q.toArray());if(i<segments){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();return mesh(g,material);
  }
  function tierEndWall(tier,angle,material,rowCount=8){
    const base=tier.height+tierSeatLift(tier.id)+tierHeightOffset(tier.id,angle);
    const outerRx=tier.rx+rowCount*.66+.72,outerRz=tier.rz+rowCount*.71+.78;
    const vertices=[
      ringPoint(angle,tier.rx,tier.rz,base-2),
      ringPoint(angle,tier.rx,tier.rz,base+.72),
      ringPoint(angle,outerRx,outerRz,base+rowCount*.72+.72),
      ringPoint(angle,outerRx,outerRz,base-2),
    ];
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flatMap(point=>point.toArray()),3));
    geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
    mesh(geometry,material);
  }
  // Preserve the supplied photo's alternating ivory/charcoal seat model.
  const chairMaterials=[mat(0xd6d8d3,.84),mat(0x41464a,.85),new THREE.MeshBasicMaterial({color:0xd1d3d5,toneMapped:false})];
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
  // Aisle (vomitory) boundaries follow the real section edges, so seating comes
  // out as fan-shaped blocks of varying width instead of one smooth arc.
  const boundaryByTier={};
  for(const s of sections){(boundaryByTier[s.tier.id]||(boundaryByTier[s.tier.id]=new Set())).add(s.angle-s.halfAngle);boundaryByTier[s.tier.id].add(s.angle+s.halfAngle);}
  const inAisleDeg=(tierId,aDeg)=>{const tb=boundaryByTier[tierId];return tb?[...tb].some(b=>Math.abs(((aDeg-b)%360+540)%360-180)<1.0):false;};
  const aisleMat=mat(0x363d43,.92,THREE.DoubleSide),railBarrierMat=mat(0x20262b,.85,THREE.DoubleSide),railCapMat=mat(0x303338,.6);
  const screenBayArcs=[[102,110],[120,240],[250,258]].map(([from,to])=>[from*Math.PI/180,to*Math.PI/180]);
  const splitAtScreenBays=arcs=>arcs.flatMap(([from,to])=>from>Math.PI/2?screenBayArcs:[[from,to]]);
  const upperRailGlass=new THREE.MeshStandardMaterial({color:0x74868c,roughness:.32,metalness:.18,transparent:true,opacity:.42,side:THREE.DoubleSide,depthWrite:false});
  const sidePocketDeck=mat(0x2b3135,1,THREE.DoubleSide);
  // Substructure and five stepped seating decks.
  for(let t=0;t<tiers.length;t++){
    const tier=tiers[t];
    const arcs=tierArcs[tier.id].map(([from,to])=>[from*Math.PI/180,to*Math.PI/180]);
    const offset=angle=>tierHeightOffset(tier.id,angle);
    const boundaries=[...(boundaryByTier[tier.id]||[])];
    const fascia=mat(t===0?0xcfd3d4:t===1?0xd6d9da:0xdcdfe0,1,THREE.DoubleSide);
    const seatDeck=mat(0xe6e8e7,1,THREE.DoubleSide);
    const upperOutfieldDeck=new THREE.MeshBasicMaterial({color:0xc4c8ca,side:THREE.DoubleSide,toneMapped:false});
    const upperOutfieldRiser=new THREE.MeshBasicMaterial({color:0xb3b9bd,side:THREE.DoubleSide,toneMapped:false});
    const rowCount=8,totalRows=tier.id==='L2'?14:tier.id==='B1'?12:rowCount;
    for(let r=0;r<totalRows;r++){
      const y=tier.height+tierSeatLift(tier.id)+r*.72,rx=tier.rx+r*.66,rz=tier.rz+r*.71;
      const deckArcs=tier.id==='L2'?splitAtScreenBays(arcs):arcs;
      const extendedArcs=tier.id==='B1'?deckArcs.filter(([from])=>from<Math.PI/2):deckArcs.filter(([from])=>from>Math.PI/2);
      for(const [from,to] of (r<rowCount?deckArcs:extendedArcs)){
        const segments=Math.max(8,Math.ceil((to-from)*128/(Math.PI*2)));
        const upperOutfield=tier.id==='L2'&&from>Math.PI/2;
        ribbon(rx,rz,rx+.72,rz+.78,y,y+.72,upperOutfield?upperOutfieldRiser:fascia,from,to,segments,offset);
        ribbon(rx+.03,rz+.03,rx+.62,rz+.67,y+.72,y+.72,upperOutfield?upperOutfieldDeck:seatDeck,from,to,segments,offset);
      }
      if(tier.id==='B1'&&r>=4)for(const [from,to] of [[-92,-68],[68,92]]){
        ribbon(rx+.03,rz+.03,rx+.62,rz+.67,y+.725,y+.725,sidePocketDeck,from*Math.PI/180,to*Math.PI/180,10,offset);
      }
    }
    for(const [from,to] of arcs){const rows=(tier.id==='L2'&&from>Math.PI/2)||(tier.id==='B1'&&from<Math.PI/2)?totalRows:rowCount;tierEndWall(tier,from,fascia,rows);tierEndWall(tier,to,fascia,rows);}
    if(tier.id==='L2')for(const boundary of [110,120,240,250])tierEndWall(tier,boundary*Math.PI/180,aisleMat,totalRows);
    const chairsPerRow=640,matrices=[[],[],[]],dummy=new THREE.Object3D();
    for(let r=0;r<totalRows;r++)for(let j=0;j<chairsPerRow;j++){
      const a=(j+.5)*Math.PI*2/chairsPerRow;
      if(r>=rowCount&&(tier.id==='L2'?(a<102*Math.PI/180||a>258*Math.PI/180):tier.id==='B1'?a>=100*Math.PI/180&&a<=260*Math.PI/180:true))continue;
      if(inAisleDeg(tier.id,a*180/Math.PI))continue; // vomitory aisles at section edges
      if(!tierContainsAngle(tier.id,a))continue;
      const homeSide=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))*180/Math.PI;
      const outfield=(tier.id==='B1'||tier.id==='L2')&&homeSide>=100;
      if(outfield&&(homeSide>169||(tier.id==='L2'&&homeSide>110&&homeSide<120)))continue;
      dummy.position.copy(ringPoint(a,tier.rx+r*.66+.52,tier.rz+r*.71+.55,tier.height+tierSeatLift(tier.id)+offset(a)+r*.72+.72));
      dummy.rotation.y=a;dummy.updateMatrix();
      const palette=outfield?(tier.id==='L2'?2:0):tier.id==='B1'&&r>=4&&homeSide>68&&homeSide<98?1:((j*7+r*3+t*5)%11)<6?0:1;
      matrices[palette].push(dummy.matrix.clone());
    }
    matrices.forEach((group,palette)=>{
      for(const geometry of chairParts){
        const seats=new THREE.InstancedMesh(geometry,chairMaterials[palette],group.length);
        group.forEach((matrix,i)=>seats.setMatrixAt(i,matrix));
        seats.instanceMatrix.needsUpdate=true;seats.frustumCulled=false;scene.add(seats);
      }
    });
    const allChairs=matrices.flat();
    const plaques=new THREE.InstancedMesh(chairPlaque,plaqueMaterial,allChairs.length);
    allChairs.forEach((matrix,i)=>plaques.setMatrixAt(i,matrix));
    plaques.instanceMatrix.needsUpdate=true;plaques.frustumCulled=false;scene.add(plaques);
    const railArcs=tier.id==='L2'?splitAtScreenBays(arcs):arcs;
    for(const [from,to] of railArcs){
      if(tier.id==='L3')continue;
      arcRail(tier.rx-.18,tier.rz-.18,tier.height+.82,railMaterial,from,to,tier.id);
      arcRail(tier.rx-.18,tier.rz-.18,tier.height+1.35,railMaterial,from,to,tier.id);
      if(t>0){
        const panels=Math.max(1,Math.ceil((to-from)*25/(Math.PI*2)));
        for(let panel=0;panel<panels;panel++){
          const panelFrom=from+(to-from)*(panel+.035)/panels;
          const panelTo=from+(to-from)*(panel+.965)/panels;
          ribbon(tier.rx-.2,tier.rz-.2,tier.rx-.2,tier.rz-.2,tier.height+.8,tier.height+1.32,upperRailGlass,panelFrom,panelTo,2,offset);
        }
      }
    }
    const postAngles=railArcs.flatMap(([from,to])=>{
      const count=Math.max(5,Math.ceil((to-from)*64/(Math.PI*2)));
      return Array.from({length:count},(_,j)=>from+(to-from)*j/(count-1));
    });
    if(tier.id!=='L3'){
      const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.045,.045,1.3,5),railMaterial,postAngles.length);
      const postDummy=new THREE.Object3D();
      postAngles.forEach((angle,j)=>{postDummy.position.copy(ringPoint(angle,tier.rx-.18,tier.rz-.18,tier.height+offset(angle)+.74));postDummy.updateMatrix();posts.setMatrixAt(j,postDummy.matrix);});
      posts.instanceMatrix.needsUpdate=true;posts.frustumCulled=false;scene.add(posts);
    }
    // Dark stair / vomitory strips running down each section boundary.
    for(const bDeg of boundaries){
      const a=bDeg*Math.PI/180;
      if(!tierContainsAngle(tier.id,a))continue;
      for(let r=0;r<totalRows;r++){
        if(r>=rowCount&&(tier.id==='L2'?((bDeg+360)%360<102||(bDeg+360)%360>258):tier.id==='B1'?((bDeg+360)%360>=100&&(bDeg+360)%360<=260):true))continue;
        const y=tier.height+tierSeatLift(tier.id)+(r+1)*.72+.025;
        ribbon(tier.rx+r*.66,tier.rz+r*.71,tier.rx+(r+1)*.66,tier.rz+(r+1)*.71,y,y,aisleMat,a-.009,a+.009,2,offset);
      }
    }
    // Solid front barrier / railing along the lower-bowl front edge (like the
    // reference venue's foreground rail between the field and the first row).
    if(t===0)for(const [from,to] of arcs){
      const seg=Math.max(12,Math.ceil((to-from)*128/(Math.PI*2)));
      ribbon(tier.rx-.55,tier.rz-.55,tier.rx-.55,tier.rz-.55,tier.height-.25,tier.height+1.2,railBarrierMat,from,to,seg,offset);
      arcRail(tier.rx-.55,tier.rz-.55,tier.height+1.26,railCapMat,from,to,tier.id);
    }
    // A narrow concourse separates each deck, making the levels legible.
    if(t<tiers.length-1)for(const [from,to] of (tier.id==='L2'?splitAtScreenBays(arcs):arcs))ribbon(tier.rx+5,tier.rz+5,tier.rx+8,tier.rz+8,tier.height+6.3,tier.height+6.3,concrete,from,to,Math.max(8,Math.ceil((to-from)*128/(Math.PI*2))),offset);
  }
  const batterEyeDeck=mat(0x202020,1,THREE.DoubleSide);
  for(const [tier,rows] of [[tiers[0],8],[tiers[1],14]]){
    ribbon(tier.rx,tier.rz,tier.rx+rows*.66,tier.rz+rows*.71,
      tier.height+.72,tier.height+rows*.72+.72,batterEyeDeck,
      169*Math.PI/180,191*Math.PI/180,16,angle=>tierHeightOffset(tier.id,angle));
  }
  // The L3 seating projects over the L2 bowl. Its parapet and open black rail
  // sit several metres ahead of the third-row eye position, as seen in the
  // supplied 311-section reference view.
  const l3From=-92*Math.PI/180,l3To=92*Math.PI/180;
  const l3Offset=angle=>tierHeightOffset('L3',angle);
  const balconyDeck=mat(0xd9d8d0,1,THREE.DoubleSide);
  ribbon(70.8,92.8,75,97,18.85,18.85,balconyDeck,l3From,l3To,56,l3Offset);
  ribbon(70.8,92.8,70.8,92.8,17.9,18.9,balconyDeck,l3From,l3To,56,l3Offset);
  arcRail(70.65,92.65,19.25,railMaterial,l3From,l3To,'L3');
  arcRail(70.65,92.65,20.08,railMaterial,l3From,l3To,'L3');
  const balconyPostCount=57;
  const balconyPosts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.047,.047,1.24,5),railMaterial,balconyPostCount);
  const balconyPost=new THREE.Object3D();
  for(let j=0;j<balconyPostCount;j++){
    const angle=l3From+(l3To-l3From)*j/(balconyPostCount-1);
    balconyPost.position.copy(ringPoint(angle,70.65,92.65,19.46+l3Offset(angle)));
    balconyPost.updateMatrix();balconyPosts.setMatrixAt(j,balconyPost.matrix);
  }
  balconyPosts.instanceMatrix.needsUpdate=true;balconyPosts.frustumCulled=false;scene.add(balconyPosts);
  // Two front balcony rows put the existing black/ivory chair model between
  // the third-row camera and the rail, instead of leaving a bare floor.
  const balconyChairMatrices=[[],[]],balconyChair=new THREE.Object3D();
  for(let row=0;row<2;row++){
    const rx=72.3+row*1.35,rz=94.3+row*1.35,y=19.2+row*.7;
    ribbon(rx-.25,rz-.25,rx+.48,rz+.48,y,y,balconyDeck,l3From,l3To,56,l3Offset);
    for(let j=0;j<640;j++){
      const angle=(j+.5)*Math.PI*2/640;
      if(!tierContainsAngle('L3',angle)||inAisleDeg('L3',angle*180/Math.PI))continue;
      balconyChair.position.copy(ringPoint(angle,rx,rz,y+l3Offset(angle)));
      balconyChair.rotation.y=angle;balconyChair.updateMatrix();
      balconyChairMatrices[((j*7+row*3)%11)<6?0:1].push(balconyChair.matrix.clone());
    }
  }
  balconyChairMatrices.forEach((matrices,palette)=>{
    for(const geometry of chairParts){
      const seats=new THREE.InstancedMesh(geometry,chairMaterials[palette],matrices.length);
      matrices.forEach((matrix,i)=>seats.setMatrixAt(i,matrix));
      seats.instanceMatrix.needsUpdate=true;seats.frustumCulled=false;scene.add(seats);
    }
  });
  const balconyPlaques=new THREE.InstancedMesh(chairPlaque,plaqueMaterial,balconyChairMatrices[0].length+balconyChairMatrices[1].length);
  [...balconyChairMatrices[0],...balconyChairMatrices[1]].forEach((matrix,i)=>balconyPlaques.setMatrixAt(i,matrix));
  balconyPlaques.instanceMatrix.needsUpdate=true;balconyPlaques.frustumCulled=false;scene.add(balconyPlaques);
  // Dark luxury-suite / press-box bands wrap the front of each upper deck, giving
  // the bowl the reference venue's stacked "white seats · dark glass band" profile
  // instead of one continuous bank of pale seats.
  const suiteWallMat=mat(0x262c31,.92,THREE.DoubleSide);
  const suiteGlassMat=new THREE.MeshStandardMaterial({color:0x586069,roughness:.32,metalness:.12,emissive:0x1b2126,emissiveIntensity:.55,side:THREE.DoubleSide});
  const suiteMullionMat=mat(0x1b2024,.8,THREE.DoubleSide);
  for(let t=1;t<tiers.length;t++){
    const tier=tiers[t];
    const arcs=tierArcs[tier.id].map(([from,to])=>[from*Math.PI/180,to*Math.PI/180]);
    const offset=angle=>tierHeightOffset(tier.id,angle);
    const R=tier.rx-.25,Rz=tier.rz-.25;
    const yTop=tier.height+.6,yBottom=Math.max(tiers[t-1].height+4.8,tier.height-7);
    const gBottom=yBottom+(yTop-yBottom)*.34,gTop=yBottom+(yTop-yBottom)*.76;
    for(const [from,to] of (tier.id==='L2'?splitAtScreenBays(arcs):arcs)){
      const segments=Math.max(12,Math.ceil((to-from)*140/(Math.PI*2)));
      ribbon(R,Rz,R,Rz,yBottom,yTop,suiteWallMat,from,to,segments,offset);                 // dark suite wall
      ribbon(R-.09,Rz-.09,R-.09,Rz-.09,gBottom,gTop,suiteGlassMat,from,to,segments,offset); // horizontal glass window band
      ribbon(R-.05,Rz-.05,R-.05,Rz-.05,gTop,gTop+.09,suiteMullionMat,from,to,segments,offset);    // window header
      ribbon(R-.05,Rz-.05,R-.05,Rz-.05,gBottom-.09,gBottom,suiteMullionMat,from,to,segments,offset); // window sill
    }
    // Evenly spaced vertical mullions break the glass band into suite bays.
    const bays=arcs.flatMap(([from,to])=>{const n=Math.max(6,Math.round((to-from)*64/(Math.PI*2)));return Array.from({length:n+1},(_,j)=>from+(to-from)*j/n);});
    const mullion=new THREE.InstancedMesh(new THREE.BoxGeometry(.12,gTop-gBottom,.1),suiteMullionMat,bays.length);
    const md=new THREE.Object3D();
    bays.forEach((a,j)=>{const p=ringPoint(a,R-.1,Rz-.1,(gBottom+gTop)/2+offset(a));md.position.copy(p);md.rotation.y=a;md.updateMatrix();mullion.setMatrixAt(j,md.matrix);});
    mullion.instanceMatrix.needsUpdate=true;mullion.frustumCulled=false;scene.add(mullion);
  }
  // Home-plate press boxes interrupt the otherwise continuous suite ring.
  const pressWall=new THREE.MeshBasicMaterial({color:0xd2d0c6,toneMapped:false});
  const pressWindow=new THREE.MeshBasicMaterial({color:0x30383b,toneMapped:false});
  box(35,6.2,1.1,pressWall,0,22.1,85);
  box(36,.35,2.1,railMaterial,0,25.4,85);
  box(36,.45,2.1,concrete,0,18.8,85);
  for(let i=0;i<12;i++)box(1.55,2.7,.08,pressWindow,(i-5.5)*2.65,22.2,84.38);
  const audience=new THREE.Group();scene.add(audience);
  const spectatorColors=[0x242c37,0xb83b42,0xd9d8ce,0x485d78];
  const spectatorBodies=spectatorColors.map(()=>[]),spectatorHeads=[];
  const animatedSpectators=spectatorColors.map(()=>[]);
  const spectatorDummy=new THREE.Object3D();
  const occupancy=[.72,.5,.34,.38,.2];
  for(let t=0;t<tiers.length;t++)for(let r=0;r<8;r++)for(let j=0;j<640;j++){
    if(((j*37+r*71+t*43)%101)/101>=occupancy[t])continue;
    const a=(j+.5)*Math.PI*2/640,tier=tiers[t];
    if(inAisleDeg(tier.id,a*180/Math.PI))continue; // keep spectators out of the aisles
    if(!tierContainsAngle(tier.id,a))continue;
    if((tier.id==='B1'||tier.id==='L2')&&Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))>=100*Math.PI/180)continue;
    const p=ringPoint(a,tier.rx+r*.66+.52,tier.rz+r*.71+.55,tier.height+tierSeatLift(tier.id)+tierHeightOffset(tier.id,a)+r*.72+.72);
    const colorIndex=(j*13+r*5+t*3)%spectatorColors.length;
    if((j+r*7+t*11)%9===0){animatedSpectators[colorIndex].push({p,a,phase:j*.37+r*.8+t});continue;}
    spectatorDummy.position.set(p.x,p.y+.75,p.z);spectatorDummy.rotation.y=a;spectatorDummy.updateMatrix();
    spectatorBodies[colorIndex].push(spectatorDummy.matrix.clone());
    spectatorDummy.position.y=p.y+1.25;spectatorDummy.updateMatrix();spectatorHeads.push(spectatorDummy.matrix.clone());
  }
  spectatorBodies.forEach((matrices,i)=>{
    const people=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.2,.55,6),mat(spectatorColors[i],.95),matrices.length);
    matrices.forEach((matrix,n)=>people.setMatrixAt(n,matrix));people.instanceMatrix.needsUpdate=true;people.frustumCulled=false;audience.add(people);
  });
  const heads=new THREE.InstancedMesh(new THREE.SphereGeometry(.135,6,4),mat(0xa98973,.9),spectatorHeads.length);
  spectatorHeads.forEach((matrix,n)=>heads.setMatrixAt(n,matrix));heads.instanceMatrix.needsUpdate=true;heads.frustumCulled=false;audience.add(heads);
  const animatedBodies=animatedSpectators.map((group,i)=>{
    const mesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.2,.55,6),mat(spectatorColors[i],.95),group.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;audience.add(mesh);return mesh;
  });
  const animatedCount=animatedSpectators.reduce((count,group)=>count+group.length,0);
  const animatedHeads=new THREE.InstancedMesh(new THREE.SphereGeometry(.135,6,4),mat(0xa98973,.9),animatedCount);
  const wavingArms=new THREE.InstancedMesh(new THREE.CylinderGeometry(.055,.07,.53,5),mat(0xb99275,.9),animatedCount);
  for(const mesh of [animatedHeads,wavingArms]){mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;audience.add(mesh);}
  const movingDummy=new THREE.Object3D();let lastAudienceUpdate=-1;
  function updateAudience(seconds){
    if(!audience.visible||seconds-lastAudienceUpdate<.085)return;
    lastAudienceUpdate=seconds;let headIndex=0;
    animatedSpectators.forEach((group,colorIndex)=>{
      group.forEach(({p,a,phase},index)=>{
        const bob=Math.sin(seconds*2.3+phase)*.045;
        movingDummy.rotation.set(0,a,0);movingDummy.position.set(p.x,p.y+.75+bob,p.z);movingDummy.updateMatrix();animatedBodies[colorIndex].setMatrixAt(index,movingDummy.matrix);
        movingDummy.position.y=p.y+1.25+bob;movingDummy.updateMatrix();animatedHeads.setMatrixAt(headIndex,movingDummy.matrix);
        movingDummy.position.set(p.x+Math.cos(a)*.23,p.y+1.11+bob,p.z-Math.sin(a)*.23);
        movingDummy.rotation.set(0,a,.55+Math.sin(seconds*2+phase)*.38);movingDummy.updateMatrix();wavingArms.setMatrixAt(headIndex,movingDummy.matrix);
        headIndex++;
      });
      animatedBodies[colorIndex].instanceMatrix.needsUpdate=true;
    });
    animatedHeads.instanceMatrix.needsUpdate=true;wavingArms.instanceMatrix.needsUpdate=true;
  }
  // Interior perimeter, dense space-frame roof truss, and curved off-white wall.
  // DoubleSide so the dome stays a solid opaque shell from the outside (no
  // seeing the field/scoreboard through it); a small polygon offset keeps it
  // behind the bright inner membrane when viewed from a seat.
  const roof=new THREE.MeshStandardMaterial({color:0x9aa3a7,roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1.2,polygonOffsetUnits:1.2});
  // Bright, evenly-lit translucent membrane read from below, like the reference
  // dome's roof — unlit so the underside stays luminous instead of shading dark.
  const roofInterior=new THREE.MeshBasicMaterial({color:0xd5dadd,side:THREE.BackSide,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-1.5});
  const outerWall=new THREE.MeshBasicMaterial({color:0xc9c7bf,side:THREE.DoubleSide,toneMapped:false});
  const roofRib=mat(0xdde3e5);
  const roofProfile=[
    [85,114,54],[80,109,56.5],[74,102,59],[66,93,61.5],[57,82,63.5],
    [47,69,65],[36,54,66.2],[24,36,67.1],[12,18,67.7],[0,0,68]
  ];
  const roofParts=[ribbon(83,110,85,114,0,54,outerWall)];
  for(let i=0;i<roofProfile.length-1;i++){
    const [rx0,rz0,y0]=roofProfile[i],[rx1,rz1,y1]=roofProfile[i+1];
    const shell=ribbon(rx0,rz0,rx1,rz1,y0,y1,roof);
    const innerShell=new THREE.Mesh(shell.geometry,roofInterior);scene.add(innerShell);
    roofParts.push(shell,innerShell);
  }
  for(let j=0;j<36;j++){
    const a=j*Math.PI*2/36;
    roofParts.push(...line([ringPoint(a,83,111,54).toArray(),ringPoint(a,65,92,61.5).toArray(),ringPoint(a,36,54,66.2).toArray(),[0,68,-7]],roofRib,.12));
  }
  for(const [rx,rz,y] of [[83,111,54],[72,100,59.5],[55,80,63.8]]){
    const path=[];for(let j=0;j<=100;j++)path.push(ringPoint(j*Math.PI*2/100,rx,rz,y).toArray());
    roofParts.push(...line(path,roofRib,.14));
  }
  const roofLatticeMaterial=new THREE.LineBasicMaterial({color:0xe6ecee,transparent:true,opacity:.9,depthWrite:false});
  const latticePoints=[];
  const roofVertex=(ring,angle)=>{
    const [rx,rz,y]=roofProfile[ring];return ringPoint(angle,rx,rz,y-.12);
  };
  const addLattice=(a,b)=>latticePoints.push(...a.toArray(),...b.toArray());
  for(let ring=0;ring<roofProfile.length-1;ring++)for(let j=0;j<72;j++){
    const a=j*Math.PI*2/72,b=(j+1)*Math.PI*2/72;
    addLattice(roofVertex(ring,a),roofVertex(ring,b));
    addLattice(roofVertex(ring,a),roofVertex(ring+1,a));
    if(ring<roofProfile.length-2)addLattice(roofVertex(ring,a),roofVertex(ring+1,b));
  }
  const latticeGeometry=new THREE.BufferGeometry();
  latticeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(latticePoints,3));
  const roofLattice=new THREE.LineSegments(latticeGeometry,roofLatticeMaterial);scene.add(roofLattice);
  // Outfield suite fascia band and architectural acoustic vents along the curved wall.
  ribbon(81.5,108.5,82.5,109.5,25,29.5,mat(0x1b2123,1,THREE.DoubleSide),Math.PI*0.62,Math.PI*1.38,48);
  const wallSeam=mat(0xa9aaa5),greenColumn=new THREE.MeshBasicMaterial({color:0x43a047,toneMapped:false});
  for(let deg=104;deg<=256;deg+=5){
    const a=deg*Math.PI/180,p=ringPoint(a,83.15,110.15,41.5);
    box(.045,25,.045,wallSeam,p.x,p.y,p.z);
  }
  for(let deg=112;deg<=248;deg+=9){
    const a=deg*Math.PI/180,p=ringPoint(a,82,108.7,22.5);
    box(.8,7,.8,greenColumn,p.x,p.y,p.z);
  }
  const fasciaMullion=new THREE.MeshBasicMaterial({color:0xd5d2c7});
  for(let deg=110;deg<=250;deg+=6.5){
    const a=deg*Math.PI/180,p=ringPoint(a,81.2,108.2,27.25);
    box(.42,4.5,.42,fasciaMullion,p.x,p.y,p.z);
  }
  const bluePost=new THREE.MeshBasicMaterial({color:0x3489c2,toneMapped:false});
  for(let deg=107;deg<=253;deg+=9){
    const a=deg*Math.PI/180,p=ringPoint(a,71.9,90.9,7.4);
    box(.72,3.2,.72,bluePost,p.x,p.y,p.z);
  }
  for(let i=0;i<=18;i++){
    const a=Math.PI*(0.64+i*0.72/18);
    const p=ringPoint(a,82,109,27.2);
    box(.45,4.6,.45,mat(0x283033),p.x,p.y,p.z);
  }
  for(const deg of [115,245]){
    const a=deg*Math.PI/180,p=ringPoint(a,83.2,110.2,40.5);
    const vent=new THREE.Group();vent.position.copy(p);vent.rotation.y=a;scene.add(vent);
    vent.add(new THREE.Mesh(new THREE.BoxGeometry(9.5,8.5,.6),mat(0x252c2e)));
    const braceMaterial=new THREE.MeshBasicMaterial({color:0x8c9897,toneMapped:false});
    for(const x of [-3,0,3])for(const slope of [-1,1]){
      const start=new THREE.Vector3(x-1.5,-3.9,.36),end=new THREE.Vector3(x+1.5,slope*3.9,.36);
      if(slope<0)start.y=3.9;
      const delta=end.clone().sub(start),brace=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,delta.length(),5),braceMaterial);
      brace.position.copy(start.add(end).multiplyScalar(.5));brace.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());vent.add(brace);
    }
  }
  const sectionMeshes=sections.map(section=>{
    const a=section.angle*Math.PI/180,h=section.halfAngle*Math.PI/180;
    const tier=section.tier;
    const material=new THREE.MeshBasicMaterial({color:section.tier.color,side:THREE.DoubleSide,transparent:true,opacity:.34,depthWrite:false});
    const object=ribbon(tier.rx-.3,tier.rz-.3,tier.rx+5.6,tier.rz+5.8,tier.height+5.5,tier.height+5.5,material,a-h,a+h,4,angle=>tierHeightOffset(tier.id,angle));
    object.userData.sectionId=section.id;object.visible=false;return object;
  });
  // The field origin is home plate; center-field distance is 122 m.
  // Shift the whole playing field + players a few metres toward centre field so
  // home plate sits further off the backstop seats (see diamond.position below).
  const diamond=new THREE.Group();diamond.position.z=-5;scene.add(diamond);currentParent=diamond;
  // Clay warning track and foul territory stop just before the lower-bowl wall.
  // The pad is centered on the bowl, compensating for the diamond group's offset.
  const warningTrack=mesh(new THREE.CircleGeometry(1,80),mat(0xa26644,1,THREE.DoubleSide),0,-.18,-2);
  warningTrack.scale.set(64,71,1);warningTrack.rotation.x=-Math.PI/2;
  const turfPad=mesh(new THREE.CircleGeometry(1,80),grass,0,-.13,-2);
  turfPad.scale.set(59,66,1);turfPad.rotation.x=-Math.PI/2;
  const edge=[];for(let i=-36;i<=36;i++){const a=i*Math.PI/144;const r=117-20*Math.abs(i)/36;edge.push([Math.sin(a)*r*.8,0,49-Math.cos(a)*r]);}
  const fieldShape=new THREE.Shape();fieldShape.moveTo(0,49);for(const p of edge)fieldShape.lineTo(p[0],p[2]);fieldShape.closePath();
  const field=mesh(new THREE.ShapeGeometry(fieldShape,64),grass,0,.03,0);
  // ShapeGeometry lies in XY; rotating it maps its local y to world z.
  field.rotation.x=Math.PI/2;
  const wallPadMat=mat(0x264a32);
  const eyePadMat=mat(0x171c1d);
  const wallTopMat=mat(0xd9c242);
  for(let i=0;i<edge.length-1;i++){
    const a=edge[i],b=edge[i+1];line([[a[0],.1,a[2]],[b[0],.1,b[2]]],metal,.13);
    const mid=[(a[0]+b[0])/2,1.45,(a[2]+b[2])/2],d=new THREE.Vector3(b[0]-a[0],0,b[2]-a[2]).length();
    const wall=box(d,2.8,.18,Math.abs(mid[0])<6?eyePadMat:wallPadMat,...mid);wall.rotation.y=-Math.atan2(b[2]-a[2],b[0]-a[0]);
    const capRail=box(d,.18,.22,wallTopMat,mid[0],2.95,mid[2]);capRail.rotation.y=wall.rotation.y;
  }
  const baseballMarkings=[];
  for(const side of [-1,1]){
    // Recessed dark dugout along 1st/3rd base foul territory (was a bright red box).
    const dugoutRoof=box(14,.5,2.6,mat(0x20252a),side*43,1.5,27);dugoutRoof.rotation.y=-side*Math.PI/4;
    const dugoutWell=box(13,1.5,2,mat(0x15191d),side*43,.75,27.3);dugoutWell.rotation.y=-side*Math.PI/4;
    baseballMarkings.push(dugoutRoof,dugoutWell);
  }
  const clayShape=new THREE.Shape();
  clayShape.moveTo(0,52);clayShape.lineTo(21,29.6);clayShape.lineTo(0,9);clayShape.lineTo(-21,29.6);clayShape.closePath();
  const clay=mesh(new THREE.ShapeGeometry(clayShape),mat(0xa26644,1,THREE.DoubleSide),0,.075,0);clay.rotation.x=Math.PI/2;baseballMarkings.push(clay);
  const grassShape=new THREE.Shape();
  grassShape.moveTo(0,44);grassShape.lineTo(14.2,29.6);grassShape.lineTo(0,15);grassShape.lineTo(-14.2,29.6);grassShape.closePath();
  const infield=mesh(new THREE.ShapeGeometry(grassShape),mat(0x5e9447,1,THREE.DoubleSide),0,.095,0);infield.rotation.x=Math.PI/2;baseballMarkings.push(infield);
  for(const [x,z] of [[0,49],[19.4,29.6],[0,10.2],[-19.4,29.6]]){const base=box(1.25,.08,1.25,white,x,.18,z);base.rotation.y=Math.PI/4;baseballMarkings.push(base);}
  const mound=mesh(new THREE.CylinderGeometry(3.2,3.5,.18,32),dirt,0,.14,30.6);baseballMarkings.push(mound);
  baseballMarkings.push(...line([[0,.16,49],[-55,.16,-20]],white,.055),...line([[0,.16,49],[55,.16,-20]],white,.055));
  for(const x of [-55,55])line([[x,0,-20],[x,18,-20]],mat(0xe8cb46),.17);
  // Unlit center board on the high rear wall and a separate lower batter's eye.
  box(26,18,1.2,mat(0x17191b,1,THREE.DoubleSide),0,19,-105);
  box(36,22,1.0,mat(0x05070d),0,43,-110);
  currentParent=scene; // back to venue space for the remaining fixtures
  // The auxiliary boards are built into two outfield buttresses. Their rear
  // volumes meet the perimeter wall while the front faces fill the L2 gaps.
  const pylonFront=new THREE.MeshBasicMaterial({color:0xc9c7bf,toneMapped:false});
  const pylonSide=new THREE.MeshBasicMaterial({color:0xbab8ae,toneMapped:false});
  for(const side of [-1,1]){
    const sideScreen=new THREE.Group();sideScreen.position.set(side*66,15,-48);sideScreen.rotation.y=-side*.35;sideScreen.scale.set(.65,.8,1);scene.add(sideScreen);
    const connector=new THREE.Mesh(new THREE.BoxGeometry(20,26,17),pylonSide);connector.position.set(0,4,-11.8);sideScreen.add(connector);
    const backing=new THREE.Mesh(new THREE.BoxGeometry(20,29,3),pylonFront);backing.position.set(0,5,-1.8);sideScreen.add(backing);
    if(side===-1){const reveal=new THREE.Mesh(new THREE.BoxGeometry(2.7,26,3.1),new THREE.MeshBasicMaterial({color:0x9cbcc4,toneMapped:false}));reveal.position.set(-side*10.8,4,-2.3);sideScreen.add(reveal);}
    const railing=new THREE.Mesh(new THREE.BoxGeometry(22,.17,.3),railMaterial);railing.position.set(0,-7.8,1.1);sideScreen.add(railing);
    const frame=new THREE.Mesh(new THREE.BoxGeometry(14,11.5,1),new THREE.MeshBasicMaterial({color:0x4b5155,toneMapped:false}));frame.position.z=.4;sideScreen.add(frame);
    const display=new THREE.Mesh(new THREE.PlaneGeometry(12.8,10.3),new THREE.MeshBasicMaterial({color:0x05070d,side:THREE.DoubleSide}));display.position.z=.93;sideScreen.add(display);
  }

  // An illustrative baseball scene. It has no relationship to a real fixture,
  // score or player identity and can be switched off without changing the venue.
  const baseball=new THREE.Group();baseball.position.z=-5;scene.add(baseball);
  const homeUniform=mat(0xb84434,.8),awayUniform=mat(0xe4e5de,.8),skin=mat(0xb68b69,.9),cap=mat(0x732b29,.8);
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
  // Cheerleader / 應援 stage in the lower bowl along the 1st-base side, echoing the
  // reference venue's red-canopied cheer platform in front of the lower seats.
  const cheerRed=mat(0xbb2b2f,.85),cheerRoof=mat(0x8f2024,.85);
  const cheer=new THREE.Group();cheer.position.set(46,0,16);cheer.rotation.y=-0.75;baseball.add(cheer);
  addTo(cheer,new THREE.BoxGeometry(11,2.4,6),cheerRed,0,1.2,0);
  addTo(cheer,new THREE.BoxGeometry(11.6,.5,6.6),cheerRoof,0,4.8,0);
  for(const x of [-5,5])for(const z of [-2.7,2.7])addTo(cheer,new THREE.BoxGeometry(.28,2.5,.28),cheerRoof,x,3.5,z);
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
    updateAudience(seconds);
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
    streets.visible=true;
    audience.visible=simulationMode!=='venue';
    const reveal=THREE.MathUtils.clamp((zoom-1.05)/1.15,0,1);
    roof.visible=reveal<.99;roof.transparent=reveal>.001;roof.opacity=(1-reveal)**2;roof.depthWrite=reveal<.001;
    roofInterior.visible=reveal<.99;roofInterior.transparent=reveal>.001;roofInterior.opacity=(1-reveal)**2;roofInterior.depthWrite=reveal<.001;
    outerWall.transparent=reveal>.001;outerWall.opacity=1-reveal*.9;outerWall.depthWrite=reveal<.001;
    roofRib.transparent=true;roofRib.opacity=reveal*.34;roofRib.depthWrite=false;
    roofLattice.visible=reveal>.05;roofLatticeMaterial.opacity=reveal*.28;
    for(const part of roofParts)part.visible=true;
    for(const part of sectionMeshes){part.visible=zoom<5.5;part.material.opacity=part.userData.sectionId===selectedId?.45:.2;}
    const focus=sections.find(section=>section.id===selectedId);
    const focusBlend=THREE.MathUtils.smoothstep(zoom,1.4,4);
    const target=new THREE.Vector3(0,19,-7);
    if(focus){const angle=focus.angle*Math.PI/180;target.lerp(ringPoint(angle,focus.tier.rx+3,focus.tier.rz+3,focus.tier.height+tierHeightOffset(focus.tier.id,angle)+4),focusBlend);}
    const elevation=THREE.MathUtils.clamp(.78+tilt-focusBlend*.15,.3,1.23);
    const distance=THREE.MathUtils.clamp(280/zoom,12,480);
    camera.up.set(0,1,0);
    camera.position.set(target.x+Math.sin(yaw)*Math.cos(elevation)*distance,target.y+Math.sin(elevation)*distance,target.z+Math.cos(yaw)*Math.cos(elevation)*distance);
    if(focus){
      const nearAngle=focus.angle*Math.PI/180+yaw;
      const near=new THREE.Vector3(target.x-Math.sin(nearAngle)*distance*.68,target.y+distance*.62+tilt*distance*.25,target.z-Math.cos(nearAngle)*distance*.68);
      camera.position.lerp(near,THREE.MathUtils.smoothstep(zoom,3.5,6));
    }
    camera.lookAt(target);camera.fov=58;camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  function renderSeat(position,target,yaw=0,pitch=0,zoom=1,hideAudience=false){
    streets.visible=false;
    audience.visible=simulationMode!=='venue'&&!hideAudience;
    roof.visible=true;roofInterior.visible=true;
    roof.transparent=false;roof.opacity=1;roof.depthWrite=true;
    roofInterior.transparent=false;roofInterior.opacity=1;roofInterior.depthWrite=true;
    outerWall.transparent=false;outerWall.opacity=1;outerWall.depthWrite=true;
    roofRib.transparent=false;roofRib.opacity=1;roofRib.depthWrite=true;
    roofLattice.visible=true;roofLatticeMaterial.opacity=.9;
    for(const part of roofParts)part.visible=true;
    for(const part of sectionMeshes)part.visible=false;
    camera.up.set(0,1,0);render(position,target,yaw,pitch,zoom);
  }
  function renderTopView(yaw=0,zoom=1){
    streets.visible=false;audience.visible=simulationMode!=='venue';
    roof.visible=false;roofInterior.visible=false;roofLattice.visible=false;
    for(const part of roofParts)part.visible=false;
    for(const part of sectionMeshes)part.visible=false;
    outerWall.transparent=false;outerWall.opacity=1;outerWall.depthWrite=true;
    camera.up.set(Math.sin(yaw),0,Math.cos(yaw));
    camera.position.set(0,THREE.MathUtils.clamp(200/zoom,28,420),-10);
    camera.lookAt(0,0,-10);camera.fov=60;camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  function renderOutfieldView(yaw=0,pitch=0,zoom=1){
    streets.visible=false;audience.visible=simulationMode!=='venue';
    roof.visible=true;roofInterior.visible=true;roofLattice.visible=true;
    roof.transparent=false;roof.opacity=1;roof.depthWrite=true;
    roofInterior.transparent=false;roofInterior.opacity=1;roofInterior.depthWrite=true;
    outerWall.transparent=false;outerWall.opacity=1;outerWall.depthWrite=true;
    roofRib.transparent=false;roofRib.opacity=1;roofRib.depthWrite=true;
    roofLatticeMaterial.opacity=.9;
    for(const part of roofParts)part.visible=true;
    for(const part of sectionMeshes)part.visible=false;
    camera.up.set(0,1,0);
    render({x:0,y:6,z:-72},{x:0,y:17,z:78},yaw,pitch,zoom);
  }
  function pickSection(x,y,width,height){
    raycaster.setFromCamera(new THREE.Vector2(x/width*2-1,-(y/height*2-1)),camera);
    return raycaster.intersectObjects(sectionMeshes,false)[0]?.object.userData.sectionId || null;
  }
  function resize(w,h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  return {renderOverview,renderSeat,renderTopView,renderOutfieldView,pickSection,resize,setSimulationMode,updateSimulation};
}
