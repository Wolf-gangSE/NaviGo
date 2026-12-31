export default `<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{height:100%;margin:0}.e{font-size:26px}.me{background:#00a889;border:4px solid #fff;border-radius:50%;box-shadow:0 0 8px #0008}</style><div id="m"></div>
<script>
const send=t=>window.ReactNativeWebView.postMessage(t);
if(!window.L){send('erro')}else{
const map=L.map('m',{zoomControl:false}).setView([-14.2,-51.9],4);
let tile,me,follow=true,first=true,lines=[],marks=[];
map.on('dragstart',()=>{follow=false;send('drag')});
window.M={
theme(d){
if(tile)tile.remove();let erros=0,reserva=false;
const usar=(url,credito)=>{tile=L.tileLayer(url,{maxZoom:19,attribution:credito,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(map);
tile.getContainer().style.filter=d?'invert(1) hue-rotate(180deg) brightness(.9)':'';
tile.on('tileerror',()=>{if(++erros>3&&!reserva){reserva=true;tile.remove();usar('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}','© Esri')}})};
usar('https://tile.openstreetmap.org/{z}/{x}/{y}.png','© OpenStreetMap')},
me(p){if(!me)me=L.marker(p,{icon:L.divIcon({className:'me',iconSize:[20,20]})}).addTo(map);else me.setLatLng(p);if(first){first=false;map.setView(p,16)}else if(follow)map.panTo(p)},
trim(p){if(lines[0])lines[0].setLatLngs(p)},
center(p){follow=true;map.setView(p,17)},
routes(rs,sel,fit){lines.forEach(l=>l.remove());lines=rs.map((r,i)=>L.polyline(r,{color:i===sel?'#00a889':'#8a93a6',weight:i===sel?8:5}).addTo(map));if(fit&&lines[sel]){follow=false;send('drag');map.fitBounds(lines[sel].getBounds(),{padding:[60,180]})}},
alerts(a){marks.forEach(m=>m.remove());marks=a.map(x=>L.marker([x.lat,x.lon],{icon:L.divIcon({className:'e',html:x.icon,iconSize:[30,30]})}).addTo(map))}
};send('ok')}
</script>`;
