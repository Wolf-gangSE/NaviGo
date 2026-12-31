const fs = require('fs');
function troca(arq, re, novo) {
  const s = fs.readFileSync(arq, 'utf8');
  if (!re.test(s)) throw new Error('Trecho não encontrado em ' + arq);
  fs.writeFileSync(arq, s.replace(re, () => novo));
}
// 1. Mapa do OpenStreetMap (sem chave), com reserva se falhar
troca('src/map.js', /theme\(d\)\{.*\},\n/, `theme(d){
if(tile)tile.remove();let erros=0,reserva=false;
const usar=(url,credito)=>{tile=L.tileLayer(url,{maxZoom:19,attribution:credito,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(map);
tile.getContainer().style.filter=d?'invert(1) hue-rotate(180deg) brightness(.9)':'';
tile.on('tileerror',()=>{if(++erros>3&&!reserva){reserva=true;tile.remove();usar('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}','© Esri')}})};
usar('https://tile.openstreetmap.org/{z}/{x}/{y}.png','© OpenStreetMap')},
`);
// 2. Mapa em tela cheia e identificação do app
troca('App.js', /<WebView ref=\{web\} style=\{\{[^}]*\}\}/,
  `<View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}><WebView ref={web} style={{ flex: 1 }} applicationNameForUserAgent="NaviGo/1.0 (br.com.navigo.app)"`);
troca('App.js', /reabra o app\.'\)\} \/>/, `reabra o app.')} /></View>`);
console.log('Conserto aplicado!');
