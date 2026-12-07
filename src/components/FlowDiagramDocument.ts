import { createHistory } from '../flow/flowDiagramHistory';
import { dimensions, selectedIndexes, alignNodes, distributeNodes, translateNodes, cloneSelection } from '../flow/flowDiagramOperations';

export const FLOW_DIAGRAM_HTML = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><title>Nexus Flow</title>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff;color:#111827;font:14px system-ui,-apple-system,sans-serif}body{display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:6px;padding:7px 9px;border-bottom:1px solid #e5e7eb;background:#fff;min-height:48px;overflow-x:auto}.brand{font-weight:850;color:#111827;white-space:nowrap;margin-right:4px}.top input{min-width:90px;max-width:150px;flex:1;border:1px solid #d1d5db;border-radius:8px;padding:8px;color:#111827;background:#fff}.btn{border:1px solid #d1d5db;border-radius:8px;background:#f9fafb;color:#111827;padding:8px 10px;font:600 12px system-ui;white-space:nowrap}.btn.primary{background:#111827;border-color:#111827;color:#fff}.btn.active{background:#e5e7eb;border-color:#111827}.tools{display:flex;gap:6px;padding:7px 8px;border-bottom:1px solid #e5e7eb;overflow-x:auto;flex:0 0 auto}.tools .btn{min-width:72px}.workspace{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}.board{position:relative;flex:1;min-height:0;overflow:auto;background-color:#fff;background-image:radial-gradient(#d1d5db 1px,transparent 1px);background-size:22px 22px;touch-action:pan-x pan-y;overscroll-behavior:contain}.board.area-select-mode{touch-action:none}.plane{position:relative;width:2400px;height:1800px;transform-origin:0 0}.plane svg{position:absolute;inset:0;width:2400px;height:1800px;overflow:visible}.edge{stroke:#6b7280;stroke-width:2.5;fill:none;marker-end:url(#arrow);pointer-events:stroke}.edge-label{font-size:13px;font-weight:700;fill:#374151;paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round;pointer-events:auto}.node{cursor:grab;touch-action:none}.node:active{cursor:grabbing}.node-shape{fill:#f3f4f6;stroke:#374151;stroke-width:2}.node.start .node-shape{fill:#e5e7eb;stroke:#111827}.node.decision .node-shape{fill:#fef3c7;stroke:#92400e}.node.input .node-shape{fill:#dcfce7;stroke:#166534}.node.document .node-shape{fill:#e0f2fe;stroke:#075985}.node.database .node-shape{fill:#ede9fe;stroke:#5b21b6}.node.connector .node-shape{fill:#f3f4f6;stroke:#111827}.node.note .node-shape{fill:#fff7ed;stroke:#9a3412;stroke-dasharray:5 4}.node text{fill:#111827;font-size:14px;font-weight:650;text-anchor:middle;pointer-events:none}.node.selected .node-shape{stroke:#2563eb;stroke-width:3}.node.multi-selected .node-shape{stroke:#2563eb;stroke-width:3;stroke-dasharray:5 3}.selection-box{position:absolute;border:1px dashed #2563eb;background:rgba(37,99,235,.10);pointer-events:none;z-index:4}.handle{fill:#2563eb;stroke:#fff;stroke-width:2;cursor:nwse-resize}.empty{position:absolute;left:16px;right:16px;top:35%;text-align:center;color:#6b7280;pointer-events:none}.empty strong{display:block;color:#111827;font-size:17px;margin-bottom:6px}.empty button{pointer-events:auto;margin-top:12px}.inspector{display:flex;align-items:center;gap:7px;padding:7px 8px;border-top:1px solid #e5e7eb;background:#fff;min-height:52px}.inspector input{min-width:0;flex:1;border:1px solid #d1d5db;border-radius:8px;padding:9px;color:#111827;background:#fff}.status{font-size:10px;color:#6b7280;white-space:nowrap;min-width:40px;text-align:right}.hidden{display:none!important}
@media(min-width:700px){.top{padding:10px 14px}.tools{padding:9px 14px}.inspector{padding:9px 14px}}
</style></head><body>
<header class="top"><span class="brand">NEXUS FLOW</span><select id="documents" class="btn" aria-label="Documentos"></select><button id="newDoc" class="btn">＋ Novo</button><input id="title" aria-label="Nome do fluxograma" value="Novo fluxograma"><button id="rename" class="btn">Renomear</button></header>
<nav class="tools" aria-label="Formas"><button class="btn" data-shape="start">● Início/fim</button><button class="btn" data-shape="process">▭ Processo</button><button class="btn" data-shape="decision">◇ Decisão</button><button class="btn" data-shape="input">▱ Entrada/saída</button><button class="btn" data-shape="document">▤ Documento</button><button class="btn" data-shape="database">▤ Banco</button><button class="btn" data-shape="connector">○ Conector</button><button class="btn" data-shape="note">▧ Nota</button></nav>
<nav class="tools" aria-label="Seleção e organização"><button class="btn" id="multiSelect">Seleção múltipla</button><button class="btn" id="areaSelect">Selecionar área</button><button class="btn" id="alignLeft">Alinhar esq.</button><button class="btn" id="alignCenterX">Centro H</button><button class="btn" id="alignRight">Alinhar dir.</button><button class="btn" id="alignTop">Alinhar topo</button><button class="btn" id="alignCenterY">Centro V</button><button class="btn" id="alignBottom">Alinhar base</button><button class="btn" id="distributeH">Distribuir H</button><button class="btn" id="distributeV">Distribuir V</button><button class="btn" id="duplicate">Duplicar</button><button class="btn" id="copy">Copiar</button><button class="btn" id="paste">Colar</button></nav>
<nav class="tools" aria-label="Configuração das conexões"><select id="fromAnchor" class="btn" aria-label="Ponto de origem"><option value="auto">Origem automática</option><option value="top">Origem superior</option><option value="right">Origem direita</option><option value="bottom">Origem inferior</option><option value="left">Origem esquerda</option></select><select id="toAnchor" class="btn" aria-label="Ponto de destino"><option value="auto">Destino automático</option><option value="top">Destino superior</option><option value="right">Destino direita</option><option value="bottom">Destino inferior</option><option value="left">Destino esquerda</option></select><select id="edgeRouting" class="btn" aria-label="Estilo da conexão"><option value="curve">Conexão curva</option><option value="orthogonal">Conexão ortogonal</option><option value="straight">Conexão reta</option></select></nav>
<section class="workspace"><div id="board" class="board"><div id="selectionBox" class="selection-box hidden"></div><div id="plane" class="plane"><svg id="wires" viewBox="0 0 2400 1800" aria-label="Conexões"><defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M0 0 L9 4 L0 8 z" fill="#6b7280"/></marker></defs></svg><svg id="nodes" viewBox="0 0 2400 1800"></svg></div><div id="empty" class="empty"><strong>Comece seu fluxograma</strong>Adicione uma forma e conecte as etapas com setas.<br><button class="btn primary" id="firstNode">＋ Adicionar primeira etapa</button></div></div>
<div class="inspector"><input id="nodeText" placeholder="Selecione uma forma para editar o texto" disabled><button class="btn" id="applyText" disabled>Aplicar</button><button class="btn" id="connect">Conectar</button><button class="btn" id="delete">Excluir</button><span id="status" class="status">Pronto</span></div></section>
<footer class="tools"><button class="btn" id="undo">↶ Desfazer</button><button class="btn" id="redo">↷ Refazer</button><button class="btn" id="layout">Organizar</button><button class="btn" id="templates">Modelos</button><button class="btn" id="zoomOut">−</button><button class="btn" id="zoomIn">＋</button><button class="btn" id="fit">Ajustar</button><button class="btn" id="editEdge">Editar conexão</button><button class="btn" id="toggleRoute">Alternar rota</button><button class="btn" id="exportSvg">Exportar SVG</button><button class="btn" id="exportPng">Exportar PNG</button><button class="btn" id="exportJpg">Exportar JPG</button><button class="btn" id="exportPdf">Exportar PDF</button><button class="btn" id="exportJson">Backup JSON</button><button class="btn" id="importJson">Importar JSON</button></footer>
<script>
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var types=['start','process','decision','input','document','database','connector','note'];
var labels={start:'Início / Fim',process:'Processo',decision:'Decisão',input:'Entrada / Saída',document:'Documento',database:'Banco de dados',connector:'Conector',note:'Anotação'};
var workspace={schemaVersion:1,activeDocumentId:'flow-'+Date.now(),documents:[]};
var selected=null,selectedIds=new Set(),selectionMode=false,areaSelectMode=false,areaSelect=null,suppressBackgroundClick=false,clipboard=null,connectMode=false,connectSource=null,zoom=1,seq=0,drag=null,resize=null,saveTimer=null;
var history = (${createHistory.toString()})(50);
var operations = (function(){
 var dimensions = (${dimensions.toString()});
 var selectedIndexes = (${selectedIndexes.toString()});
 return {
  alignNodes: (${alignNodes.toString()}),
  distributeNodes: (${distributeNodes.toString()}),
  translateNodes: (${translateNodes.toString()}),
  cloneSelection: (${cloneSelection.toString()})
 };
})();
function makeDoc(title){return {schemaVersion:1,id:'flow-'+Date.now()+'-'+Math.floor(Math.random()*10000),title:title||'Novo fluxograma',updatedAt:Date.now(),nodes:[],edges:[]}}
function active(){return workspace.documents.find(function(d){return d.id===workspace.activeDocumentId})||workspace.documents[0]}
function clone(v){return JSON.parse(JSON.stringify(v))}
function snap(){history.checkpoint(workspace)}
function status(v){$('status').textContent=v}
function sendSave(){clearTimeout(saveTimer);saveTimer=setTimeout(function(){var d=active();if(!d)return;d.updatedAt=Date.now();post('save',workspace);status('Salvo ✓')},220)}
window.addEventListener('pagehide',function(){clearTimeout(saveTimer);if(active())post('save',workspace)});
function post(type,payload){try{if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:type,payload:payload}))}catch(e){status('Erro ao comunicar')}}
function safe(v){return String(v==null?'':v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function makeSvg(name){return document.createElementNS('http://www.w3.org/2000/svg',name)}
function shapeFor(n){
 var g=makeSvg('g');g.setAttribute('class','node '+n.type+(selectedIds.has(n.id)?' selected':'')+(selectedIds.size>1&&selectedIds.has(n.id)?' multi-selected':''));g.setAttribute('transform','translate('+n.x+' '+n.y+')');g.setAttribute('data-id',n.id);
 var w=n.width||156,h=n.height||72,s;
 if(n.type==='decision'){s=makeSvg('polygon');s.setAttribute('points',(w/2)+',0 '+w+','+(h/2)+' '+(w/2)+','+h+' 0,'+(h/2))}
 else if(n.type==='input'){s=makeSvg('polygon');s.setAttribute('points','18,0 '+w+',0 '+(w-18)+','+h+' 0,'+h)}
 else if(n.type==='connector'){s=makeSvg('ellipse');s.setAttribute('cx',w/2);s.setAttribute('cy',h/2);s.setAttribute('rx',Math.min(w,h)/2)}
 else if(n.type==='document'){s=makeSvg('path');s.setAttribute('d','M0 0 H'+w+' V'+(h-12)+' Q'+(w*.7)+' '+(h+12)+' '+(w*.4)+' '+(h-5)+' Q'+(w*.2)+' '+(h-18)+' 0 '+(h-5)+' Z')}
 else if(n.type==='database'){s=makeSvg('path');s.setAttribute('d','M0 12 C0 -4 '+w+' -4 '+w+' 12 V'+(h-12)+' C'+w+' '+(h+4)+' 0 '+(h+4)+' 0 '+(h-12)+' Z M0 12 C0 28 '+w+' 28 '+w+' 12')}
 else{s=makeSvg('rect');s.setAttribute('width',w);s.setAttribute('height',h);s.setAttribute('rx',n.type==='start'?h/2:n.type==='note'?5:10)}
 s.setAttribute('class','node-shape');g.appendChild(s);
 var words=String(n.text||labels[n.type]).split(/\s+/),lines=[],line='';
 words.forEach(function(word){if((line+' '+word).trim().length>19&&line){lines.push(line);line=word}else line=(line+' '+word).trim()});if(line)lines.push(line);lines=lines.slice(0,4);
 var text=makeSvg('text');text.setAttribute('x',w/2);text.setAttribute('y',h/2-(lines.length-1)*9+5);
 lines.forEach(function(t,i){var span=makeSvg('tspan');span.setAttribute('x',w/2);span.setAttribute('dy',i===0?0:18);span.textContent=t;text.appendChild(span)});g.appendChild(text);
 if(selected===n.id&&selectedIds.size<=1){var handle=makeSvg('circle');handle.setAttribute('class','handle');handle.setAttribute('cx',w);handle.setAttribute('cy',h);handle.setAttribute('r',8);handle.setAttribute('data-resize',n.id);g.appendChild(handle)}
 return g;
}
function port(n,which){var w=n.width||156,h=n.height||72;if(which==='top')return {x:n.x+w/2,y:n.y};if(which==='left')return {x:n.x,y:n.y+h/2};if(which==='right')return {x:n.x+w,y:n.y+h/2};return {x:n.x+w/2,y:n.y+h}}
function nearestPort(n,target){var a={x:n.x+(n.width||156)/2,y:n.y+(n.height||72)/2},b={x:target.x+(target.width||156)/2,y:target.y+(target.height||72)/2},dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>Math.abs(dy))return dx>=0?'right':'left';return dy>=0?'bottom':'top'}
function edgePath(p1,p2,edge){if(edge.routing==='straight')return 'M'+p1.x+' '+p1.y+' L'+p2.x+' '+p2.y;if(edge.routing==='orthogonal'){var horizontal=(edge.fromPort==='left'||edge.fromPort==='right'||edge.toPort==='left'||edge.toPort==='right'),mid=horizontal?(p1.x+p2.x)/2:(p1.y+p2.y)/2;return horizontal?'M'+p1.x+' '+p1.y+' L'+mid+' '+p1.y+' L'+mid+' '+p2.y+' L'+p2.x+' '+p2.y:'M'+p1.x+' '+p1.y+' L'+p1.x+' '+mid+' L'+p2.x+' '+mid+' L'+p2.x+' '+p2.y}return 'M'+p1.x+' '+p1.y+' C'+p1.x+' '+(p1.y+42)+' '+p2.x+' '+(p2.y-42)+' '+p2.x+' '+p2.y}
function draw(){
 var d=active();if(!d)return;$('wires').querySelectorAll('.edge,.edge-label').forEach(function(e){e.remove()});$('nodes').innerHTML='';
 d.edges.forEach(function(edge){var a=d.nodes.find(function(n){return n.id===edge.from}),b=d.nodes.find(function(n){return n.id===edge.to});if(!a||!b)return;var p1=port(a,edge.fromPort||'bottom'),p2=port(b,edge.toPort||'top'),path=makeSvg('path');path.setAttribute('class','edge');path.setAttribute('d',edgePath(p1,p2,edge));path.addEventListener('click',function(e){e.stopPropagation();var v=prompt('Rótulo da conexão (ex.: Sim ou Não)',edge.label||'');if(v===null)return;snap();edge.label=v.slice(0,60);draw();sendSave()});$('wires').appendChild(path);if(edge.label){var t=makeSvg('text');t.setAttribute('class','edge-label');t.setAttribute('x',(p1.x+p2.x)/2+8);t.setAttribute('y',(p1.y+p2.y)/2);t.textContent=edge.label;$('wires').appendChild(t)}});
 d.nodes.forEach(function(n){var g=shapeFor(n);g.addEventListener('pointerdown',function(e){if(e.target.hasAttribute('data-resize')){e.preventDefault();e.stopPropagation();resize={id:n.id,startX:e.clientX,startY:e.clientY,width:n.width,height:n.height,moved:false};return}e.preventDefault();e.stopPropagation();if(connectMode){if(!connectSource){connectSource=n.id;status('Escolha a etapa de destino')}else if(connectSource!==n.id){snap();var sourceNode=d.nodes.find(function(item){return item.id===connectSource}),fromChoice=$('fromAnchor').value,toChoice=$('toAnchor').value;d.edges.push({id:'edge-'+Date.now()+'-'+Math.random(),from:connectSource,to:n.id,fromPort:fromChoice==='auto'?nearestPort(sourceNode,n):fromChoice,toPort:toChoice==='auto'?nearestPort(n,sourceNode):toChoice,routing:$('edgeRouting').value||'curve',label:''});connectSource=null;connectMode=false;$('connect').classList.remove('active');draw();sendSave();status('Conexão criada ✓')}return}
if(selectionMode){if(selectedIds.has(n.id))selectedIds.delete(n.id);else selectedIds.add(n.id);selected=selectedIds.has(n.id)?n.id:(Array.from(selectedIds).slice(-1)[0]||null);draw();syncInspector();return}
if(e.shiftKey){if(selectedIds.has(n.id))selectedIds.delete(n.id);else selectedIds.add(n.id);selected=selectedIds.has(n.id)?n.id:(Array.from(selectedIds).slice(-1)[0]||null);draw();syncInspector();return}
if(!selectedIds.has(n.id)){selectedIds=new Set([n.id]);selected=n.id}else selected=n.id;
drag={ids:Array.from(selectedIds),startX:e.clientX,startY:e.clientY,positions:Array.from(selectedIds).map(function(id){var item=d.nodes.find(function(x){return x.id===id});return {id:id,x:item.x,y:item.y}}),moved:false};draw();syncInspector()});$('nodes').appendChild(g)});
 $('empty').classList.toggle('hidden',d.nodes.length>0);$('title').value=d.title||'Novo fluxograma';syncDocs();
}
function syncDocs(){var sel=$('documents'),d=active();sel.innerHTML='';workspace.documents.forEach(function(doc){var o=document.createElement('option');o.value=doc.id;o.textContent=doc.title||'Sem título';sel.appendChild(o)});if(d)sel.value=d.id}
function syncInspector(){var d=active(),n=d&&d.nodes.find(function(x){return x.id===selected});var count=selectedIds.size;$('nodeText').disabled=!n||count!==1;$('applyText').disabled=!n||count!==1;$('nodeText').value=count>1?count+' formas selecionadas':(n?n.text:'');$('delete').textContent=count>1?'Excluir '+count:'Excluir'}
function add(type){var d=active();if(!d)return;snap();var n={id:'node-'+(++seq)+'-'+Date.now(),type:type,x:120+(d.nodes.length%3)*210,y:90+Math.floor(d.nodes.length/3)*135,width:type==='connector'?76:156,height:type==='connector'?76:72,text:labels[type]};d.nodes.push(n);selected=n.id;selectedIds=new Set([n.id]);draw();syncInspector();sendSave();$('board').scrollTo({left:Math.max(0,n.x-70),top:Math.max(0,n.y-80),behavior:'smooth'})}
document.querySelectorAll('[data-shape]').forEach(function(b){b.addEventListener('click',function(){add(b.dataset.shape)})});
$('firstNode').onclick=function(){add('start')};
function worldPoint(clientX,clientY){var rect=$('board').getBoundingClientRect();return {x:(clientX-rect.left+$('board').scrollLeft)/zoom,y:(clientY-rect.top+$('board').scrollTop)/zoom}}
$('board').addEventListener('pointerdown',function(e){if(!areaSelectMode||connectMode)return;if(e.target.closest&&e.target.closest('.node'))return;e.preventDefault();var rect=$('board').getBoundingClientRect();areaSelect={startX:e.clientX-rect.left+$('board').scrollLeft,startY:e.clientY-rect.top+$('board').scrollTop};var box=$('selectionBox');box.classList.remove('hidden');box.style.left=areaSelect.startX+'px';box.style.top=areaSelect.startY+'px';box.style.width='0px';box.style.height='0px'});
window.addEventListener('pointermove',function(e){var d=active();if(areaSelect){var rect=$('board').getBoundingClientRect(),x=e.clientX-rect.left+$('board').scrollLeft,y=e.clientY-rect.top+$('board').scrollTop;var box=$('selectionBox');box.style.left=Math.min(areaSelect.startX,x)+'px';box.style.top=Math.min(areaSelect.startY,y)+'px';box.style.width=Math.abs(x-areaSelect.startX)+'px';box.style.height=Math.abs(y-areaSelect.startY)+'px';return}if(!d)return;if(drag){var dx=(e.clientX-drag.startX)/zoom,dy=(e.clientY-drag.startY)/zoom;if(!drag.moved&&(dx!==0||dy!==0)){snap();drag.moved=true}drag.positions.forEach(function(pos){var n=d.nodes.find(function(x){return x.id===pos.id});if(n){n.x=Math.max(0,pos.x+dx);n.y=Math.max(0,pos.y+dy)}});draw();return}if(resize){var n=d.nodes.find(function(x){return x.id===resize.id});if(n){var nextWidth=Math.max(88,Math.min(420,resize.width+(e.clientX-resize.startX)/zoom)),nextHeight=Math.max(48,Math.min(260,resize.height+(e.clientY-resize.startY)/zoom));if(!resize.moved&&(nextWidth!==resize.width||nextHeight!==resize.height)){snap();resize.moved=true}n.width=nextWidth;n.height=nextHeight;draw()}}});
window.addEventListener('pointerup',function(){var d=active();if(areaSelect){var boxRect=$('selectionBox').getBoundingClientRect(),start=worldPoint(boxRect.left,boxRect.top),finish=worldPoint(boxRect.right,boxRect.bottom);var left=Math.min(start.x,finish.x),right=Math.max(start.x,finish.x),top=Math.min(start.y,finish.y),bottom=Math.max(start.y,finish.y);selectedIds=new Set((d?d.nodes:[]).filter(function(n){return n.x+n.width>=left&&n.x<=right&&n.y+n.height>=top&&n.y<=bottom}).map(function(n){return n.id}));selected=Array.from(selectedIds)[0]||null;areaSelect=null;$('selectionBox').classList.add('hidden');suppressBackgroundClick=true;draw();syncInspector();status(selectedIds.size+' forma(s) selecionada(s)');return}var changed=!!((drag&&drag.moved)||(resize&&resize.moved));if(drag||resize){drag=null;resize=null;if(changed)sendSave()}});
window.addEventListener('pointercancel',function(){var changed=!!((drag&&drag.moved)||(resize&&resize.moved));drag=null;resize=null;areaSelect=null;$('selectionBox').classList.add('hidden');if(changed)sendSave()});
$('board').addEventListener('click',function(e){if(suppressBackgroundClick){suppressBackgroundClick=false;return}if(e.target===$('board')||e.target===$('plane')||e.target===$('nodes')||e.target===$('wires')){selected=null;selectedIds.clear();draw();syncInspector()}});
$('applyText').onclick=function(){var d=active(),n=d&&d.nodes.find(function(x){return x.id===selected});if(!n)return;snap();n.text=$('nodeText').value.trim()||labels[n.type];draw();sendSave()};
$('connect').onclick=function(){connectMode=!connectMode;connectSource=null;$('connect').classList.toggle('active',connectMode);status(connectMode?'Toque na origem e depois no destino':'Modo conexão encerrado')};
function deleteSelection(){var d=active();if(!d||!selectedIds.size)return;snap();var ids=new Set(selectedIds);d.nodes=d.nodes.filter(function(n){return !ids.has(n.id)});d.edges=d.edges.filter(function(e){return !ids.has(e.from)&&!ids.has(e.to)});selected=null;selectedIds.clear();draw();syncInspector();sendSave()}
$('delete').onclick=deleteSelection;
$('editEdge').onclick=function(){var d=active();if(!d||!d.edges.length){status('Nenhuma conexão');return}var e=d.edges[d.edges.length-1],v=prompt('Rótulo da última conexão',e.label||'');if(v===null)return;snap();e.label=v.slice(0,60);draw();sendSave()};
$('toggleRoute').onclick=function(){var d=active();if(!d||!d.edges.length){status('Nenhuma conexão');return}var e=d.edges[d.edges.length-1];snap();e.routing=e.routing==='orthogonal'?'curve':'orthogonal';draw();sendSave();status(e.routing==='orthogonal'?'Rota ortogonal aplicada':'Rota curva aplicada')};

function updateDocumentNodes(nodes){var d=active();if(!d)return;snap();d.nodes=nodes;draw();syncInspector();sendSave()}
function alignSelection(mode){var d=active();if(!d||selectedIds.size<2){status('Selecione pelo menos duas formas');return}updateDocumentNodes(operations.alignNodes(d.nodes,Array.from(selectedIds),mode));status('Alinhamento aplicado ✓')}
function distributeSelection(axis){var d=active();if(!d||selectedIds.size<3){status('Selecione pelo menos três formas');return}updateDocumentNodes(operations.distributeNodes(d.nodes,Array.from(selectedIds),axis));status('Distribuição aplicada ✓')}
function makeCopyIds(kind,oldId,index){return kind+'-copy-'+Date.now()+'-'+Math.floor(Math.random()*100000)+'-'+index}
function duplicateSelection(){var d=active();if(!d||!selectedIds.size){status('Selecione formas para duplicar');return}snap();var result=operations.cloneSelection(d,Array.from(selectedIds),{x:24,y:24},makeCopyIds);workspace.documents[workspace.documents.indexOf(d)]=result.document;selectedIds=new Set(result.clonedNodeIds);selected=result.clonedNodeIds[0]||null;draw();syncInspector();sendSave();status('Duplicado ✓')}
function copySelection(){var d=active();if(!d||!selectedIds.size){status('Selecione formas para copiar');return}var ids=new Set(selectedIds);clipboard={nodes:d.nodes.filter(function(n){return ids.has(n.id)}).map(clone),edges:d.edges.filter(function(edge){return ids.has(edge.from)&&ids.has(edge.to)}).map(clone)};status(clipboard.nodes.length+' forma(s) copiadas')}
function pasteSelection(){var d=active();if(!d||!clipboard||!clipboard.nodes.length){status('Área de transferência vazia');return}var temp={nodes:clipboard.nodes,edges:clipboard.edges};snap();var result=operations.cloneSelection(temp,clipboard.nodes.map(function(n){return n.id}),{x:24,y:24},makeCopyIds);d.nodes=d.nodes.concat(result.document.nodes.slice(temp.nodes.length));d.edges=d.edges.concat(result.document.edges.slice(temp.edges.length));selectedIds=new Set(result.clonedNodeIds);selected=result.clonedNodeIds[0]||null;draw();syncInspector();sendSave();status('Colado ✓')}
$('multiSelect').onclick=function(){selectionMode=!selectionMode;areaSelectMode=false;$('board').classList.remove('area-select-mode');$('multiSelect').classList.toggle('active',selectionMode);$('areaSelect').classList.remove('active');status(selectionMode?'Toque nas formas para adicionar/remover da seleção':'Modo de seleção encerrado')};
$('areaSelect').onclick=function(){areaSelectMode=!areaSelectMode;selectionMode=false;$('board').classList.toggle('area-select-mode',areaSelectMode);$('areaSelect').classList.toggle('active',areaSelectMode);$('multiSelect').classList.remove('active');status(areaSelectMode?'Arraste no quadro para selecionar uma área':'Seleção por área encerrada')};
$('alignLeft').onclick=function(){alignSelection('left')};$('alignCenterX').onclick=function(){alignSelection('centerX')};$('alignRight').onclick=function(){alignSelection('right')};$('alignTop').onclick=function(){alignSelection('top')};$('alignCenterY').onclick=function(){alignSelection('centerY')};$('alignBottom').onclick=function(){alignSelection('bottom')};
$('distributeH').onclick=function(){distributeSelection('horizontal')};$('distributeV').onclick=function(){distributeSelection('vertical')};$('duplicate').onclick=duplicateSelection;$('copy').onclick=copySelection;$('paste').onclick=pasteSelection;
document.addEventListener('keydown',function(e){var target=e.target,tag=target&&target.tagName?target.tagName.toLowerCase():'';if(tag==='input'||tag==='textarea'||tag==='select'||(target&&target.isContentEditable))return;var mod=e.ctrlKey||e.metaKey,key=String(e.key||'').toLowerCase();if(key==='escape'){selectionMode=false;areaSelectMode=false;connectMode=false;connectSource=null;$('board').classList.remove('area-select-mode');$('multiSelect').classList.remove('active');$('areaSelect').classList.remove('active');$('connect').classList.remove('active');selectedIds.clear();selected=null;draw();syncInspector();return}
if(mod&&key==='a'){e.preventDefault();var d=active();selectedIds=new Set(d?d.nodes.map(function(n){return n.id}):[]);selected=Array.from(selectedIds)[0]||null;draw();syncInspector();return}
if(mod&&key==='c'){e.preventDefault();copySelection();return}if(mod&&key==='x'){e.preventDefault();copySelection();deleteSelection();return}if(mod&&key==='v'){e.preventDefault();pasteSelection();return}if(mod&&key==='d'){e.preventDefault();duplicateSelection();return}
if(mod&&key==='z'){e.preventDefault();if(e.shiftKey)$('redo').click();else $('undo').click();return}if(mod&&key==='y'){e.preventDefault();$('redo').click();return}
if(key==='delete'||key==='backspace'){if(selectedIds.size){e.preventDefault();deleteSelection()}return}
if(['arrowleft','arrowright','arrowup','arrowdown'].includes(key)&&selectedIds.size){e.preventDefault();var dx=key==='arrowleft'?-1:key==='arrowright'?1:0,dy=key==='arrowup'?-1:key==='arrowdown'?1:0;if(e.shiftKey){dx*=10;dy*=10}var d=active();if(d){snap();d.nodes=operations.translateNodes(d.nodes,Array.from(selectedIds),dx,dy);draw();sendSave()}}
});

$('undo').onclick=function(){var previous=history.undo(workspace);if(!previous)return;workspace=previous;selected=null;selectedIds.clear();draw();syncInspector();sendSave()};
$('redo').onclick=function(){var next=history.redo(workspace);if(!next)return;workspace=next;selected=null;selectedIds.clear();draw();syncInspector();sendSave()};
$('layout').onclick=function(){var d=active();if(!d||!d.nodes.length)return;snap();var incoming={},level={},queue=[];d.nodes.forEach(function(n){incoming[n.id]=0});d.edges.forEach(function(e){if(incoming[e.to]!==undefined)incoming[e.to]++});d.nodes.forEach(function(n){if(incoming[n.id]===0){queue.push(n.id);level[n.id]=0}});while(queue.length){var id=queue.shift();d.edges.filter(function(e){return e.from===id}).forEach(function(e){level[e.to]=Math.max(level[e.to]||0,(level[id]||0)+1);incoming[e.to]--;if(incoming[e.to]===0)queue.push(e.to)})}var groups={};d.nodes.forEach(function(n){var l=level[n.id]===undefined?0:level[n.id];(groups[l]||(groups[l]=[])).push(n)});Object.keys(groups).forEach(function(k){groups[k].forEach(function(n,i){n.x=80+i*220;n.y=70+Number(k)*150})});draw();sendSave();status('Etapas organizadas ✓')};
function setZoom(v){zoom=Math.max(.45,Math.min(1.6,v));$('plane').style.transform='scale('+zoom+')';$('plane').style.width=(2400*zoom)+'px';$('plane').style.height=(1800*zoom)+'px';status('Zoom '+Math.round(zoom*100)+'%')}
$('zoomIn').onclick=function(){setZoom(zoom+.1)};$('zoomOut').onclick=function(){setZoom(zoom-.1)};
$('fit').onclick=function(){var d=active(),maxX=400,maxY=300;if(d&&d.nodes.length){maxX=Math.max.apply(null,d.nodes.map(function(n){return n.x+n.width}))+50;maxY=Math.max.apply(null,d.nodes.map(function(n){return n.y+n.height}))+50}setZoom(Math.min(($('board').clientWidth-24)/maxX,($('board').clientHeight-24)/maxY,1));$('board').scrollTo({left:0,top:0,behavior:'smooth'})};
var pinchStart=null;
$('board').addEventListener('touchstart',function(e){if(e.touches.length===2){var dx=e.touches[0].clientX-e.touches[1].clientX,dy=e.touches[0].clientY-e.touches[1].clientY;pinchStart={distance:Math.hypot(dx,dy),zoom:zoom}}},{passive:true});
$('board').addEventListener('touchmove',function(e){if(e.touches.length===2&&pinchStart){e.preventDefault();var dx=e.touches[0].clientX-e.touches[1].clientX,dy=e.touches[0].clientY-e.touches[1].clientY;setZoom(pinchStart.zoom*(Math.hypot(dx,dy)/pinchStart.distance))}},{passive:false});
$('board').addEventListener('touchend',function(e){if(e.touches.length<2)pinchStart=null});
$('templates').onclick=function(){var choice=prompt('MODELOS PRONTOS\\n1. Atendimento ao cliente\\n2. Rotina diária\\n3. Análise de decisão');if(!choice)return;var d=active();if(!d)return;snap();d.nodes=[];d.edges=[];var add=function(type,x,y,text){var n={id:'node-'+(++seq)+'-'+Date.now(),type:type,x:x,y:y,width:type==='decision'?170:156,height:type==='decision'?92:72,text:text};d.nodes.push(n);return n.id};var a,b,c1,d1,e1,f1;if(choice==='1'){a=add('start',160,50,'Início');b=add('input',160,180,'Receber solicitação');c1=add('decision',150,320,'Dados completos?');d1=add('process',15,510,'Solicitar dados');e1=add('process',360,510,'Atender solicitação');f1=add('start',360,650,'Finalizar')}else if(choice==='2'){a=add('start',160,50,'Começar o dia');b=add('process',160,180,'Planejar tarefas');c1=add('process',160,310,'Executar prioridade');d1=add('decision',150,440,'Concluído?');e1=add('process',15,620,'Reorganizar');f1=add('start',360,620,'Encerrar dia')}else{a=add('start',160,50,'Identificar questão');b=add('input',160,180,'Reunir informações');c1=add('decision',150,320,'Há dados suficientes?');d1=add('process',15,510,'Pesquisar mais');e1=add('process',360,510,'Comparar opções');f1=add('start',360,650,'Decidir')}d.edges=[{id:'edge-'+Date.now()+'-1',from:a,to:b,fromPort:'bottom',toPort:'top',label:''},{id:'edge-'+Date.now()+'-2',from:b,to:c1,fromPort:'bottom',toPort:'top',label:''},{id:'edge-'+Date.now()+'-3',from:c1,to:d1,fromPort:'left',toPort:'top',label:'Não'},{id:'edge-'+Date.now()+'-4',from:c1,to:e1,fromPort:'right',toPort:'top',label:'Sim'},{id:'edge-'+Date.now()+'-5',from:e1,to:f1,fromPort:'bottom',toPort:'top',label:''}];connectMode=false;connectSource=null;$('connect').classList.remove('active');selected=null;selectedIds.clear();draw();syncInspector();sendSave();status('Modelo carregado ✓')};

$('newDoc').onclick=function(){snap();var d=makeDoc('Novo fluxograma '+(workspace.documents.length+1));workspace.documents.push(d);workspace.activeDocumentId=d.id;connectMode=false;connectSource=null;$('connect').classList.remove('active');selected=null;selectedIds.clear();draw();syncInspector();sendSave()};
$('documents').onchange=function(){workspace.activeDocumentId=$('documents').value;connectMode=false;connectSource=null;$('connect').classList.remove('active');selected=null;selectedIds.clear();draw();syncInspector()};
$('rename').onclick=function(){var d=active();if(!d)return;var v=$('title').value.trim();if(!v)return;d.title=v;syncDocs();sendSave()};
$('title').onchange=function(){var d=active();if(d){d.title=$('title').value.trim()||'Novo fluxograma';syncDocs();sendSave()}};
function rasterizeSvg(svg,title,mimeType){
 var objectUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 var image=new Image();
 image.onload=function(){
  URL.revokeObjectURL(objectUrl);
  var maxDimension=3072,scale=Math.min(2,maxDimension/Math.max(image.naturalWidth,image.naturalHeight));
  var canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  var context=canvas.getContext('2d');
  if(!context){post('error',{message:'Não foi possível preparar a imagem.'});return}
  context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);
  context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
  context.drawImage(image,0,0,canvas.width,canvas.height);
  try{
   canvas.toBlob(function(blob){
    if(!blob){post('error',{message:'Falha ao converter o diagrama em imagem.'});return}
    var reader=new FileReader();
    reader.onloadend=function(){
     var value=String(reader.result||''),separator=value.indexOf(','),base64=separator>=0?value.slice(separator+1):'';
     if(!base64){post('error',{message:'A imagem gerada está vazia.'});return}
     post('exportRaster',{title:title,mimeType:mimeType,base64:base64});
    };
    reader.onerror=function(){post('error',{message:'Não foi possível ler a imagem gerada.'})};
    reader.readAsDataURL(blob);
   },mimeType,mimeType==='image/jpeg'?0.92:undefined);
  }catch(error){post('error',{message:'Erro na conversão: '+String(error)})}
 };
 image.onerror=function(){URL.revokeObjectURL(objectUrl);post('error',{message:'Não foi possível renderizar o SVG para imagem.'})};
 image.src=objectUrl;
}
$('exportSvg').onclick=function(){
 var d=active();if(!d)return;
 var maxX=Math.max(600,...d.nodes.map(function(n){return n.x+n.width+50}));
 var maxY=Math.max(420,...d.nodes.map(function(n){return n.y+n.height+50}));
 var wireSvg=$('wires').cloneNode(true),nodeSvg=$('nodes').cloneNode(true);
 nodeSvg.querySelectorAll('.handle').forEach(function(el){el.remove()});
 nodeSvg.querySelectorAll('.selected').forEach(function(el){el.classList.remove('selected')});
 var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+maxX+'" height="'+maxY+'" viewBox="0 0 '+maxX+' '+maxY+'"><rect width="100%" height="100%" fill="#ffffff"/><text x="24" y="28" font-size="18" font-weight="700" fill="#111827">'+safe(d.title)+'</text>'+wireSvg.innerHTML+nodeSvg.innerHTML+'</svg>';
 var rasterMime=window.exportAsPng?'image/png':window.exportAsJpg?'image/jpeg':null;
 if(rasterMime){rasterizeSvg(svg,d.title,rasterMime)}
 else{post(window.exportAsPdf?'exportPdf':'exportSvg',{title:d.title,svg:svg})}
 window.exportAsPdf=false;window.exportAsPng=false;window.exportAsJpg=false;
};
$('exportPng').onclick=function(){window.exportAsPng=true;$('exportSvg').click();status('Preparando PNG...')};
$('exportJpg').onclick=function(){window.exportAsJpg=true;$('exportSvg').click();status('Preparando JPG...')};
$('exportPdf').onclick=function(){window.exportAsPdf=true;$('exportSvg').click();status('Preparando PDF...')};
$('exportJson').onclick=function(){post('exportJson',workspace)};
$('importJson').onclick=function(){post('importJson',{})};
window.NexusFlow={load:function(raw){clearTimeout(saveTimer);saveTimer=null;history.clear();connectMode=false;connectSource=null;$('connect').classList.remove('active');try{var parsed=typeof raw==='string'?JSON.parse(raw):raw;if(parsed&&Array.isArray(parsed.documents)&&parsed.documents.length){workspace=parsed;workspace.documents=workspace.documents.filter(function(d){return d&&typeof d.id==='string'});if(!workspace.documents.length)workspace.documents=[makeDoc()];if(!workspace.documents.some(function(d){return d.id===workspace.activeDocumentId}))workspace.activeDocumentId=workspace.documents[0].id}else{var doc=parsed&&Array.isArray(parsed.nodes)?parsed:makeDoc();workspace={schemaVersion:1,activeDocumentId:doc.id,documents:[doc]}}}catch(e){workspace={schemaVersion:1,activeDocumentId:'flow-default',documents:[makeDoc()]}}selected=null;selectedIds.clear();draw();syncInspector();post('ready',{})}};
workspace.documents=[makeDoc()];workspace.activeDocumentId=workspace.documents[0].id;draw();post('ready',{});
})();
</script></body></html>`;
