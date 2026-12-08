import { TILE_URL } from "../lib/config";

/**
 * Leaflet page shown inside a WebView (free OpenStreetMap tiles — no Google Maps key needed).
 * React Native drives it with window.update(...) / window.goTo(...); the page answers with postMessage.
 */
export function mapHtml(opts: { lat: number; lng: number; zoom: number; picker?: boolean; brand: string }) {
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#m{margin:0;padding:0;height:100%;width:100%;background:#EFEBE4}
.leaflet-control-attribution{font-size:9px;background:rgba(255,255,255,.7)!important}
.pin{display:flex;align-items:center;justify-content:center;border-radius:50%;font-size:18px;box-shadow:0 4px 12px rgba(0,0,0,.25);border:3px solid #fff}
.boy{transition:transform .9s linear}
.lbl{position:absolute;top:-24px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#111;color:#fff;font:700 11px system-ui;padding:3px 8px;border-radius:999px}
</style></head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
  function send(o){ try{ window.ReactNativeWebView.postMessage(JSON.stringify(o)); }catch(e){} }
  if(!window.L){ send({type:'error'}); return; }
  var brand=${JSON.stringify(opts.brand)};
  var map=L.map('m',{zoomControl:false,attributionControl:true}).setView([${opts.lat},${opts.lng}],${opts.zoom});
  L.tileLayer(${JSON.stringify(TILE_URL)},{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
  var marks={}, html={}, line=null, lastFit='';
  function iconFor(p){
    var bg=p.kind==='hotel'?'#111':p.kind==='home'?brand:'#0F8A4B';
    var emoji=p.kind==='hotel'?'🍽️':p.kind==='home'?'🏠':'🛵';
    var size=p.kind==='boy'?42:36;
    var h='<div style="position:relative"><div class="pin" style="width:'+size+'px;height:'+size+'px;background:'+bg+'">'+emoji+'</div>'+(p.label?'<div class="lbl">'+String(p.label).replace(/</g,'&lt;')+'</div>':'')+'</div>';
    return {h:h, icon:L.divIcon({html:h,className:'',iconSize:[size,size],iconAnchor:[size/2,size/2]})};
  }
  function fit(s){
    var b=s.points.map(function(p){return [p.lat,p.lng];});
    if(s.line&&s.line.length) b=b.concat(s.line);
    if(b.length===1) map.setView(b[0],16);
    else if(b.length) map.fitBounds(b,{padding:[48,48],maxZoom:17});
  }
  window.update=function(s){
    var seen={};
    s.points.forEach(function(p){
      seen[p.id]=1;
      var ic=iconFor(p), m=marks[p.id];
      if(!m){ marks[p.id]=L.marker([p.lat,p.lng],{icon:ic.icon,interactive:false}).addTo(map); html[p.id]=ic.h; }
      else { m.setLatLng([p.lat,p.lng]); if(html[p.id]!==ic.h){ m.setIcon(ic.icon); html[p.id]=ic.h; } }
    });
    Object.keys(marks).forEach(function(k){ if(!seen[k]){ map.removeLayer(marks[k]); delete marks[k]; delete html[k]; } });
    if(line){ map.removeLayer(line); line=null; }
    if(s.line&&s.line.length>1){ line=L.polyline(s.line,{color:brand,weight:5,opacity:.9,lineCap:'round'}).addTo(map); }
    if(s.fitKey!==lastFit){ lastFit=s.fitKey; fit(s); }
    else if(s.follow&&marks[s.follow]){ map.panTo(marks[s.follow].getLatLng(),{animate:true}); }
  };
  window.goTo=function(lat,lng,z){ map.setView([lat,lng],z||17,{animate:true}); };
  ${opts.picker ? `
  map.on('movestart',function(){ send({type:'moving'}); });
  map.on('moveend',function(){ var c=map.getCenter(); send({type:'center',lat:c.lat,lng:c.lng}); });
  setTimeout(function(){ var c=map.getCenter(); send({type:'center',lat:c.lat,lng:c.lng}); },300);` : ""}
  send({type:'ready'});
})();
</script></body></html>`;
}
