/* color-box.js — 색 상자(채도 · 명도 상자 + 색조 막대). 꾸미기 · 책갈피의 색 고르기와 마이홈 · 디자인 창의 색 팝업이 같이 쓴다.
   앱 창은 «항상 위» 라 <input type="color"> 가 띄우는 별도 창은 뒤로 깔린다. 그래서 색은 앱 화면 안에서 고른다.
   createColorBox({ doc, hex, onPick, onDone, keepFocus }) → { sv, hue, set(hex) }
     doc: 그려 넣을 문서(디자인 창은 자식 창 문서) · onPick(hex): 끄는 동안 계속 · onDone(hex): 손을 뗐을 때 한 번
     keepFocus: 글자색처럼 글을 선택해 둔 채 고를 때 — 상자 · 막대를 눌러도 포커스와 선택을 안 뺏는다
   모양은 .wd-sv-* · .wd-hue-slider(본 화면 html · 디자인 창은 myhome-edit.js 의 스타일). 검사: checks/sim-color-box.js */
(function(){

const SV_W = 140, SV_H = 100;
const HUE_THUMB_W = 10;   // .wd-hue-slider 손잡이 폭

function hsvToHex(h,s,v){
  const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  let r=0,g=0,b=0;
  if(h<60){r=c;g=x;b=0;} else if(h<120){r=x;g=c;b=0;} else if(h<180){r=0;g=c;b=x;}
  else if(h<240){r=0;g=x;b=c;} else if(h<300){r=x;g=0;b=c;} else {r=c;g=0;b=x;}
  const R=Math.round((r+m)*255), G=Math.round((g+m)*255), B=Math.round((b+m)*255);
  return '#'+[R,G,B].map(n=>Math.max(0,Math.min(255,n)).toString(16).padStart(2,'0')).join('');
}
function hexToHsv(hex){
  hex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#ffffff';
  const r=parseInt(hex.slice(1,3),16)/255, g=parseInt(hex.slice(3,5),16)/255, b=parseInt(hex.slice(5,7),16)/255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
  let h=0;
  if(d!==0){
    if(max===r) h=60*(((g-b)/d)%6);
    else if(max===g) h=60*((b-r)/d+2);
    else h=60*((r-g)/d+4);
  }
  if(h<0) h+=360;
  const s=max===0?0:d/max, v=max;
  return {h,s,v};
}

function createColorBox(deps){
  const doc = deps.doc, onPick = deps.onPick, onDone = deps.onDone;
  let {h,s,v} = hexToHsv(deps.hex);
  const canvas=doc.createElement('canvas'); canvas.width=SV_W; canvas.height=SV_H; canvas.className='wd-sv-canvas';
  const cursor=doc.createElement('div'); cursor.className='wd-sv-cursor';
  const sv=doc.createElement('div'); sv.className='wd-sv-wrap'; sv.appendChild(canvas); sv.appendChild(cursor);
  const hue=doc.createElement('input'); hue.type='range'; hue.min=0; hue.max=360; hue.step=1; hue.className='wd-hue-slider'; hue.value=Math.round(h);

  function draw(){
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=hsvToHex(h,1,1); ctx.fillRect(0,0,SV_W,SV_H);
    const satGrad=ctx.createLinearGradient(0,0,SV_W,0);
    satGrad.addColorStop(0,'rgba(255,255,255,1)'); satGrad.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=satGrad; ctx.fillRect(0,0,SV_W,SV_H);
    const valGrad=ctx.createLinearGradient(0,0,0,SV_H);
    valGrad.addColorStop(0,'rgba(0,0,0,0)'); valGrad.addColorStop(1,'rgba(0,0,0,1)');
    ctx.fillStyle=valGrad; ctx.fillRect(0,0,SV_W,SV_H);
  }
  function moveCursor(){ cursor.style.left=(s*SV_W)+'px'; cursor.style.top=((1-v)*SV_H)+'px'; }
  function set(hex){
    ({h,s,v} = hexToHsv(hex));
    hue.value=Math.round(h); draw(); moveCursor();
  }
  draw(); moveCursor();

  let dragging=false;
  function pickFromEvent(e){
    const rect=canvas.getBoundingClientRect();
    const x=Math.max(0,Math.min(SV_W,e.clientX-rect.left));
    const y=Math.max(0,Math.min(SV_H,e.clientY-rect.top));
    s=x/SV_W; v=1-y/SV_H;
    moveCursor();
    onPick(hsvToHex(h,s,v));
  }
  canvas.addEventListener('pointerdown', e=>{ dragging=true; canvas.setPointerCapture(e.pointerId); pickFromEvent(e); });
  canvas.addEventListener('pointermove', e=>{ if(dragging) pickFromEvent(e); });
  canvas.addEventListener('pointerup', ()=>{ dragging=false; onDone(hsvToHex(h,s,v)); });
  hue.addEventListener('input', ()=>{ h=+hue.value; draw(); onPick(hsvToHex(h,s,v)); });
  hue.addEventListener('change', ()=>{ onDone(hsvToHex(h,s,v)); });
  if(deps.keepFocus){
    /* 막대의 기본 끌기는 포커스를 가져가고, 끄는 동안 크로미움이 글 선택까지 늘린다 — 기본 동작을 막고 직접 끈다(키보드는 그대로) */
    let hueDragging=false;
    const hueFromEvent=(e)=>{
      const rect=hue.getBoundingClientRect();
      const t=(e.clientX-rect.left-HUE_THUMB_W/2)/(rect.width-HUE_THUMB_W);
      h=Math.round(360*Math.max(0,Math.min(1,t)));
      hue.value=h; draw(); onPick(hsvToHex(h,s,v));
    };
    canvas.addEventListener('mousedown', e=>e.preventDefault());
    hue.addEventListener('mousedown', e=>e.preventDefault());
    hue.addEventListener('pointerdown', e=>{ hueDragging=true; hue.setPointerCapture(e.pointerId); hueFromEvent(e); });
    hue.addEventListener('pointermove', e=>{ if(hueDragging) hueFromEvent(e); });
    hue.addEventListener('pointerup', ()=>{ hueDragging=false; onDone(hsvToHex(h,s,v)); });
  }
  return { sv, hue, set };
}

const api = { createColorBox, hsvToHex, hexToHsv };
if(typeof window !== 'undefined') window.TwColorBox = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
