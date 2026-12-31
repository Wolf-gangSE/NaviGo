import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, LayoutAnimation, Modal, Switch, Text, TextInput, TouchableOpacity, View, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { useKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import html from './src/map';
import db from './src/db';
import { dist, fmt, mins, fixed, progress, routes, search, text } from './src/nav';

const TIPOS = { acidente: '💥 Acidente', transito: '🚗 Congestionamento', obra: '🚧 Obras', buraco: '🕳️ Buraco', perigo: '⚠️ Perigo', policia: '👮 Polícia', parado: '🛑 Veículo parado', radar: '📷 Radar / lombada eletrônica', lombada: '〰️ Lombada' };
const Awake = () => { useKeepAwake(); return null; };

export default function App() {
  const web = useRef(), nav = useRef({}), sys = useColorScheme();
  const [ready, setReady] = useState(false), [pos, setPos] = useState(), [kmh, setKmh] = useState(0);
  const [q, setQ] = useState(''), [places, setPlaces] = useState([]), [msg, setMsg] = useState('');
  const [dest, setDest] = useState(), [opts, setOpts] = useState([]), [sel, setSel] = useState(0);
  const [going, setGoing] = useState(false), [info, setInfo] = useState(null);
  const [panel, setPanel] = useState(), [user, setUser] = useState(), [list, setList] = useState([]);
  const [email, setEmail] = useState(''), [pass, setPass] = useState('');
  const [cfg, setCfg] = useState({ voz: true, tema: null }), [alerts, setAlerts] = useState([]);
  const [osm, setOsm] = useState([]), [free, setFree] = useState(false);
  const seq = useRef(0), points = [...alerts, ...osm];
  const dark = (cfg.tema || sys) === 'dark';
  const c = dark ? { bg: '#151b2b', tx: '#f2f4f8', mu: '#9aa4bb' } : { bg: '#fff', tx: '#152033', mu: '#647089' };

  const js = (fn, ...a) => web.current?.injectJavaScript(`window.M&&M.${fn}(${a.map(x => JSON.stringify(x)).join()});true;`);
  const say = t => cfg.voz && Speech.speak(t, { language: 'pt-BR' });
  const open = p => { LayoutAnimation.easeInEaseOut(); setPanel(p); setList([]); };

  useEffect(() => {
    AsyncStorage.getItem('cfg').then(v => v && setCfg(JSON.parse(v))).catch(() => {});
    if (!db) return;
    db.auth.getSession().then(({ data }) => setUser(data.session?.user));
    const { data } = db.auth.onAuthStateChange((_, s) => setUser(s?.user));
    return () => data.subscription.unsubscribe();
  }, []);
  const save = v => { setCfg(v); AsyncStorage.setItem('cfg', JSON.stringify(v)); };

  useEffect(() => {
    let sub, dead = false;
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setMsg('Permita a localização nas configurações do Android.');
      const s = await Location.watchPositionAsync(
        { accuracy: going ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced, distanceInterval: going ? 3 : 15, timeInterval: going ? 1000 : 5000 },
        ({ coords: x }) => { setPos([x.latitude, x.longitude, x.accuracy]); setKmh(Math.max(0, Math.round((x.speed || 0) * 3.6))); });
      dead ? s.remove() : (sub = s);
    })().catch(() => setMsg('GPS indisponível. Ative a localização.'));
    return () => { dead = true; sub?.remove(); };
  }, [going]);

  useEffect(() => { if (ready) js('theme', dark); }, [ready, dark]);
  useEffect(() => { if (ready) js('alerts', points.map(a => ({ ...a, icon: TIPOS[a.tipo].split(' ')[0] }))); }, [ready, alerts, osm]);
  useEffect(() => { if (ready) js('routes', (going ? [opts[sel]] : opts).filter(Boolean).map(r => r.pts), going ? 0 : sel, !going); }, [ready, opts, sel, going]);

  const area = pos && `${pos[0].toFixed(1)},${pos[1].toFixed(1)}`;
  const loadAlerts = async () => {
    if (!db || !pos) return;
    const { data, error } = await db.from('alerts').select('id,tipo,lat,lon')
      .or(`created_at.gte.${new Date(Date.now() - 7200000).toISOString()},tipo.in.(radar,lombada)`)
      .gte('lat', pos[0] - .2).lte('lat', pos[0] + .2).gte('lon', pos[1] - .2).lte('lon', pos[1] + .2).limit(200);
    error ? setMsg('Não foi possível atualizar os alertas.') : setAlerts(data);
  };
  useEffect(() => { loadAlerts(); const t = setInterval(loadAlerts, 30000); return () => clearInterval(t); }, [area]);

  useEffect(() => {
    if (!pos) return;
    let dead = false, t;
    const load = () => fixed(pos).then(x => !dead && setOsm(x)).catch(() => { if (!dead) t = setTimeout(load, 60000); });
    load();
    return () => { dead = true; clearTimeout(t); };
  }, [area]);

  // sugestões enquanto digita
  useEffect(() => {
    seq.current++;
    if (q.trim().length < 3) return setPlaces([]);
    const t = setTimeout(find, 500);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!pos || !ready) return;
    js('me', pos.slice(0, 2));
    const n = nav.current;
    points.forEach(a => {
      if (dist(pos, [a.lat, a.lon]) >= 350 || n.warned?.has(a.id)) return;
      if (going && opts[sel]) { const x = progress(opts[sel], [a.lat, a.lon]); if (x.gap > 30 || x.along < progress(opts[sel], pos).along) return; }
      { (n.warned ||= new Set()).add(a.id); say(`Atenção: ${TIPOS[a.tipo].slice(TIPOS[a.tipo].indexOf(' '))} por perto`); }
    });
    const r = opts[sel];
    if (!going || !r) return;
    const { gap, along, rest } = progress(r, pos);
    if (gap < 60) js('trim', rest);
    n.off = pos[2] < 50 && gap > 60 ? (n.off || 0) + 1 : 0;
    if (n.off > 3 && !n.busy && Date.now() - (n.last || 0) > 15000) {
      n.busy = true; n.last = Date.now(); say('Recalculando');
      routes(pos, dest.p).then(x => { if (!n.active) return; n.said = {}; setOpts(x); setSel(0); })
        .catch(() => setMsg('Falha ao recalcular.')).finally(() => (n.busy = false));
    }
    if (n.off) return;
    const left = Math.max(0, r.distance - along);
    if (left < 40) { say('Você chegou ao seu destino'); return stop(); }
    const i = r.steps.findIndex((s, k) => k && s.at + 20 > along), s = r.steps[i < 0 ? r.steps.length - 1 : i];
    const d = Math.max(0, s.at - along), stage = d < 60 ? 'near' : d < 300 ? 'far' : '';
    if (stage && !n.said[stage + s.at]) { n.said[stage + s.at] = true; say(stage === 'near' ? text(s) : `Em ${fmt(d)}, ${text(s)}`); }
    setInfo({ turn: `${fmt(d)}: ${text(s)}`, left, time: r.duration * left / (r.distance || 1) });
  }, [pos, ready]);

  async function find() {
    if (!q.trim()) return;
    const id = ++seq.current;
    setMsg('Buscando…');
    try { const x = await search(q.trim(), pos); if (id !== seq.current) return; setPlaces(x); setMsg(x.length ? '' : 'Nada encontrado. Inclua a cidade.'); }
    catch { if (id === seq.current) setMsg('A busca falhou. Verifique a internet.'); }
  }
  async function pick(d) {
    seq.current++;
    setPlaces([]); open();
    if (!pos) return setMsg('Aguarde o GPS e tente de novo.');
    setMsg('Calculando rota…'); setDest(d);
    try { setOpts(await routes(pos, d.p)); setSel(0); setMsg(''); }
    catch { setMsg('Não consegui calcular a rota.'); }
  }
  const center = () => { if (pos) { setFree(false); js('center', pos.slice(0, 2)); } };
  function start() { setFree(false); nav.current = { active: true, said: {} }; setInfo(null); setGoing(true); js('center', pos.slice(0, 2)); say('Iniciando navegação'); }
  function stop() {
    if (nav.current.active && user) db.from('trips').insert({ name: dest.name, lat: dest.p[0], lon: dest.p[1], distance: Math.round(opts[sel].distance) }).then(({ error }) => error && setMsg('Trajeto não salvo.'));
    nav.current = {}; setGoing(false); setOpts([]); setInfo(null);
  }
  async function report(tipo) {
    open();
    if (!pos) return setMsg('Aguarde o GPS.');
    const { error } = await db.from('alerts').insert({ tipo, lat: pos[0], lon: pos[1] });
    setMsg(error ? 'Alerta não enviado.' : 'Alerta enviado.'); loadAlerts();
  }
  async function show(table) {
    const { data, error } = await db.from(table).select('*').order('created_at', { ascending: false }).limit(30);
    error ? setMsg('Falha ao carregar.') : setList(data.map(x => ({ ...x, table })));
    if (data && !data.length) setMsg('Nada salvo ainda.');
  }
  async function auth(kind) {
    const { data, error } = await db.auth[kind]({ email: email.trim(), password: pass });
    if (error) return Alert.alert('Não deu certo', error.message);
    if (!data.session) Alert.alert('Confirme seu e-mail', 'Abra o link enviado e depois toque em Entrar.');
    setPass('');
  }
  async function favorite() {
    const { error } = await db.from('favorites').insert({ name: dest.name, lat: dest.p[0], lon: dest.p[1] });
    setMsg(error ? 'Favorito não salvo.' : 'Salvo nos favoritos.');
  }
  const remove = x => Alert.alert('Apagar item?', x.name, [{ text: 'Cancelar' }, { text: 'Apagar', onPress: async () => { await db.from(x.table).delete().eq('id', x.id); show(x.table); } }]);

  const box = { backgroundColor: c.bg, borderRadius: 20, padding: 12, margin: 8, elevation: 8 };
  const t = { color: c.tx, fontSize: 16 };
  const input = [t, { borderWidth: 1, borderColor: c.mu, borderRadius: 14, padding: 10, marginBottom: 6 }];
  const Btn = ({ label, onPress, soft }) => (
    <TouchableOpacity onPress={onPress} style={{ backgroundColor: soft ? 'transparent' : '#4a35d4', borderRadius: 16, padding: 12, margin: 3, alignItems: 'center' }}>
      <Text style={[t, { color: soft ? c.tx : '#fff', fontWeight: '700' }]}>{label}</Text>
    </TouchableOpacity>);

  return (
    <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {going && <Awake />}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}><WebView ref={web} style={{ flex: 1 }} applicationNameForUserAgent="NaviGo/1.0 (br.com.navigo.app)" source={{ html, baseUrl: 'https://github.com/Wolf-gangSE/NaviGo' }} originWhitelist={['*']}
        onMessage={e => e.nativeEvent.data === 'ok' ? setReady(true) : e.nativeEvent.data === 'drag' ? setFree(true) : setMsg('Mapa não carregou. Verifique a internet e reabra o app.')} /></View>
      <View style={box}>
        {going ? <Text style={[t, { fontSize: 22, fontWeight: '800' }]}>{info?.turn || 'Aguardando GPS…'}</Text>
          : <TextInput style={[t, { padding: 6 }]} placeholder="Para onde?" placeholderTextColor={c.mu} value={q} onChangeText={setQ} onSubmitEditing={find} returnKeyType="search" />}
        {places.map(p => <Btn soft key={p.place_id} label={p.display_name} onPress={() => pick({ name: p.display_name, p: [+p.lat, +p.lon] })} />)}
        {!!msg && <Text onPress={() => setMsg('')} style={{ color: c.mu }}>{msg}</Text>}
      </View>
      <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end' }} pointerEvents="box-none">
        {free && <TouchableOpacity onPress={center} style={[box, { borderRadius: 30, paddingHorizontal: 18 }]}><Text style={[t, { fontWeight: '700' }]}>➤ Recentralizar</Text></TouchableOpacity>}
      </View>
      <View style={box}>
        <Text style={[t, { textAlign: 'center' }]}>{kmh} km/h{info ? `  |  ${fmt(info.left)}, ${mins(info.time)}` : ''}</Text>
        {!going && opts.map((r, i) => <Btn soft={i !== sel} key={i} label={`Rota ${i + 1}: ${mins(r.duration)}, ${fmt(r.distance)}`} onPress={() => setSel(i)} />)}
        {!going && !!opts.length && <><Text style={{ color: c.mu, textAlign: 'center' }}>Tempo sem trânsito ao vivo</Text><Btn label="Iniciar" onPress={start} />{user && <Btn soft label="☆ Favoritar" onPress={favorite} />}<Btn soft label="Cancelar" onPress={() => setOpts([])} /></>}
        {going && <Btn label="Encerrar" onPress={stop} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <Btn label="⚠️ Alertar" onPress={() => open('alerta')} />
          <Btn soft label="👤 Perfil" onPress={() => open('perfil')} />
        </View>
      </View>
      <Modal visible={!!panel} transparent animationType="slide" onRequestClose={() => open()}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}><View style={[box, { maxHeight: '85%' }]}>
          {!db && <Text style={t}>Conta e alertas precisam do Supabase. Preencha src/config.js (veja o README).</Text>}
          {db && !user && <>
            <TextInput style={input} placeholder="E-mail" placeholderTextColor={c.mu} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
            <TextInput style={input} placeholder="Senha (mín. 6)" placeholderTextColor={c.mu} secureTextEntry value={pass} onChangeText={setPass} />
            <Btn label="Entrar" onPress={() => auth('signInWithPassword')} /><Btn soft label="Criar conta" onPress={() => auth('signUp')} /></>}
          {user && panel === 'alerta' && Object.entries(TIPOS).map(([k, v]) => <Btn soft key={k} label={v} onPress={() => report(k)} />)}
          {user && panel === 'perfil' && <>
            <Text style={t}>{user.email}</Text>
            <Btn soft label="Favoritos" onPress={() => show('favorites')} /><Btn soft label="Histórico" onPress={() => show('trips')} />
            <FlatList data={list} keyExtractor={x => x.id} renderItem={({ item: x }) => <Text style={[t, { padding: 10 }]} onPress={() => pick({ name: x.name, p: [x.lat, x.lon] })} onLongPress={() => remove(x)}>{x.name}</Text>} />
            <Btn soft label="Sair" onPress={() => db.auth.signOut()} /></>}
          {panel === 'perfil' && [['Voz', cfg.voz, v => save({ ...cfg, voz: v })], ['Tema escuro', dark, v => save({ ...cfg, tema: v ? 'dark' : 'light' })]].map(([l, v, f]) =>
            <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={t}>{l}</Text><Switch value={v} onValueChange={f} /></View>)}
          <Btn soft label="Fechar" onPress={() => open()} />
        </View></View>
      </Modal>
    </SafeAreaView></SafeAreaProvider>);
}
