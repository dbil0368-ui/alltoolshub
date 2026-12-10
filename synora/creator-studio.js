(() => {
  const canvas = document.getElementById('designCanvas');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const items = [];
  let selected = null;
  let drag = null;
  let background = $('backgroundColor').value;
  const status = message => $('status').textContent = message;

  function draw() {
    ctx.fillStyle = background;
    ctx.fillRect(0,0,canvas.width,canvas.height);
    for (const item of items) {
      ctx.save();
      if (item.type === 'text') {
        ctx.fillStyle = item.color;
        ctx.font = '700 ' + item.size + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = item.text.split('\n').slice(0,4);
        const lineHeight = item.size * 1.2;
        lines.forEach((line,i) => ctx.fillText(line, item.x, item.y + (i-(lines.length-1)/2)*lineHeight, 900));
        if (selected === item) { ctx.strokeStyle='#c4a7ff'; ctx.lineWidth=3; ctx.strokeRect(item.x-460,item.y-item.size*1.5,920,item.size*lines.length*1.5); }
      } else if (item.type === 'shape') {
        ctx.fillStyle=item.color; ctx.strokeStyle=item.color; ctx.lineWidth=12;
        if(item.shape==='circle'){ctx.beginPath();ctx.arc(item.x,item.y,Math.max(35,item.size),0,Math.PI*2);ctx.fill();}
        else if(item.shape==='line'){ctx.beginPath();ctx.moveTo(item.x-180,item.y);ctx.lineTo(item.x+180,item.y);ctx.stroke();}
        else {const w=item.size*4,h=item.size*1.8,r=28;ctx.beginPath();ctx.roundRect(item.x-w/2,item.y-h/2,w,h,r);ctx.fill();}
      } else if (item.type === 'image' && item.image.complete) {
        const ratio=Math.min(620/item.image.width,620/item.image.height);
        const w=item.image.width*ratio,h=item.image.height*ratio;
        ctx.drawImage(item.image,item.x-w/2,item.y-h/2,w,h);
        if(selected===item){ctx.strokeStyle='#c4a7ff';ctx.lineWidth=5;ctx.strokeRect(item.x-w/2,item.y-h/2,w,h);}
      }
      ctx.restore();
    }
  }
  function add(item){items.push(item);selected=item;draw();status('Added to canvas. Drag it to reposition.');}
  $('addText').addEventListener('click',()=>{
    const text=$('textInput').value.trim();
    if(!text){status('Write some text first.');return;}
    add({type:'text',text,x:540,y:540,color:$('textColor').value,size:Number($('fontSize').value)});
  });
  $('addShape').addEventListener('click',()=>add({type:'shape',shape:$('shapeType').value,x:540,y:540,color:$('shapeColor').value,size:100}));
  $('backgroundColor').addEventListener('input',e=>{background=e.target.value;draw();});
  $('clearDesign').addEventListener('click',()=>{items.length=0;selected=null;background=$('backgroundColor').value;draw();status('Canvas cleared.');});
  $('imageInput').addEventListener('change',e=>{
    const file=e.target.files&&e.target.files[0];if(!file)return;
    if(file.size>8*1024*1024){status('Choose an image smaller than 8 MB.');e.target.value='';return;}
    const url=URL.createObjectURL(file);const img=new Image();
    img.onload=()=>{add({type:'image',image:img,x:540,y:540});URL.revokeObjectURL(url);};
    img.onerror=()=>{status('Could not open that image.');URL.revokeObjectURL(url);};
    img.src=url;e.target.value='';
  });
  $('downloadDesign').addEventListener('click',()=>{
    const name=($('designTitle').value.trim()||'synora-design').replace(/[^a-z0-9-_]+/gi,'-').slice(0,50);
    const link=document.createElement('a');link.download=name+'.png';link.href=canvas.toDataURL('image/png');link.click();
    status('PNG export started. Check your device downloads.');
  });
  function point(event){const rect=canvas.getBoundingClientRect();return{x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};}
  canvas.addEventListener('pointerdown',event=>{
    const p=point(event);
    for(let i=items.length-1;i>=0;i--){const item=items[i];const hit=Math.hypot(item.x-p.x,item.y-p.y)<(item.type==='shape'?180:260);if(hit){selected=item;drag={item,dx:p.x-item.x,dy:p.y-item.y};canvas.setPointerCapture(event.pointerId);draw();return;}}
    selected=null;draw();
  });
  canvas.addEventListener('pointermove',event=>{if(!drag)return;const p=point(event);drag.item.x=p.x-drag.dx;drag.item.y=p.y-drag.dy;draw();});
  canvas.addEventListener('pointerup',()=>drag=null);
  canvas.addEventListener('pointercancel',()=>drag=null);
  draw();
})();