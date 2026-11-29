import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getAppMeta, setAppMeta } from '../database/db';
import { requireNativeModule } from 'expo-modules-core';

const JellyfinNative = requireNativeModule<{ authenticate: (url: string, username: string, password: string, deviceId: string) => Promise<{ status: number; body: string }> }>('JellyfinNative');

type MediaTheme = { bg: string; surface: string; surfaceAlt: string; text: string; textDim: string; border: string; accent: string; textMuted?: string };
type JellyfinItem = {
  Id: string;
  Name: string;
  Type: string;
  Overview?: string;
  ProductionYear?: number;
  CommunityRating?: number;
  ImageTags?: { Primary?: string };
  SeriesName?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
};
type ServerConfig = { url: string; userId: string; token: string; username: string };
const readConfig = (): ServerConfig => {
  try { const raw=getAppMeta('nexus_jellyfin_config'); const parsed=raw?JSON.parse(raw):null; return parsed&&parsed.url&&parsed.userId&&parsed.token?parsed:{url:'',userId:'',token:'',username:''}; }
  catch { return {url:'',userId:'',token:'',username:''}; }
};

type JellyfinHttpResponse = { status: number; data: any };
const jellyfinRequest = (url: string, method: 'GET' | 'POST', headers: Record<string, string>, body?: string): Promise<JellyfinHttpResponse> =>
  new Promise((resolve, reject) => {
    // XMLHttpRequest usa a camada nativa de rede do Android no React Native,
    // evitando o caminho de fetch que apresentava falha na conexão Jellyfin.
    const request = new XMLHttpRequest();
    request.open(method, url, true);
    request.timeout = 10000;
    Object.entries(headers).forEach(([key, value]) => request.setRequestHeader(key, value));
    request.onload = () => {
      let data: any = null;
      try { data = request.responseText ? JSON.parse(request.responseText) : null; }
      catch { reject(new Error('O Jellyfin retornou uma resposta inválida.')); return; }
      resolve({ status: request.status, data });
    };
    request.onerror = () => reject(new Error('Falha de rede ao acessar o servidor Jellyfin. Confira se o endereço está acessível pelo celular.'));
    request.ontimeout = () => reject(new Error('Tempo limite de conexão esgotado. Confira o endereço e se o servidor Jellyfin está ligado.'));
    request.onabort = () => reject(new Error('Conexão com o Jellyfin cancelada.'));
    request.send(body ?? null);
  });

const readJourney = (): any[] => { try { const v=getAppMeta('nexus_media_journey'); const p=v?JSON.parse(v):[]; return Array.isArray(p)?p:[]; } catch { return []; } };
const cleanUrl = (value: string) => {
  let input = value.trim().replace(/^["']|["']$/g, '').trim();
  if (!input) return '';

  // Remove pontos finais digitados por engano no endereço.
  input = input.replace(/\.+$/, '');
  if (!/^https?:\/\//i.test(input)) input = 'http://' + input;

  const match = input.match(/^(https?):\/\/([^/?#]+)(.*)$/i);
  if (!match) return '';

  const protocol = match[1].toLowerCase();
  let authority = match[2].trim();
  const suffix = match[3] || '';

  // Remove ponto final do hostname, inclusive quando a porta já foi informada.
  if (authority.startsWith('[')) {
    const end = authority.indexOf(']');
    if (end !== -1) {
      const host = authority.slice(0, end + 1);
      const port = authority.slice(end + 1).replace(/\.+$/, '');
      authority = host + port;
    }
  } else {
    const colon = authority.lastIndexOf(':');
    const hasPort = colon > -1 && /^\d+$/.test(authority.slice(colon + 1));
    if (hasPort) {
      authority = authority.slice(0, colon).replace(/\.+$/, '') + authority.slice(colon);
    } else {
      authority = authority.replace(/\.+$/, '') + ':8096';
    }
  }

  return (protocol + '://' + authority + suffix).replace(/\/+$/, '');
};

const getConnectionErrorMessage = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error || '');
  if (/UnknownHostException|Unable to resolve host|Network request failed|fetch failed|Failed to fetch/i.test(message)) {
    return 'Endereço IP inválido ou servidor offline. Confira o IP, a porta 8096 e se o celular está na mesma rede Wi-Fi do Jellyfin.';
  }
  return message || 'Verifique o endereço, a rede e se o servidor Jellyfin está ligado.';
};
const authHeader = (token:string) => 'MediaBrowser Client="TvCanaisApp", Device="Android", DeviceId="nexus-media", Version="1.0", Token="'+token+'"';

export default function NexusUniversalSearch({ theme, openConfigOnMount = false, initialQuery = '', initialCategory = 'Todos' }: { theme: MediaTheme; openConfigOnMount?: boolean; initialQuery?: string; initialCategory?: 'Todos' | 'Filmes' | 'Séries' | 'Animes' | 'Novelas' }) {
  const styles = createStyles(theme);
  const savedRaw=readConfig();
  const saved={...savedRaw,url:cleanUrl(savedRaw.url)};
  const [serverUrl,setServerUrl]=useState(saved.url);
  const [username,setUsername]=useState(saved.username);
  const [password,setPassword]=useState('');
  const [config,setConfig]=useState<ServerConfig>(saved);
  const [showConfig,setShowConfig]=useState(openConfigOnMount || !saved.token);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'Todos'|'Filmes'|'Séries'|'Episódios'|'Animes'|'Novelas'>(initialCategory);
  const [results,setResults]=useState<JellyfinItem[]>([]);
  const [loading,setLoading]=useState(false);
  const [searched,setSearched]=useState(false);
  const [selected,setSelected]=useState<JellyfinItem|null>(null);
  useEffect(() => { if (initialQuery) { setQuery(initialQuery); setSearched(false); setSelected(null); } }, [initialQuery]);
  useEffect(() => { setFilter(initialCategory); setSearched(false); setResults([]); }, [initialCategory]);

  const connect=async()=>{
    const url = cleanUrl(serverUrl);
    if (!url) {
      Alert.alert('Endereço inválido', 'Informe um IP ou endereço válido do Jellyfin. Exemplo: 192.168.0.127');
      return;
    }
    if(!username.trim()||!password){Alert.alert('Dados incompletos','Informe seu usuário e sua senha do Jellyfin.');return;}
    setLoading(true);
    try{
      // Login executado pelo módulo Android nativo, reaproveitando o HttpURLConnection
      // usado no aplicativo TV Canais que já autenticava nesse servidor.
      const response = await JellyfinNative.authenticate(url, username.trim(), password, 'nexus-media');
      let data: any = null;
      try { data = response.body ? JSON.parse(response.body) : null; }
      catch { throw new Error('O Jellyfin retornou uma resposta inválida (HTTP '+response.status+').'); }
      if(response.status<200||response.status>=300) throw new Error(response.status===401?'O Jellyfin recusou a autenticação (HTTP 401). Confira se o usuário tem acesso ao servidor.':'O Jellyfin respondeu com HTTP '+response.status+'. '+(data?.Message||'Confira o endereço e as permissões da conta.'));

      if(!data.AccessToken||!data.User?.Id) throw new Error('O servidor não retornou um token de acesso válido.');
      const next={url,userId:data.User.Id,token:data.AccessToken,username:username.trim()};
      setAppMeta('nexus_jellyfin_config',JSON.stringify(next));
      setConfig(next);setPassword('');setShowConfig(false);
      Alert.alert('Jellyfin conectado','Conexão realizada. Agora você pode pesquisar sua biblioteca.');
    } catch (e: unknown) {
      Alert.alert('Não foi possível conectar', getConnectionErrorMessage(e));
    }
    finally{setLoading(false);}
  };

  const disconnect=()=>{
    Alert.alert('Desconectar Jellyfin?','O endereço e o token salvos neste aparelho serão apagados.',[
      {text:'Cancelar',style:'cancel'},
      {text:'Desconectar',style:'destructive',onPress:()=>{const empty={url:'',userId:'',token:'',username:''};setAppMeta('nexus_jellyfin_config',JSON.stringify(empty));setConfig(empty);setServerUrl('');setUsername('');setResults([]);setSelected(null);setSearched(false);setShowConfig(true);}}
    ]);
  };

  const search=async()=>{
    if(!config.token){setShowConfig(true);Alert.alert('Conecte o Jellyfin','Configure o endereço do seu servidor e entre com sua conta.');return;}
    if(!query.trim()){Alert.alert('Digite uma pesquisa','Informe o nome de um filme, série ou episódio.');return;}
    setLoading(true);setSearched(true);setSelected(null);
    try{
      const types=filter==='Filmes'?'Movie':filter==='Séries'||filter==='Animes'||filter==='Novelas'?'Series':filter==='Episódios'?'Episode':'Movie,Series,Episode';
      const params='Recursive=true&SearchTerm='+encodeURIComponent(query.trim())+'&IncludeItemTypes='+encodeURIComponent(types)+'&Fields=Overview,Genres,DateCreated,ProviderIds&ImageTypeLimit=1&EnableImageTypes=Primary,Backdrop&Limit=60';
      const response=await jellyfinRequest(config.url+'/Users/'+encodeURIComponent(config.userId)+'/Items?'+params,'GET',{'Authorization':authHeader(config.token),'X-Emby-Token':config.token,'X-Emby-Authorization':authHeader(config.token),Accept:'application/json'});
      if(response.status===401||response.status===403) throw new Error('A sessão do Jellyfin expirou ou não tem permissão. Desconecte e conecte novamente.');
      if(response.status<200||response.status>=300) throw new Error('Erro ao consultar a biblioteca (HTTP '+response.status+').');
      const data=response.data;
      const found = Array.isArray(data.Items) ? data.Items : [];
      const categoryResults = filter === 'Animes'
        ? found.filter((item: JellyfinItem) => ((item as any).Genres || []).some((g: string) => /anime|animação/i.test(g)) || /anime|naruto|one piece|dragon ball|jujutsu|demon slayer/i.test(item.Name))
        : filter === 'Novelas'
          ? found.filter((item: JellyfinItem) => ((item as any).Genres || []).some((g: string) => /soap|telenovela|novela/i.test(g)) || /novela|capítulo/i.test(item.Name))
          : found;
      setResults(categoryResults);
    }catch(e:any){Alert.alert('Falha na busca',e?.message||'Verifique se o servidor está online.');setResults([]);}
    finally{setLoading(false);}
  };

  const imageUrl=(item:JellyfinItem)=>item.ImageTags?.Primary?config.url+'/Items/'+item.Id+'/Images/Primary?maxWidth=260&tag='+encodeURIComponent(item.ImageTags.Primary)+'&api_key='+encodeURIComponent(config.token):'';
  const addToJourney=(item:JellyfinItem)=>{
    const items=readJourney();
    if(items.some(x=>String(x.jellyfinId||'')===String(item.Id))){Alert.alert('Já está na jornada','Esse conteúdo já foi adicionado.');return;}
    const category=item.Type==='Movie'?'Filme':item.Type==='Episode'?'Série':/anime/i.test(item.Name)?'Anime':'Série';
    const title=item.Type==='Episode'&&item.SeriesName?item.SeriesName+' — '+item.Name:item.Name;
    const next={id:String(Date.now()),title,category,status:'Quero assistir',season:item.ParentIndexNumber?String(item.ParentIndexNumber):'',episode:item.IndexNumber?String(item.IndexNumber):'',rating:'',notes:'Adicionado pela biblioteca Jellyfin • ID: '+item.Id,updatedAt:Date.now(),jellyfinId:item.Id};
    setAppMeta('nexus_media_journey',JSON.stringify([next,...items]));
    Alert.alert('Adicionado à Minha Jornada',title+' foi salvo na sua lista.');
  };

  const typeLabel=(type:string)=>type==='Movie'?'Filme':type==='Series'?'Série':type==='Episode'?'Episódio':type;
  return <ScrollView style={styles.root} contentContainerStyle={{paddingBottom:30}} keyboardShouldPersistTaps="handled">
    <Text style={styles.kicker}>NEXUS MEDIA • SUA BIBLIOTECA</Text>
    <Text style={styles.title}>Buscar no Jellyfin</Text>
    <Text style={styles.copy}>Pesquise somente os filmes, séries e episódios disponíveis no seu servidor Jellyfin. Não usamos TMDB, IMDb nem catálogos externos.</Text>
    <View style={styles.connection}>
      <View style={{flex:1}}><Text style={styles.connectionTitle}>{config.token?'● Jellyfin conectado':'○ Jellyfin não conectado'}</Text><Text style={styles.connectionSub}>{config.token?config.url:'Configure seu servidor para começar'}</Text></View>
      <TouchableOpacity onPress={()=>setShowConfig(v=>!v)} style={styles.smallButton}><Text style={styles.smallButtonText}>{showConfig?'Fechar':'Configurar'}</Text></TouchableOpacity>
    </View>
    {showConfig?<View style={styles.config}>
      <Text style={styles.configTitle}>Conectar ao seu servidor</Text>
      <Text style={styles.configCopy}>Use o endereço local ou remoto do seu Jellyfin, por exemplo http://192.168.0.10:8096. O celular precisa conseguir acessar esse endereço. Sua senha é usada apenas para autenticar e não é salva pelo Nexus.</Text>
      <TextInput value={serverUrl} onChangeText={setServerUrl} placeholder="Endereço do servidor (ex.: http://192.168.0.10:8096)" placeholderTextColor={theme.textDim} autoCapitalize="none" keyboardType="url" style={styles.input}/>
      <TextInput value={username} onChangeText={setUsername} placeholder="Usuário Jellyfin" placeholderTextColor={theme.textDim} autoCapitalize="none" style={styles.input}/>
      <TextInput value={password} onChangeText={setPassword} placeholder="Senha Jellyfin" placeholderTextColor={theme.textDim} secureTextEntry style={styles.input}/>
      <TouchableOpacity onPress={connect} disabled={loading} style={styles.primary}><Text style={styles.primaryText}>{loading?'Conectando…':'Conectar Jellyfin'}</Text></TouchableOpacity>
      {!!config.token&&<TouchableOpacity onPress={disconnect} style={styles.disconnect}><Text style={styles.disconnectText}>Desconectar e apagar acesso salvo</Text></TouchableOpacity>}
    </View>:null}
    <View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" placeholder="Buscar na sua biblioteca…" placeholderTextColor={theme.textDim} style={styles.searchInput}/><TouchableOpacity onPress={search} disabled={loading} style={styles.searchButton}><Text style={styles.searchButtonText}>⌕</Text></TouchableOpacity></View>
    <View style={styles.filters}>{(['Todos','Filmes','Séries','Animes','Novelas','Episódios'] as const).map(x=><TouchableOpacity key={x} onPress={()=>setFilter(x)} style={[styles.filter,x===filter&&styles.filterActive]}><Text style={[styles.filterText,x===filter&&styles.filterTextActive]}>{x}</Text></TouchableOpacity>)}</View>
    {loading?<View style={styles.loading}><ActivityIndicator color={theme.accent}/><Text style={styles.copy}>Consultando seu Jellyfin…</Text></View>:null}
    {searched&&!loading?<Text style={styles.section}>RESULTADOS • {results.length}</Text>:null}
    {results.map(item=><TouchableOpacity key={item.Id} onPress={()=>setSelected(item)} style={styles.result}>
      {imageUrl(item)?<Image source={{uri:imageUrl(item)}} style={styles.poster}/>:<View style={[styles.poster,styles.noPoster]}><Text style={{fontSize:22}}>🎬</Text></View>}
      <View style={{flex:1}}><Text style={styles.resultTitle}>{item.Name}</Text><Text style={styles.meta}>{typeLabel(item.Type)}{item.ProductionYear?' • '+item.ProductionYear:''}{typeof item.CommunityRating==='number'?' • ★ '+item.CommunityRating.toFixed(1):''}</Text><Text numberOfLines={3} style={styles.overview}>{item.Overview||'Sem sinopse cadastrada no Jellyfin.'}</Text><Text style={styles.detailLink}>Ver detalhes ›</Text></View>
    </TouchableOpacity>)}
    {searched&&!loading&&!results.length?<View style={styles.empty}><Text style={styles.emptyTitle}>Nenhum resultado encontrado</Text><Text style={styles.copy}>Esse título não foi localizado na biblioteca do Jellyfin. Confira se a mídia foi adicionada ao servidor e tente outro nome.</Text></View>:null}
    {selected?<View style={styles.detail}>
      <TouchableOpacity onPress={()=>setSelected(null)} style={styles.close}><Text style={styles.detailLink}>Fechar ✕</Text></TouchableOpacity>
      <Text style={styles.detailTitle}>{selected.Name}</Text><Text style={styles.meta}>{typeLabel(selected.Type)}{selected.ProductionYear?' • '+selected.ProductionYear:''}</Text>
      {imageUrl(selected)?<Image source={{uri:imageUrl(selected)}} style={styles.detailPoster} resizeMode="cover"/>:null}
      <Text style={styles.overviewFull}>{selected.Overview||'Sinopse não cadastrada no Jellyfin.'}</Text>
      <TouchableOpacity onPress={()=>addToJourney(selected)} style={styles.addButton}><Text style={styles.addText}>＋ Adicionar à Minha Jornada</Text></TouchableOpacity>
    </View>:null}
    <Text style={styles.foot}>O Nexus consulta apenas seu servidor Jellyfin. Capas, sinopses e avaliações dependem dos metadados existentes na biblioteca. A reprodução continuará sendo feita pelo Jellyfin ou por um player compatível.</Text>
  </ScrollView>;
}
const createStyles = (theme: MediaTheme) => StyleSheet.create({
 root:{flex:1},kicker:{color:theme.accent,fontSize:9,fontWeight:'900',letterSpacing:1.2,marginBottom:7},title:{color:theme.text,fontSize:25,fontWeight:'900'},copy:{color:theme.textDim,fontSize:11,lineHeight:17,marginTop:6,marginBottom:12},connection:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:13,padding:12,marginBottom:12},connectionTitle:{color:theme.text,fontSize:12,fontWeight:'900'},connectionSub:{color:theme.textDim,fontSize:9,marginTop:4},smallButton:{backgroundColor:theme.surfaceAlt,paddingHorizontal:12,paddingVertical:9,borderRadius:9},smallButtonText:{color:theme.text,fontSize:10,fontWeight:'900'},config:{backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:13,padding:12,marginBottom:14},configTitle:{color:theme.text,fontSize:13,fontWeight:'900'},configCopy:{color:theme.textDim,fontSize:10,lineHeight:15,marginTop:7,marginBottom:10},input:{color:theme.text,backgroundColor:theme.bg,borderWidth:1,borderColor:theme.border,borderRadius:10,padding:11,fontSize:11,marginBottom:8},primary:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#D1D5DB',borderRadius:10,padding:12,alignItems:'center',marginTop:2},primaryText:{color:'#111827',fontSize:11,fontWeight:'900'},disconnect:{alignItems:'center',padding:9,marginTop:5},disconnectText:{color:'#FCA5A5',fontSize:10,fontWeight:'800'},searchRow:{flexDirection:'row',gap:8,marginBottom:10},searchInput:{flex:1,color:theme.text,backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:12,paddingHorizontal:13,paddingVertical:12,fontSize:12},searchButton:{width:48,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#D1D5DB',borderRadius:12,alignItems:'center',justifyContent:'center'},searchButtonText:{color:'#111827',fontSize:24},filters:{flexDirection:'row',flexWrap:'wrap',gap:6,marginBottom:14},filter:{paddingHorizontal:10,paddingVertical:7,borderRadius:18,backgroundColor:theme.surfaceAlt,borderWidth:1,borderColor:theme.border},filterActive:{backgroundColor:'#F3F4F6',borderColor:'#D1D5DB'},filterText:{color:theme.textMuted,fontSize:9,fontWeight:'700'},filterTextActive:{color:'#111827'},loading:{alignItems:'center',padding:20},section:{color:theme.textMuted,fontSize:10,fontWeight:'900',letterSpacing:1.2,marginBottom:10},result:{flexDirection:'row',gap:11,backgroundColor:theme.surfaceAlt,borderWidth:1,borderColor:theme.border,borderRadius:12,padding:10,marginBottom:9},poster:{width:76,height:112,borderRadius:8,backgroundColor:theme.surfaceAlt},noPoster:{alignItems:'center',justifyContent:'center'},resultTitle:{color:theme.text,fontSize:13,fontWeight:'900'},meta:{color:theme.accent,fontSize:9,marginTop:4},overview:{color:theme.textMuted,fontSize:10,lineHeight:15,marginTop:7},detailLink:{color:theme.accent,fontSize:10,fontWeight:'900',marginTop:7},empty:{padding:22,alignItems:'center',backgroundColor:theme.surfaceAlt,borderRadius:13},emptyTitle:{color:theme.text,fontWeight:'900',fontSize:14},detail:{backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:15,padding:14,marginTop:12},close:{alignItems:'flex-end'},detailTitle:{color:theme.text,fontSize:19,fontWeight:'900',marginTop:4},detailPoster:{width:130,height:190,borderRadius:10,marginTop:12,alignSelf:'center'},overviewFull:{color:theme.textMuted,fontSize:11,lineHeight:17,marginTop:12},addButton:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#D1D5DB',borderRadius:10,padding:12,alignItems:'center',marginTop:14},addText:{color:'#111827',fontSize:11,fontWeight:'900'},foot:{color:theme.textDim,fontSize:9,lineHeight:15,marginTop:18}
});
