<script>
import { ref, reactive, computed, toRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { createVenue } from './venue-scene.js';
import { tierHeightOffset, bowlInset } from './venue-layout.js';

// Palette and section inventory follow the supplied Taipei Dome seating plan.
const colors = { b1:'#078bd0', l2:'#63a900', vip:'#e13f79', l4:'#f47716', l5:'#f47716', accent:'#e6ff76' };
const tiers = [
  {id:'B1',label:'下層看台',rx:65,rz:72,height:1,color:colors.b1},
  {id:'L2',label:'中層看台',rx:72,rz:91,height:12,color:colors.l2},
  {id:'L3',label:'VIP／L3 看台',rx:75,rz:97,height:18.5,color:colors.vip},
  {id:'L4',label:'上層看台',rx:78,rz:103,height:27.2,color:colors.l4},
  {id:'L5',label:'頂層看台',rx:82,rz:109,height:34,color:colors.l5}
];
const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>from+i);
const bands=[
  {tier:tiers[0],ids:range(102,124),from:100,to:-100},
  {tier:tiers[0],ids:range(131,146),from:-100,to:-260},
  {tier:tiers[1],ids:range(201,225),from:102,to:-102},
  {tier:tiers[1],ids:range(233,244),from:-102,to:-258},
  {tier:tiers[2],ids:range(301,317),from:92,to:-92},
  {tier:tiers[2],ids:range(19,34).map(id=>`S${id}`),from:-102,to:-258},
  {tier:tiers[3],ids:range(401,417),from:100,to:-100},
  {tier:tiers[4],ids:range(503,515),from:98,to:-98}
];
const sections=bands.flatMap(b=>b.ids.map((id,index)=>{
  const step=(b.to-b.from)/(b.ids.length-1),angle=b.from+index*step;
  // Keep the official thin white dividers, without inventing broad empty gaps.
  return {id:String(id),tier:b.tier,angle,halfAngle:Math.abs(step)*.485,
    side:Math.abs(angle)>96?'外野':angle>18?'一壘側':angle< -18?'三壘側':'本壘後方'};
}));
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export default {
  setup(){
    const frame=ref(null),mapCanvas=ref(null),venueCanvas=ref(null),transitioning=ref(false);
    const state=reactive({step:'overview',sceneMode:'baseball',viewPreset:'roof',sectionId:'',section:null,row:4,seat:6,seatPov:false,seatDetail:false,yaw:0,pitch:0,zoom:1,panX:0,panZ:0,mapShapes:[],seatHits:[]});
    const steps=[{id:'overview',label:'俯瞰場館'},{id:'map',label:'選擇區域'},{id:'seats',label:'查看座位'}];
    const selectedSection=computed(()=>sections.find(s=>s.id===state.sectionId)||null);
    const is3d=computed(()=>state.step==='overview'||(state.step==='seats'&&state.seatPov));
    const sceneTitle=computed(()=>({overview:'全場俯瞰透視',map:'互動平面座位圖',seats:'座位視角模擬'})[state.step]);
    const sceneBadge=computed(()=>({venue:'空場模型',baseball:'棒球比賽示意',concert:'演唱會示意'})[state.sceneMode]);
    const roofState=computed(()=>state.viewPreset==='top'?'球場俯瞰':state.viewPreset==='home'?'本壘後方':state.viewPreset==='outfield'?'外野看內野':state.zoom<1.1?'完整屋頂':state.zoom<2.2?'屋頂漸透':state.zoom<5?'透視場內':'近看座椅');
    const viewTag=computed(()=>state.step==='overview'?`${roofState.value} · ${sceneBadge.value}`:state.step==='map'?'官方分區對位':state.seatDetail?'黑白座椅模型':state.seatPov?`${state.sectionId} 區 · 樣本 ${state.row} 排 / ${state.seat} 格`:`${state.sectionId} 區 · 座位樣本格`);
    const sceneCaption=computed(()=>state.step==='overview'?(state.viewPreset==='top'?'正上方俯瞰：本壘在上、外野在下，左右看台分層環繞球場。':state.viewPreset==='home'?'從本壘後方高處看整座球場，對照兩側下層看台、界外區與外野螢幕。':state.viewPreset==='outfield'?'站在外野面向本壘，查看內野兩側與本壘後方的多層看台。':'從屋頂與周邊街道示意往內縮放；靠近後透視場內，再放大到看台座椅。'):state.step==='map'?'選擇官方分區，3D 模型將使用相同的區域定位。':state.seatDetail?'近看椅背、椅墊、扶手與空白號碼牌；此處沒有真實座號。':'視角依分區與樣本位置計算；逐席座號仍待實際座位表校準。');
    let ctx,venue,observer,transitionTimer,finishTimer,animationFrame,lastFrame=0,lastRender=0;
    const cameraView={yaw:0,pitch:0,zoom:1};
    function size(){return {w:frame.value.clientWidth,h:frame.value.clientHeight};}
    function polygon(points,fill,stroke,width=1){if(points.some(p=>!p))return;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
    function roundedRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
    function cameraForSeat(){
      const section=state.section,angle=section.angle*Math.PI/180;
      const rx=section.tier.rx+(state.row-1)*.66+.52,rz=section.tier.rz+(state.row-1)*.71+.55;
      const l3=section.tier.id==='L3';
      const y=section.tier.height+tierHeightOffset(section.tier.id,angle)+(state.row-1)*.72+2.65+(l3 ? 0.9 : 0);
      const inset=bowlInset(angle,y);
      return {x:Math.sin(angle)*(rx-.45+(l3 ? 0.9 : 0))+(state.seat-6.5)*.53*Math.cos(angle)+inset.x,
        y,
        z:Math.cos(angle)*(rz-.45+(l3 ? 0.9 : 0))-7-(state.seat-6.5)*.53*Math.sin(angle)+inset.z};
    }
  function drawMapLegacy() {
    const {w,h}=size();ctx.fillStyle='#111a21';ctx.fillRect(0,0,w,h);
    const cx=w/2,cy=h*.53,s=Math.min(w/200,h/180),rx=68*s,ry=52*s;
    ctx.save();ctx.translate(cx,cy);
    ctx.strokeStyle='rgba(192,216,217,.12)';ctx.lineWidth=1;
    for(let i=0;i<6;i++){ctx.beginPath();ctx.ellipse(0,0,rx*(.56+i*.12),ry*(.56+i*.12),0,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#284b36';ctx.beginPath();ctx.ellipse(0,0,rx*.54,ry*.54,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#b9b7a3';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,ry*.37);ctx.lineTo(-rx*.34,-ry*.11);ctx.moveTo(0,ry*.37);ctx.lineTo(rx*.34,-ry*.11);ctx.stroke();
    ctx.fillStyle='#a48c6d';ctx.beginPath();ctx.moveTo(0,ry*.37);ctx.lineTo(-rx*.15,ry*.07);ctx.lineTo(0,-ry*.16);ctx.lineTo(rx*.15,ry*.07);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#f1eee3';ctx.stroke();
    state.mapShapes=[];
    for(const section of sections){
      const tierIndex=tiers.indexOf(section.tier),inner=[.57,.70,.81,.91,1.02][tierIndex],outer=inner+.105;
      const center=(90-section.angle+360)%360*Math.PI/180,half=section.halfAngle*Math.PI/180;
      // Canvas ellipse uses zero at right; map angles use zero at bottom.
      const start=center-half,end=center+half;
      ctx.beginPath();ctx.ellipse(0,0,rx*outer,ry*outer,0,start,end);ctx.ellipse(0,0,rx*inner,ry*inner,0,end,start,true);ctx.closePath();
      ctx.fillStyle=section.id===state.sectionId?colors.accent:section.tier.color;ctx.globalAlpha=section.id===state.sectionId?1:.77;ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle='#111a21';ctx.lineWidth=2;ctx.stroke();
      state.mapShapes.push({section,inner,outer,start,end,cx,cy,rx,ry});
      if(section.id===state.sectionId || (w>650 && tierIndex<2)) {const a=center,mid=(inner+outer)/2,lx=Math.cos(a)*rx*mid,ly=Math.sin(a)*ry*mid;ctx.fillStyle=section.id===state.sectionId?'#111a21':'#e6eced';ctx.font=`700 ${section.id===state.sectionId?11:8}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(section.id,lx,ly);}
    }
    ctx.fillStyle='#f1eee3';ctx.font='700 11px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('本壘',0,ry*.48);
    ctx.fillStyle='#a5c5ae';ctx.fillText('中外野',0,-ry*.42);
    ctx.restore();
    ctx.fillStyle='#a4adb1';ctx.font='12px sans-serif';ctx.textAlign='left';ctx.fillText('依官方分區圖重建 · 點選區塊',18,25);
  }

  function mapHitLegacy(x,y) {
    for(const shape of state.mapShapes){const dx=(x-shape.cx)/shape.rx,dy=(y-shape.cy)/shape.ry;const radius=Math.sqrt(dx*dx+dy*dy);let a=(Math.atan2(dy,dx)+Math.PI*2)%(Math.PI*2);if(a<shape.start)a+=Math.PI*2;if(radius>=shape.inner&&radius<=shape.outer&&a>=shape.start&&a<=shape.end)return shape.section;}
    return null;
  }

  // Official-plan map: a home-plate-heavy outline rather than a generic oval.
  function drawMap() {
    const {w,h}=size();ctx.fillStyle='#fbfbf9';ctx.fillRect(0,0,w,h);
    const cx=w/2,cy=h*.51,s=Math.min(w/205,h/176),rx=70*s,ry=58*s;
    const planPoint=(a,r)=>{const homeWeight=Math.max(0,Math.sin(a));const width=.72+homeWeight*.28;return {x:Math.cos(a)*rx*r*width,y:Math.sin(a)*ry*r};};
    const bandPoints=(start,end,inner,outer,steps=10)=>{const points=[];for(let i=0;i<=steps;i++)points.push(planPoint(start+(end-start)*i/steps,outer));for(let i=steps;i>=0;i--)points.push(planPoint(start+(end-start)*i/steps,inner));return points;};
    const paint=(points,fill,stroke='#fff',width=2)=>{ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();};
    ctx.save();ctx.translate(cx,cy);
    const bowl=[];for(let i=0;i<=80;i++)bowl.push(planPoint(-Math.PI*.92+i*Math.PI*1.84/80,.56));paint(bowl,'#fff','#b9b9b6',1.1);
    ctx.strokeStyle='#b9b9b6';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(0,ry*.42);ctx.lineTo(-rx*.34,ry*.04);ctx.quadraticCurveTo(-rx*.25,-ry*.24,0,-ry*.34);ctx.quadraticCurveTo(rx*.25,-ry*.24,rx*.34,ry*.04);ctx.lineTo(0,ry*.42);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,ry*.31);ctx.lineTo(-rx*.12,ry*.1);ctx.lineTo(0,-ry*.07);ctx.lineTo(rx*.12,ry*.1);ctx.closePath();ctx.stroke();
    state.mapShapes=[];
    for(const section of sections){
      const tierIndex=tiers.indexOf(section.tier),inner=[.57,.70,.81,.91,1.02][tierIndex],outer=inner+.105;
      const center=(90-section.angle+360)%360*Math.PI/180,half=section.halfAngle*Math.PI/180;
      const points=bandPoints(center-half,center+half,inner,outer);paint(points,section.id===state.sectionId?colors.accent:section.tier.color,'#fff',1.65);
      state.mapShapes.push({section,points:points.map(p=>({x:p.x+cx,y:p.y+cy}))});
      if(section.id===state.sectionId || (w>650&&(tierIndex<2||section.id.startsWith('S')))){const p=planPoint(center,(inner+outer)/2);ctx.fillStyle=section.id===state.sectionId?'#121b1e':'#fff';ctx.font=`700 ${section.id===state.sectionId?11:8}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(section.id,p.x,p.y);}
    }
    ctx.fillStyle='#747474';ctx.font='700 13px sans-serif';ctx.textAlign='center';ctx.fillText('西（光復南路）',0,-ry*1.23);ctx.fillText('東（忠孝東路四段）',0,ry*1.27);ctx.restore();
    ctx.fillStyle='#5f696d';ctx.font='12px sans-serif';ctx.textAlign='left';ctx.fillText('依官方分區圖：僅顯示可選區域',18,25);
  }
  function mapHit(x,y) {
    const inside=(point,polygon)=>{let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;};
    return state.mapShapes.find(shape=>inside({x,y},shape.points))?.section||null;
  }

  function drawSeats() {
    const {w,h}=size();ctx.fillStyle='#111a21';ctx.fillRect(0,0,w,h);
    const pad=Math.max(22,Math.min(65,w*.08)),top=90;
    const gridW=w-pad*2,gridH=h-top-55,cellW=gridW/12,cellH=gridH/8;
    ctx.fillStyle='#a4adb1';ctx.font='12px sans-serif';ctx.textAlign='left';ctx.fillText(`${state.section.tier.id} · ${state.section.id} 區 / 估算座位格`,pad,28);
    roundedRect(w/2-Math.min(190,w*.25),45,Math.min(380,w*.5),20,4,'#354647');
    ctx.fillStyle=colors.accent;ctx.font='700 11px sans-serif';ctx.textAlign='center';ctx.fillText('球 場 中 心 方 向',w/2,59);
    state.seatHits=[];
    for(let row=1;row<=8;row++)for(let seat=1;seat<=12;seat++){
      const x=pad+(seat-1)*cellW+cellW*.15,y=top+(row-1)*cellH+cellH*.15,r=Math.min(cellW,cellH)*.7;
      const active=row===state.row&&seat===state.seat;
      roundedRect(x,y,cellW*.7,cellH*.7,Math.min(7,r*.2),active?colors.accent:'#38505a');
      ctx.fillStyle=active?'#192018':'#c2d2d4';ctx.font=`${active?'800':'600'} ${Math.max(10,Math.min(14,cellW*.24))}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(seat),x+cellW*.35,y+cellH*.35);
      state.seatHits.push({x,y,w:cellW*.7,h:cellH*.7,row,seat});
    }
    ctx.fillStyle='#9aabb0';ctx.font='12px sans-serif';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillText('第 1 排',pad,top-13);ctx.fillText('第 8 排',pad,top+gridH+17);
  }

    function draw(){
      if(!venue||!mapCanvas.value.width)return;
      if(is3d.value){
        if(state.step==='overview'){
          if(state.viewPreset==='top')venue.renderTopView(cameraView.zoom,state.panX,state.panZ);
          else if(state.viewPreset==='home')venue.renderHomeView(cameraView.yaw,cameraView.pitch,cameraView.zoom);
          else if(state.viewPreset==='outfield')venue.renderOutfieldView(cameraView.yaw,cameraView.pitch,cameraView.zoom);
          else venue.renderOverview(cameraView.yaw,cameraView.pitch,cameraView.zoom,state.sectionId);
        }
        else if(state.seatDetail){
          const seatPoint=cameraForSeat(),angle=state.section.angle*Math.PI/180;
          const rx=state.section.tier.rx+(state.row-1)*.66,rz=state.section.tier.rz+(state.row-1)*.71;
          const tangentLength=Math.hypot(rx*Math.cos(angle),rz*Math.sin(angle));
          const normalLength=Math.hypot(Math.sin(angle)/rx,Math.cos(angle)/rz);
          const tangentX=rx*Math.cos(angle)/tangentLength,tangentZ=-rz*Math.sin(angle)/tangentLength;
          const outwardX=(Math.sin(angle)/rx)/normalLength,outwardZ=(Math.cos(angle)/rz)/normalLength;
          const beside={x:seatPoint.x+tangentX*4+outwardX*.4,y:seatPoint.y+.8,z:seatPoint.z+tangentZ*4+outwardZ*.4};
          venue.renderSeat(beside,{x:seatPoint.x,y:seatPoint.y-.1,z:seatPoint.z},cameraView.yaw,cameraView.pitch,cameraView.zoom);
        }else venue.renderSeat(cameraForSeat(),{x:0,y:1,z:0},cameraView.yaw,cameraView.pitch,cameraView.zoom);
      }else{
        const {w,h}=size();ctx.clearRect(0,0,w,h);
        if(state.step==='map')drawMap();else if(state.section)drawSeats();
      }
    }
    function resize(){if(!frame.value)return;const {w,h}=size(),dpr=Math.min(devicePixelRatio||1,2);mapCanvas.value.width=Math.round(w*dpr);mapCanvas.value.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);venue.resize(w,h);draw();}
    function snapCamera(){cameraView.yaw=state.yaw;cameraView.pitch=state.pitch;cameraView.zoom=state.zoom;}
    function animate(now){
      animationFrame=requestAnimationFrame(animate);
      const elapsed=Math.min(now-lastFrame||16,50);lastFrame=now;
      if(!venue||!is3d.value||document.hidden)return;
      const blend=1-Math.exp(-elapsed/95);
      cameraView.yaw+=(state.yaw-cameraView.yaw)*blend;
      cameraView.pitch+=(state.pitch-cameraView.pitch)*blend;
      cameraView.zoom+=(state.zoom-cameraView.zoom)*blend;
      const moving=Math.abs(state.yaw-cameraView.yaw)>.0004||Math.abs(state.pitch-cameraView.pitch)>.0004||Math.abs(state.zoom-cameraView.zoom)>.002;
      if(now-lastRender<30||(!moving&&state.sceneMode==='venue'))return;
      if(state.sceneMode!=='venue')venue.updateSimulation(now/1000);
      draw();lastRender=now;
    }
    function go(dest){
      if(dest==='seats'&&!selectedSection.value)return;
      if(dest==='seats')state.section=selectedSection.value;
      if(dest===state.step)return;
      if(dest!=='seats'){
        const url=new URL(window.location.href);
        url.searchParams.delete('floor');url.searchParams.delete('seat');
        window.history.replaceState(null,'',url);
      }
      clearTimeout(transitionTimer);clearTimeout(finishTimer);transitioning.value=false;
      requestAnimationFrame(()=>{transitioning.value=true;});
      transitionTimer=setTimeout(()=>{state.step=dest;state.seatPov=false;state.seatDetail=false;state.yaw=0;state.pitch=0;state.zoom=1;snapCamera();nextTick(draw);},260);
      finishTimer=setTimeout(()=>{transitioning.value=false;},720);
    }
    function showSeat(){
      state.seatPov=true;state.seatDetail=false;state.yaw=0;state.pitch=state.section?.tier.id==='L3' ? .06 : 0;state.zoom=1;
      if(state.section){
        const url=new URL(window.location.href);
        url.searchParams.set('floor',state.section.tier.id);
        url.searchParams.set('seat',`${state.section.tier.id}:${state.section.id}:${state.row}:${state.seat}`);
        window.history.replaceState(null,'',url);
      }
      snapCamera();nextTick(draw);
    }
    function showChairDetail(){state.seatPov=true;state.seatDetail=!state.seatDetail;state.yaw=0;state.pitch=0;state.zoom=1;snapCamera();nextTick(draw);}
    function backToGrid(){state.seatPov=false;state.seatDetail=false;state.yaw=0;state.pitch=0;state.zoom=1;snapCamera();nextTick(draw);}
    function resetView(){if(state.step==='seats')backToGrid();else{state.viewPreset='roof';state.yaw=0;state.pitch=0;state.zoom=1;state.panX=0;state.panZ=0;snapCamera();draw();}}
    function selectViewPreset(preset){state.viewPreset=preset;state.yaw=0;state.pitch=0;state.zoom=preset==='top'?1.18:1;state.panX=0;state.panZ=0;snapCamera();draw();}
    function changeOverviewZoom(){
      if(state.viewPreset==='top'){cameraView.zoom=state.zoom;draw();}
      if(state.viewPreset==='roof'&&state.zoom>2.3&&!state.sectionId)state.sectionId='113';
    }
    function approachSection(){
      state.viewPreset='roof';
      if(!state.sectionId)state.sectionId='113';
      state.yaw=0;state.pitch=-.08;state.zoom=8;
    }
    function changeScene(){venue.setSimulationMode(state.sceneMode);venue.updateSimulation(performance.now()/1000);draw();}
    watch(selectedSection,section=>{state.section=section;state.row=4;state.seat=6;nextTick(draw);});
    let down=null;
    function topWorldPerPixel(zoom){return 2*(155/zoom)*Math.tan(Math.PI/6)/(frame.value?.clientHeight||580);}
    function pointerDown(event){down={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,moved:false};event.currentTarget.setPointerCapture(event.pointerId);}
    function pointerMove(event){
      if(!down||!is3d.value)return;
      const dx=event.clientX-down.lastX,dy=event.clientY-down.lastY;
      if(Math.abs(event.clientX-down.x)+Math.abs(event.clientY-down.y)>5)down.moved=true;
      if(down.moved){
        if(state.step==='overview'&&state.viewPreset==='top'){
          const scale=topWorldPerPixel(state.zoom);
          state.panX=clamp(state.panX-dx*scale,-80,80);
          state.panZ=clamp(state.panZ+dy*scale,-95,95);
          draw();
        }else{
          state.yaw-=dx*.0045;
          state.pitch=clamp(state.pitch+dy*.0035,state.step==='overview'?-.34:-.35,state.step==='overview'?.34:.35);
        }
      }
      down.lastX=event.clientX;down.lastY=event.clientY;
    }
    function pointerUp(event){
      if(!down)return;const moved=down.moved;down=null;if(moved)return;
      const rect=event.currentTarget.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
      if(state.step==='overview'){
        const id=venue.pickSection(x,y,rect.width,rect.height);
        if(id){state.sectionId=id;draw();}
      }else if(state.step==='map'){
        const section=mapHit(x,y);if(section)state.sectionId=section.id;
      }else if(!state.seatPov){
        const hit=state.seatHits.find(s=>x>=s.x&&x<=s.x+s.w&&y>=s.y&&y<=s.y+s.h);
        if(hit){state.row=hit.row;state.seat=hit.seat;showSeat();}
      }
    }
    function wheel(event){
      if(!is3d.value)return;event.preventDefault();
      const overview=state.step==='overview';
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?event.currentTarget.clientHeight:1);
      const before=state.zoom;
      state.zoom=clamp(before*Math.exp(-clamp(delta,-240,240)*.0013),overview?.55:.65,overview&&state.viewPreset==='top'?5.5:overview?14:1.8);
      if(overview&&state.viewPreset==='top'){
        const rect=event.currentTarget.getBoundingClientRect();
        const x=event.clientX-rect.left-rect.width/2,y=event.clientY-rect.top-rect.height/2;
        const scaleChange=topWorldPerPixel(before)-topWorldPerPixel(state.zoom);
        state.panX=clamp(state.panX+x*scaleChange,-80,80);
        state.panZ=clamp(state.panZ-y*scaleChange,-95,95);
        cameraView.zoom=state.zoom;
        draw();
      }
      if(overview&&state.viewPreset==='roof'&&state.zoom>2.3&&!state.sectionId){
        const rect=venueCanvas.value.getBoundingClientRect();
        state.sectionId=venue.pickSection(event.clientX-rect.left,event.clientY-rect.top,rect.width,rect.height)||'113';
      }
      if(!overview)draw();
    }
    onMounted(()=>{
      ctx=mapCanvas.value.getContext('2d');venue=createVenue(venueCanvas.value,tiers,sections);
      venue.setSimulationMode(state.sceneMode);venue.updateSimulation(performance.now()/1000);
      observer=new ResizeObserver(resize);observer.observe(frame.value);resize();
      animationFrame=requestAnimationFrame(animate);
      for(const canvas of [mapCanvas.value,venueCanvas.value]){
        canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
        canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',()=>down=null);
        canvas.addEventListener('wheel',wheel,{passive:false});
      }
      const params=new URLSearchParams(window.location.search);
      if(['top','home','outfield'].includes(params.get('view')))selectViewPreset(params.get('view'));
      const seatMatch=/^([A-Z0-9]+):(\d+):(\d+):(\d+)$/.exec(params.get('seat')||'');
      if(seatMatch){
        const [,floor,id,rowText,seatText]=seatMatch;
        const section=sections.find(item=>item.id===id&&item.tier.id===floor);
        const row=Number(rowText),seat=Number(seatText);
        if(section&&params.get('floor')===floor&&row>=1&&row<=8&&seat>=1&&seat<=12){
          state.sectionId=id;state.section=section;state.step='seats';
          nextTick(()=>{state.row=row;state.seat=seat;showSeat();});
        }
      }
    });
    onBeforeUnmount(()=>{observer?.disconnect();clearTimeout(transitionTimer);clearTimeout(finishTimer);cancelAnimationFrame(animationFrame);});
    return {steps,sections,frame,mapCanvas,venueCanvas,transitioning,selectedSection,is3d,sceneTitle,sceneBadge,roofState,viewTag,sceneCaption,
      step:toRef(state,'step'),sceneMode:toRef(state,'sceneMode'),viewPreset:toRef(state,'viewPreset'),sectionId:toRef(state,'sectionId'),row:toRef(state,'row'),seat:toRef(state,'seat'),seatPov:toRef(state,'seatPov'),seatDetail:toRef(state,'seatDetail'),zoom:toRef(state,'zoom'),go,showSeat,showChairDetail,backToGrid,resetView,selectViewPreset,changeScene,changeOverviewZoom,approachSection,draw};
  }
};
</script>

<template>
<div class="app-shell">
  <header class="site-header"><a class="brand" href="#top"><span class="brand-mark" aria-hidden="true"></span><span>DOME<span class="brand-light">VIEW</span></span></a><span class="header-caption">TAIPEI DOME · VENUE VIEW</span><span class="header-note">Vue × Three.js 場館模型</span></header>
  <main id="top">
    <section class="intro"><div><p class="eyebrow">從空中俯瞰，再坐進看台</p><h1>先看全場，<br><span>再找到你的視角。</span></h1></div><p class="intro-copy">俯瞰大巨蛋全貌，透過屋頂觀察場內看台；選擇官方分區，再查看該區的估算座位視角。</p></section>
    <nav class="step-nav" aria-label="探索步驟"><button v-for="(item,index) in steps" :key="item.id" type="button" class="step" :class="{active:step===item.id}" :disabled="item.id==='seats'&&!selectedSection" :aria-current="step===item.id?'step':null" @click="go(item.id)"><span class="step-index">0{{index+1}}</span><span>{{item.label}}</span></button></nav>
    <section class="workspace" aria-label="座位視角探索工具">
      <div class="scene-column">
        <div class="scene-toolbar"><div><span class="live-mark"></span><span>{{sceneTitle}}</span></div><div class="scene-mode-controls"><span id="scene-position">{{selectedSection ? selectedSection.tier.id+' · '+selectedSection.id+' 區' : '臺北大巨蛋 · 固定球場配置'}}</span><label for="scene-mode">模擬場景</label><select id="scene-mode" v-model="sceneMode" @change="changeScene"><option value="venue">空場模型</option><option value="baseball">棒球比賽示意</option><option value="concert">演唱會示意</option></select></div></div>
        <div ref="frame" class="scene-frame" :class="{'is-transitioning':transitioning}">
          <canvas ref="mapCanvas" :hidden="is3d" aria-label="可點選區域與估算座位的平面圖"></canvas>
          <canvas ref="venueCanvas" :hidden="!is3d" aria-label="可旋轉縮放並點選看台區域的 Three.js 場館模型"></canvas>
          <div class="scene-grain" aria-hidden="true"></div>
          <div class="scene-hud"><span>{{viewTag}}</span><span>{{is3d ? step==='overview'&&viewPreset==='top' ? '拖曳平移 · 指向縮放' : '拖曳旋轉 · 滾輪縮放' : step==='map' ? '點選色塊選區' : '點選位置查看視角'}}</span></div>
          <div v-if="step==='overview'" class="view-switch"><span>鏡頭距離</span><strong>{{roofState}}</strong></div>
        </div>
        <div class="scene-bottom"><p>{{sceneCaption}}</p><div class="scene-actions"><button v-if="step!=='map'" class="text-button" type="button" @click="resetView">{{step==='seats'?'返回座位圖':'重設視角'}}</button><button v-if="step!=='seats'" class="primary-button" type="button" :disabled="step==='map'&&!selectedSection" @click="go(step==='overview'?'map':'seats')">{{step==='overview'?'查看平面座位圖':'查看區域座位'}} ↗</button></div></div>
      </div>
      <aside class="control-column"><Transition name="panel-slide" mode="out-in">
        <div v-if="step==='overview'" key="overview" class="panel active">
          <div class="panel-heading"><span class="panel-kicker">EXPLORE / 01</span><h2>從屋頂走進看台</h2><p>先看完整屋頂與周邊街景示意，向內縮放時屋頂逐漸透視。點選看台後可一路靠近座椅；棒球和演唱會模式都有會動的模擬觀眾。</p></div>
          <div class="info-row"><span>場館</span><strong>臺北大巨蛋</strong></div><div class="info-row"><span>目前場景</span><strong>{{sceneBadge}}</strong></div>
          <div class="camera-presets" aria-label="場館視角"><button type="button" :class="{active:viewPreset==='roof'}" @click="selectViewPreset('roof')">屋頂透視</button><button type="button" :class="{active:viewPreset==='home'}" @click="selectViewPreset('home')">本壘後方</button><button type="button" :class="{active:viewPreset==='top'}" @click="selectViewPreset('top')">正上方俯瞰</button><button type="button" :class="{active:viewPreset==='outfield'}" @click="selectViewPreset('outfield')">外野看內野</button></div>
          <div class="zoom-control"><label for="overview-zoom">鏡頭距離 · {{roofState}}</label><input id="overview-zoom" type="range" min="0.55" :max="viewPreset==='top'?5.5:14" step="0.05" v-model.number="zoom" @input="changeOverviewZoom"><div><span>外觀</span><span>透視</span><span>座椅</span></div></div>
          <button class="secondary-button" type="button" @click="approachSection">{{selectedSection ? '靠近 '+selectedSection.id+' 區座椅' : '靠近本壘後方座椅'}}</button>
          <div class="tip"><span class="tip-icon">✳</span><p>{{selectedSection ? '已定位 '+selectedSection.id+' 區；可繼續縮放或進入平面圖。' : '點選 3D 看台可選區，也能進入平面圖查看完整分區。'}}</p></div>
          <button class="panel-button" type="button" @click="go('map')">進入平面座位圖 <span>↗</span></button>
        </div>
        <div v-else-if="step==='map'" key="map" class="panel active"><div class="panel-heading"><span class="panel-kicker">SELECT / 02</span><h2>選一個看台區域</h2><p>分區編號與層級依營運方平面圖重建。3D 高亮區和平面圖使用同一份位置資料。</p></div><div class="map-key"><span><i class="key-dot key-b1"></i> B1</span><span><i class="key-dot key-l2"></i> L2</span><span><i class="key-dot key-vip"></i> L3／VIP</span><span><i class="key-dot key-l4"></i> L4</span><span><i class="key-dot key-l5"></i> L5</span></div><div class="selected-card"><span>{{selectedSection?'已選擇區域':'尚未選擇區域'}}</span><strong>{{selectedSection ? selectedSection.tier.id+' · '+selectedSection.id+' 區' : '點選左側平面圖'}}</strong><small>{{selectedSection ? selectedSection.tier.label+' · '+selectedSection.side : '也可以使用下方的區域清單'}}</small></div><label class="field-label" for="section-select">快速選區</label><select id="section-select" v-model="sectionId"><option value="">選擇看台區域</option><option v-for="section in sections" :key="section.id" :value="section.id">{{section.tier.id}} · {{section.id}} 區（{{section.side}}）</option></select><button class="panel-button" type="button" :disabled="!selectedSection" @click="go('seats')">查看這區的座位 <span>↗</span></button></div>
        <div v-else key="seats" class="panel active">
          <div class="panel-heading"><span class="panel-kicker">YOUR VIEW / 03</span><h2>{{selectedSection?.id}} 區的座位</h2><p>左側是位置樣本格，不代表官方逐席座位數。點選樣本，3D 鏡頭會移到對應的估算眼位。</p></div>
          <div class="seat-summary"><div><span>區域</span><strong>{{selectedSection?.tier.id}} · {{selectedSection?.id}}</strong></div><div><span>樣本排</span><strong>{{row}}</strong></div><div><span>樣本位置</span><strong>{{seat}}</strong></div></div>
          <div class="info-row"><span>觀看方向</span><strong>{{selectedSection?.side}}</strong></div>
          <div class="seat-controls"><label for="row-select">樣本排</label><select id="row-select" v-model.number="row" @change="showSeat"><option v-for="n in 8" :key="n" :value="n">第 {{n}} 排</option></select><label for="seat-select">樣本位置</label><select id="seat-select" v-model.number="seat" @change="showSeat"><option v-for="n in 12" :key="n" :value="n">第 {{n}} 格</option></select></div>
          <button class="secondary-button" type="button" @click="showChairDetail">{{seatDetail ? '返回座位視角' : '查看座椅細節'}}</button>
          <button class="secondary-button" type="button" @click="backToGrid">返回這區的座位圖</button>
          <button class="panel-button" type="button" @click="go('map')">更換看台區域 <span>↗</span></button>
          <p class="accuracy-note">官方公開圖未提供各區逐排、逐號或座位數。這裡的 8 × 12 格只用來取樣視角，不能當作票面座號。</p>
        </div>
      </Transition></aside>
    </section>
    <section class="footnote"><span>MODEL & SOURCES</span><p>分區取自<a href="https://www.farglorydome.com.tw/park-detail/map/" target="_blank" rel="noopener">遠雄巨蛋座位圖</a>；場館與中外野比例依<a href="https://dome.gov.taipei/News_Content.aspx?n=809D227A1A9DB744&s=8CB6D52021B92DBE&sms=72544237BBE4C5F6" target="_blank" rel="noopener">臺北市政府公布的尺寸</a>定標。棒球與演唱會場景、比分和舞台均為示意，並非實際活動配置。逐席座標和實際排號未公開。</p></section>
  </main><footer><span>© 2026 DOMEVIEW</span><span>臺北大巨蛋非官方互動模擬</span></footer>
</div>
</template>
