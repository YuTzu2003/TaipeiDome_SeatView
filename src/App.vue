<script>
import { ref, reactive, computed, toRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { createVenue } from './venue-scene.js';
import { tierHeightOffset, bowlInset } from './venue-layout.js';
import WireframeObject from './components/canvasui/WireframeObject.vue';
import Glass from './components/canvasui/Glass.vue';
import Magnify from './components/canvasui/Magnify.vue';
import Ripple from './components/canvasui/Ripple.vue';
import ParticleSelect from './components/canvasui/ParticleSelect.vue';
import Glitch from './components/canvasui/Glitch.vue';
import SectionMap from './components/SectionMap.vue';
import domeOutline from './assets/dome-outline.svg';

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
  {tier:tiers[2],ids:range(301,317),from:100,to:-100},
  {tier:tiers[2],ids:range(19,34).map(id=>`S${id}`),from:-102,to:-258},
  {tier:tiers[3],ids:range(401,417),from:100,to:-100},
  {tier:tiers[4],ids:range(503,515),from:80,to:-80}
];
const sections=bands.flatMap(b=>b.ids.map((id,index)=>{
  const step=(b.to-b.from)/(b.ids.length-1),angle=b.from+index*step;
  // Keep the official thin white dividers, without inventing broad empty gaps.
  return {id:String(id),tier:b.tier,angle,halfAngle:Math.abs(step)*.485,
    side:Math.abs(angle)>96?'外野':angle>18?'一壘側':angle< -18?'三壘側':'本壘後方'};
}));
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const DEFAULT_OVERVIEW_VIEW={yaw:.5,pitch:-.46,zoom:1};

export default {
  components:{WireframeObject,Glass,Magnify,Ripple,ParticleSelect,Glitch,SectionMap},
  setup(){
    const frame=ref(null),mapCanvas=ref(null),venueCanvas=ref(null),rippleEffect=ref(null),transitioning=ref(false);
    const introVisible=ref(true),lensMode=ref('glass'),lensOpen=ref(false),lensSnapshot=ref(''),glitchBurst=ref(0),glitchVisible=ref(false);
    const sceneOptions=[{value:'venue',label:'空場模型',color:'#8bd3e6'},{value:'baseball',label:'棒球比賽',color:'#85df72'},{value:'concert',label:'演唱會',color:'#ed87d8'}];
    let introTimer,glitchTimer;
    // The WebGL buffer is blank once composited, so Glitch reads a 2D copy taken right after each render.
    const glitchFrame=document.createElement('canvas'),glitchCtx=glitchFrame.getContext('2d');
    function copyGlitchFrame(){
      const source=venueCanvas.value;
      if(glitchFrame.width!==source.width||glitchFrame.height!==source.height){glitchFrame.width=source.width;glitchFrame.height=source.height;}
      glitchCtx.drawImage(source,0,0);
    }
    const state=reactive({step:'overview',sceneMode:'baseball',viewPreset:'roof',sectionId:'',section:null,row:4,seat:6,seatPov:false,seatDetail:false,yaw:DEFAULT_OVERVIEW_VIEW.yaw,pitch:DEFAULT_OVERVIEW_VIEW.pitch,zoom:DEFAULT_OVERVIEW_VIEW.zoom,panX:0,panZ:0,camPanX:0,camPanY:0,seatHits:[]});
    const steps=[{id:'overview',label:'俯瞰場館'},{id:'map',label:'選擇區域'},{id:'seats',label:'查看座位'}];
    const selectedSection=computed(()=>sections.find(s=>s.id===state.sectionId)||null);
    const is3d=computed(()=>state.step==='overview'||(state.step==='seats'&&state.seatPov));
    const sceneBadge=computed(()=>({venue:'空場模型',baseball:'棒球比賽',concert:'演唱會'})[state.sceneMode]);
    const roofState=computed(()=>state.viewPreset==='first'?'??????':state.viewPreset==='third'?'??????':state.viewPreset==='top'?'球場俯瞰':state.viewPreset==='home'?'本壘後方':state.viewPreset==='outfield'?'外野看內野':state.zoom<1.1?'完整屋頂':state.zoom<2.2?'屋頂漸透':state.zoom<5?'透視場內':'近看座椅');
    const viewTag=computed(()=>state.step==='overview'?`${roofState.value} · ${sceneBadge.value}`:state.step==='map'?'官方分區對位':state.seatDetail?'黑白座椅模型':state.seatPov?`${state.sectionId} 區 · ${state.row} 排 / ${state.seat} 號`:`${state.sectionId} 區 · 座位視角`);
    let ctx,venue,observer,transitionTimer,finishTimer,animationFrame,lastFrame=0,lastRender=0;
    const cameraView={yaw:0,pitch:0,zoom:1};
    function size(){return {w:frame.value.clientWidth,h:frame.value.clientHeight};}
    function roundedRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
    function cameraForSeat(){
      const section=state.section,angle=section.angle*Math.PI/180;
      const rx=section.tier.rx+(state.row-1)*.66+.52,rz=section.tier.rz+(state.row-1)*.71+.55;
      const l3=section.tier.id==='L3',homeB1=section.tier.id==='B1'&&Math.abs(section.angle)<=14;
      const y=(homeB1 ? .35+(state.row+5)*.504 : section.tier.height+(state.row-1)*.72)+tierHeightOffset(section.tier.id,angle)+2.65+(l3 ? 0.9 : 0);
      const inset=bowlInset(angle,y);
      return {x:Math.sin(angle)*(rx-.45+(l3 ? 0.9 : 0))+(state.seat-6.5)*.53*Math.cos(angle)+inset.x,
        y,
        z:Math.cos(angle)*(rz-.45+(l3 ? 0.9 : 0))-7-(state.seat-6.5)*.53*Math.sin(angle)+inset.z};
    }
  function selectMapSection(section) {
    rippleEffect.value?.splash(120,50,1);
    state.sectionId=section.id;
    state.section=section;
    go('seats');
  }

  function drawSeats() {
    const {w,h}=size();ctx.fillStyle='#000000';ctx.fillRect(0,0,w,h);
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
          if(state.viewPreset==='top')venue.renderTopView(cameraView.zoom,state.panX,state.panZ,cameraView.yaw);
          else if(state.viewPreset==='home')venue.renderHomeView(cameraView.yaw,cameraView.pitch,cameraView.zoom);
          else if(['first','third'].includes(state.viewPreset))venue.renderBaselineView(state.viewPreset==='first'?1:-1,cameraView.yaw,cameraView.pitch,cameraView.zoom);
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
        if(glitchVisible.value)copyGlitchFrame();
      }else{
        const {w,h}=size();ctx.clearRect(0,0,w,h);
        if(state.section)drawSeats();
      }
    }
    function resize(){if(!frame.value)return;const {w,h}=size(),dpr=Math.min(devicePixelRatio||1,2);mapCanvas.value.width=Math.round(w*dpr);mapCanvas.value.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);venue.resize(w,h);draw();}
    function snapCamera(){state.camPanX=0;state.camPanY=0;venue?.setPan(0,0);cameraView.yaw=state.yaw;cameraView.pitch=state.pitch;cameraView.zoom=state.zoom;}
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
      lensOpen.value=false;
      if(dest==='seats')state.section=selectedSection.value;
      if(dest===state.step)return;
      if(dest!=='seats'){
        const url=new URL(window.location.href);
        url.searchParams.delete('floor');url.searchParams.delete('seat');
        window.history.replaceState(null,'',url);
      }
      clearTimeout(transitionTimer);clearTimeout(finishTimer);transitioning.value=false;
      requestAnimationFrame(()=>{transitioning.value=true;});
      transitionTimer=setTimeout(()=>{state.step=dest;state.seatPov=false;state.seatDetail=false;const view=dest==='overview'&&state.viewPreset==='roof'?DEFAULT_OVERVIEW_VIEW:{yaw:0,pitch:0,zoom:1};state.yaw=view.yaw;state.pitch=view.pitch;state.zoom=view.zoom;snapCamera();nextTick(draw);},260);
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
    function resetView(){if(state.step==='seats')backToGrid();else{state.viewPreset='roof';state.yaw=DEFAULT_OVERVIEW_VIEW.yaw;state.pitch=DEFAULT_OVERVIEW_VIEW.pitch;state.zoom=DEFAULT_OVERVIEW_VIEW.zoom;state.panX=0;state.panZ=0;snapCamera();draw();}}
    function selectViewPreset(preset){state.viewPreset=preset;const view=preset==='roof'?DEFAULT_OVERVIEW_VIEW:{yaw:0,pitch:0,zoom:1};state.yaw=view.yaw;state.pitch=view.pitch;state.zoom=view.zoom;state.panX=0;state.panZ=0;snapCamera();draw();}
    function changeOverviewZoom(){
      if(state.viewPreset==='top'){cameraView.zoom=state.zoom;draw();}
      if(state.viewPreset==='roof'&&state.zoom>2.3&&!state.sectionId)state.sectionId='113';
    }
    function approachSection(){
      state.viewPreset='roof';
      if(!state.sectionId)state.sectionId='113';
      state.yaw=0;state.pitch=-.08;state.zoom=8;
    }
    function changeScene(){venue.setSimulationMode(state.sceneMode);venue.updateSimulation(performance.now()/1000);glitchVisible.value=true;draw();nextTick(()=>glitchBurst.value++);clearTimeout(glitchTimer);glitchTimer=setTimeout(()=>glitchVisible.value=false,1450);}
    function openLens(){if(!is3d.value)return;draw();lensSnapshot.value=venueCanvas.value.toDataURL('image/png');lensOpen.value=true;}
    watch(selectedSection,section=>{state.section=section;state.row=4;state.seat=6;nextTick(draw);});
    let down=null;
    function topWorldPerPixel(zoom){const {w,h}=size();return 1/(Math.min((w-32)/1200,(h-32)/1640)*zoom);}
    function pointerDown(event){if(event.button===1)event.preventDefault();down={button:event.button,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,moved:false};event.currentTarget.setPointerCapture(event.pointerId);}
    function pointerMove(event){
      if(!down||!is3d.value)return;
      const dx=event.clientX-down.lastX,dy=event.clientY-down.lastY;
      if(Math.abs(event.clientX-down.x)+Math.abs(event.clientY-down.y)>5)down.moved=true;
      const topView=state.step==='overview'&&state.viewPreset==='top';
      // 左鍵/右鍵拖曳=旋轉(俯瞰圖:左鍵平移、右鍵旋轉);中鍵拖曳=平移;左鍵輕點=選取
      if(down.moved){
        if(topView&&down.button!==2){
          const scale=topWorldPerPixel(state.zoom),c=Math.cos(cameraView.yaw),sn=Math.sin(cameraView.yaw);
          state.panX=clamp(state.panX-scale*(dx*c+dy*sn),-80,80);
          state.panZ=clamp(state.panZ-scale*(-dx*sn+dy*c),-95,95);
          draw();
        }else if(down.button===1){
          const h=venueCanvas.value.getBoundingClientRect().height||1;
          state.camPanX=clamp(state.camPanX+dx/h,-1.5,1.5);state.camPanY=clamp(state.camPanY+dy/h,-1.5,1.5);
          venue.setPan(state.camPanX,state.camPanY);draw();
        }else{
          state.yaw-=dx*.0045;
          if(!topView)state.pitch=clamp(state.pitch+dy*.0035,state.step==='overview'?-.46:-.35,state.step==='overview'?.34:.35);
        }
      }
      down.lastX=event.clientX;down.lastY=event.clientY;
    }
    function pointerUp(event){
      if(!down)return;const {moved,button}=down;down=null;if(moved||button!==0)return;
      const rect=event.currentTarget.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
      if(state.step==='overview'){
        const id=venue.pickSection(x,y,rect.width,rect.height);
        if(id){state.sectionId=id;draw();}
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
        const c=Math.cos(cameraView.yaw),sn=Math.sin(cameraView.yaw);
        state.panX=clamp(state.panX+scaleChange*(x*c+y*sn),-80,80);
        state.panZ=clamp(state.panZ+scaleChange*(-x*sn+y*c),-95,95);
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
      introTimer=setTimeout(()=>introVisible.value=false,1900);
      animationFrame=requestAnimationFrame(animate);
      for(const canvas of [mapCanvas.value,venueCanvas.value]){
        canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
        canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',()=>down=null);
        canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('auxclick',e=>e.preventDefault());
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
    onBeforeUnmount(()=>{observer?.disconnect();clearTimeout(transitionTimer);clearTimeout(finishTimer);clearTimeout(introTimer);clearTimeout(glitchTimer);cancelAnimationFrame(animationFrame);});
    return {steps,sections,frame,mapCanvas,venueCanvas,transitioning,selectedSection,is3d,sceneBadge,roofState,viewTag,selectMapSection,
      introVisible,lensMode,lensOpen,lensSnapshot,openLens,glitchBurst,glitchVisible,glitchFrame,sceneOptions,domeOutline,rippleEffect,
      step:toRef(state,'step'),sceneMode:toRef(state,'sceneMode'),viewPreset:toRef(state,'viewPreset'),sectionId:toRef(state,'sectionId'),row:toRef(state,'row'),seat:toRef(state,'seat'),seatPov:toRef(state,'seatPov'),seatDetail:toRef(state,'seatDetail'),zoom:toRef(state,'zoom'),go,showSeat,showChairDetail,backToGrid,resetView,selectViewPreset,changeScene,changeOverviewZoom,approachSection,draw};
  }
};
</script>

<template>
<div class="app-shell">
  <main id="top">
    <nav class="step-nav" aria-label="探索步驟"><button v-for="(item,index) in steps" :key="item.id" type="button" class="step" :class="{active:step===item.id}" :disabled="item.id==='seats'&&!selectedSection" :aria-current="step===item.id?'step':null" @click="go(item.id)"><span class="step-index">0{{index+1}}</span><span>{{item.label}}</span></button></nav>
    <section class="workspace" aria-label="座位視角探索工具">
      <div class="scene-column">
        <div ref="frame" class="scene-frame" role="region" aria-label="臺北大巨蛋場館全景" :class="{'is-transitioning':transitioning,'is-map':step==='map','is-glitching':glitchVisible && is3d}">
          <canvas ref="mapCanvas" :hidden="is3d || step==='map'" aria-label="可點選座位的平面圖"></canvas>
          <SectionMap v-if="step==='map'" :sections="sections" :selected-id="sectionId" @select="selectMapSection" />
          <canvas ref="venueCanvas" :hidden="!is3d" aria-label="可旋轉縮放並點選看台區域的 Three.js 場館模型"></canvas>
          <Glitch v-show="glitchVisible && is3d" class="scene-glitch" :media="glitchFrame" :burst-key="glitchBurst" trigger="manual" preset="corrupt" :duration="1.05" :intensity="1.15" :rgb-shift="9" :noise="0.4" :bars="0.55" :scanlines="0.3" />
          <div v-if="introVisible && step==='overview'" class="scene-intro" aria-hidden="true"><WireframeObject class="scene-intro-model" :src="domeOutline" line-color="#e6ff76" node-color="#e6ff76" :auto-rotate="true" :orbit="false" :scan="0.9" :float-intensity="0.4" /><div class="scene-intro-copy"><span>TAIPEI DOME / EXPLORER</span><strong>從場館走向你的座位</strong></div></div>
          <div class="scene-grain" aria-hidden="true"></div>
          <div v-if="step!=='map'" class="scene-mode-controls scene-mode-floating"><label id="scene-mode-label">模擬場景</label><button class="text-button" type="button" @click="resetView">重設視角</button><ParticleSelect class="scene-particle-select" aria-label="模擬場景" :items="sceneOptions" :model-value="sceneMode" :color="sceneOptions.find(item=>item.value===sceneMode)?.color" :speed="1.35" :swatches="true" @update:model-value="sceneMode=$event;changeScene()" /></div>
          <div class="scene-hud"><span>{{viewTag}}</span><span>{{is3d ? step==='overview'&&viewPreset==='top' ? '左/中鍵拖曳平移 · 右鍵旋轉 · 滾輪縮放' : '左/右鍵拖曳旋轉 · 中鍵平移 · 滾輪縮放' : step==='map' ? '點選色塊選區' : '點選位置查看視角'}}</span></div>
          <div v-if="step==='overview'" class="view-switch"><span>鏡頭距離</span><strong>{{roofState}}</strong></div>
          <div v-if="lensOpen && is3d" class="lens-dialog" role="dialog" aria-modal="true" aria-label="檢視目前場館視角"><div class="lens-dialog-toolbar"><strong>目前視角檢視</strong><div><button type="button" :class="{active:lensMode==='glass'}" @click="lensMode='glass'">玻璃透鏡</button><button type="button" :class="{active:lensMode==='magnify'}" @click="lensMode='magnify'">掃描放大</button><button type="button" @click="lensOpen=false">關閉</button></div></div><component :is="lensMode==='glass' ? 'Glass' : 'Magnify'" class="lens-dialog-effect" v-bind="{size:lensMode==='glass'?90:115,zoom:2,targets:'.lens-dialog-image',color:lensMode==='magnify' ? [0.9,1,0.46] : undefined}"><img class="lens-dialog-image" :src="lensSnapshot" alt="目前場館視角畫面"></component></div>
        </div>
      </div>
      <aside class="control-column">
        <Transition name="panel-slide" mode="out-in">
        <div v-if="step==='overview'" key="overview" class="panel active">
          <div class="panel-heading"><span class="panel-kicker">EXPLORE / 01</span><h2>巨蛋視角</h2><p>滾輪縮放可從外觀看到場內，點選看台區域可查看座位。</p></div>
          <div class="info-row"><span>場館</span><strong>臺北大巨蛋</strong></div><div class="info-row"><span>目前場景</span><strong>{{sceneBadge}}</strong></div>
          <button class="secondary-button lens-open-button" type="button" @click="openLens">檢視目前視角 · 玻璃／掃描</button>
          <div class="camera-presets" aria-label="場館視角"><button type="button" :class="{active:viewPreset==='roof'}" @click="selectViewPreset('roof')">屋頂透視</button><button type="button" :class="{active:viewPreset==='home'}" @click="selectViewPreset('home')">本壘後方</button><button type="button" :class="{active:viewPreset==='top'}" @click="selectViewPreset('top')">正上方俯瞰</button><button type="button" :class="{active:viewPreset==='outfield'}" @click="selectViewPreset('outfield')">外野看內野</button></div>
          <div class="zoom-control"><label for="overview-zoom">鏡頭距離 · {{roofState}}</label><input id="overview-zoom" type="range" min="0.55" :max="viewPreset==='top'?5.5:14" step="0.05" v-model.number="zoom" @input="changeOverviewZoom"><div><span>外觀</span><span>透視</span><span>座椅</span></div></div>
          <button class="secondary-button" type="button" @click="approachSection">{{selectedSection ? '靠近 '+selectedSection.id+' 區座椅' : '靠近本壘後方座椅'}}</button>
          <div v-if="selectedSection" class="tip"><span class="tip-icon">✳</span><p>已定位 {{selectedSection.id}} 區；可繼續縮放或進入平面圖。</p></div>
        </div>
        <div v-else-if="step==='map'" key="map" class="panel active"><div class="panel-heading"><span class="panel-kicker">SELECT / 02</span><h2>選一個看台區域</h2><p>點選看台區域後，會自動進入該區的座位視角。</p></div><div class="map-key"><span><i class="key-dot key-b1"></i> B1</span><span><i class="key-dot key-l2"></i> L2</span><span><i class="key-dot key-vip"></i> L3／VIP</span><span><i class="key-dot key-l4"></i> L4</span><span><i class="key-dot key-l5"></i> L5</span></div><div class="selected-card"><Ripple ref="rippleEffect" class="card-ripple" :amplitude="0.6" :shine="1" :wavelength="48" :speed="1" :refraction="24" :dispersion="0.08" trigger="none" /><span>{{selectedSection?'已選擇區域':'尚未選擇區域'}}</span><strong>{{selectedSection ? selectedSection.tier.id+' · '+selectedSection.id+' 區' : '點選左側平面圖'}}</strong><small v-if="selectedSection">{{selectedSection.tier.label+' · '+selectedSection.side}}</small></div><div class="map-scene-controls"><label>模擬場景</label><ParticleSelect class="scene-particle-select" aria-label="模擬場景" :items="sceneOptions" :model-value="sceneMode" :color="sceneOptions.find(item=>item.value===sceneMode)?.color" :speed="1.35" :swatches="true" @update:model-value="sceneMode=$event;changeScene()" /></div></div>
        <div v-else key="seats" class="panel active">
          <div class="panel-heading"><span class="panel-kicker">YOUR VIEW / 03</span><h2>{{selectedSection?.id}} 區的座位</h2><p>左側為座位位置示意圖。點選位置，3D 鏡頭會移到對應的估算眼位。</p></div>
          <div class="seat-summary"><div><span>區域</span><strong>{{selectedSection?.tier.id}} · {{selectedSection?.id}}</strong></div><div><span>排</span><strong>{{row}}</strong></div><div><span>號</span><strong>{{seat}}</strong></div></div>
          <div class="info-row"><span>觀看方向</span><strong>{{selectedSection?.side}}</strong></div>
          <div class="seat-controls"><label for="row-select">排</label><select id="row-select" v-model.number="row" @change="showSeat"><option v-for="n in 8" :key="n" :value="n">第 {{n}} 排</option></select><label for="seat-select">號</label><select id="seat-select" v-model.number="seat" @change="showSeat"><option v-for="n in 12" :key="n" :value="n">第 {{n}} 號</option></select></div>
          <button class="secondary-button" type="button" @click="showChairDetail">{{seatDetail ? '返回座位視角' : '查看座椅細節'}}</button>
          <button class="secondary-button" type="button" @click="backToGrid">返回這區的座位圖</button>
          <p class="accuracy-note">官方公開圖未提供各區逐排、逐號或座位數。此處提供 8 排、12 號的視角定位，並非官方票面座號。</p>
        </div>
      </Transition></aside>
    </section>
  </main>
</div>
</template>

\n
