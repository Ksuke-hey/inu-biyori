// いぬ日和 Ver.1.9.1 - 中サイズ専用ウィジェット（更新ボタン改善）
// 最初にScriptable上で1回実行し、画像キャッシュを準備してください。
// widget-art-v19.json と同じリポジトリに置いて使います。
// Parameter: 地点名,緯度,経度（空欄ならGPS、失敗時は前回地点→東京）
const BASE = 'https://ksuke-hey.github.io/inu-biyori/';
const VER = 19; // サーバー上の既存画像データのバージョン
const BG = '#f8efdf';
const INK = '#503b2b';
const MUTED = '#806a55';

const fm = FileManager.local();
const dir = fm.documentsDirectory();
const weatherCache = fm.joinPath(dir, 'ito-weather.json');
const cityCache = fm.joinPath(dir, 'ito-city.json');
const artCache = fm.joinPath(dir, 'ito-art-v' + VER + '.json');

let place = {name:'東京', latitude:35.6812, longitude:139.7671};
const gpsCache = fm.joinPath(dir, 'ito-last-gps.json');
const splitArtDir = fm.joinPath(dir, 'ito-art-v19-parts');
const iconFile = fm.joinPath(splitArtDir, 'icons.json');
const artKinds = ['sun','cloud','rain','snow','hot','cold','wind','night','newyear',
  'setsubun','hinamatsuri','valentine','dogday','childrensday','tanabata','summerfestival',
  'moonview','halloween','christmas','newyearseve','sakura','sunflower','autumn',
  'winter','thunder','hydrangea','kotatsu','dawn','sunset','midnight','belly','yawn','secondnap','bedhead','outing','ears','flying','lick','bath','welcome','dinner','seasunset','pajamas','nightsnack','campnight','lateawake','futon','dream'];
let notices = [];
function mark(message) { if (!notices.includes(message)) notices.push(message); }

function readJSON(path) {
  try { return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null; }
  catch (_) { return null; }
}
function saveJSON(path,obj) {
  try { fm.writeString(path,JSON.stringify(obj)); } catch (_) {}
}
function validPlace(p) {
  return p && typeof p.name==='string' && p.name &&
    Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 &&
    Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180;
}
// GPSや市町村名の取得で無期限に待たないようにする。
async function withTimeout(task,ms,label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(task),
      new Promise((_,reject)=>{
        timer=Timer.schedule(ms,false,()=>reject(new Error(label+'時間切れ')));
      })
    ]);
  } finally { if(timer) try { timer.invalidate(); } catch(_) {} }
}

function weather(code) {
  if (code === 0) return ['sun','晴れ'];
  if (code <= 2) return ['partly','晴れ時々曇り'];
  if (code === 3) return ['cloud','曇り'];
  if (code <= 48) return ['fog','霧'];
  if (code >= 95) return ['thunder','雷雨'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return ['snow','雪'];
  return ['rain','雨'];
}
function weatherIcon(code,isDay) {
  const [key]=weather(code);
  if (isDay===0 && key==='sun') return 'moon';
  if (isDay===0 && key==='partly') return 'mooncloud';
  return key;
}
function forecastHour(value, reference) {
  if (!value) return '–';
  const prefix=value.slice(0,10)>reference.slice(0,10)?'翌':'';
  return prefix+Number(value.slice(11,13))+'時';
}
function clothes(t) {
  if (t < 5) return '厚手のダウン';
  if (t < 12) return 'ダウン・コート';
  if (t < 18) return '薄手の上着';
  if (t < 23) return '長袖';
  if (t < 28) return '半袖＋羽織り';
  return '半袖';
}
// いぬ日和 v1.9: shared illustration selection (Web + Scriptable).
// Local date/time is based on the selected location, not the device timezone.
const ITO_MOON_DATES={2026:'09-25',2027:'09-15',2028:'10-03',2029:'09-22',2030:'09-12',2031:'10-01',2032:'09-19',2033:'09-08',2034:'09-27',2035:'09-16',2036:'10-04',2037:'09-24',2038:'09-13',2039:'10-02',2040:'09-21',2041:'09-10',2042:'09-28',2043:'09-17',2044:'10-05',2045:'09-25',2046:'09-15',2047:'10-04',2048:'09-22',2049:'09-11',2050:'09-30'};
function itoLocalTime(d,now=Date.now()) {
  return Number.isFinite(d.utc_offset_seconds)?new Date(now+d.utc_offset_seconds*1000).toISOString().slice(0,16):d.current.time.slice(0,16);
}
function itoMinute(t) {return typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)?Number(t.slice(11,13))*60+Number(t.slice(14,16)):NaN;}
function itoEvent(date) {
  const y=Number(date.slice(0,4)), md=date.slice(5), n=Number(md.replace('-',''));
  if(n>=101&&n<=107)return 'newyear';
  // In 2026–2050, Setsubun is Feb 2 in years congruent to 1 mod 4, otherwise Feb 3.
  if(n===(y>=2026&&y<=2050&&y%4===1?202:203))return 'setsubun';
  if(n===214)return 'valentine'; if(n===303)return 'hinamatsuri'; if(n===505)return 'childrensday'; if(n===707)return 'tanabata';
  if(n>=810&&n<=816)return 'summerfestival'; // provisional annual festival period
  if(ITO_MOON_DATES[y]===md)return 'moonview'; // 2033 date provisional; table ends in 2050
  if(n>=1025&&n<=1031)return 'halloween'; if(n===1101)return 'dogday';
  if(n>=1220&&n<=1225)return 'christmas'; if(n===1231)return 'newyearseve';
  return null;
}
function itoSeason(date) {
  const n=Number(date.slice(5).replace('-',''));
  if(n>=320&&n<=415)return 'sakura'; if(n>=601&&n<=715)return 'hydrangea';
  if(n>=716&&n<=831)return 'sunflower'; if(n>=1015&&n<=1130)return 'autumn';
  if(n>=1201||n<=229)return 'winter'; return null;
}
function itoRoll(date,minute) {
  // Identical pseudo-random value in each local half-hour, independent of GPS jitter.
  const key='ito-v17:'+date+':'+Math.floor(minute/30);let h=2166136261;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;
  return (h>>>0)/4294967296;
}
function itoNormal(c) {
  const code=c.weather_code;
  if(code>=95)return 'thunder';
  if(Number.isFinite(c.apparent_temperature)&&c.apparent_temperature<=0)return 'kotatsu';
  if((code>=71&&code<=77)||code===85||code===86)return 'snow';
  if(code>=51)return 'rain'; if(!c.is_day)return 'night';
  if(c.wind_speed_10m>=10)return 'wind'; if(c.apparent_temperature>=30)return 'hot'; if(c.apparent_temperature<=5)return 'cold';
  return code<=2?'sun':'cloud';
}
const ITO_RARE={"dawn":[["yawn",500],["secondnap",300],["bedhead",200]],"day":[["outing",150],["ears",150],["flying",75],["lick",75],["bath",25],["belly",25]],"sunset":[["welcome",500],["dinner",300],["seasunset",200]],"night":[["pajamas",500],["nightsnack",300],["campnight",200]],"midnight":[["lateawake",500],["futon",300],["dream",200]]};
function itoRare(period,r) {
  let end=0;
  for(const [kind,weight] of ITO_RARE[period]||[]){end+=weight;if(r<end/10000)return kind;}
  return null;
}
function itoKind(d,now=Date.now(),rollOverride) {
  const c=d.current,a=d.daily||{},local=itoLocalTime(d,now),date=local.slice(0,10),m=itoMinute(local);
  const event=itoEvent(date);if(event)return event;
  const i=(a.time||[]).indexOf(date);
  const rise=itoMinute((a.sunrise||[])[i]),set=itoMinute((a.sunset||[])[i]);
  let period='day';
  if(m>=1380)period='midnight';
  else if(Number.isFinite(rise)&&Number.isFinite(set)&&rise+60<set-60){
    if(m<rise-30)period='midnight';else if(m<rise+60)period='dawn';
    else if(m>=set+30)period='night';else if(m>=set-60)period='sunset';
  }else if(!c.is_day){period=m<360?'midnight':'night';}
  const r=rollOverride===undefined?itoRoll(date,m):rollOverride;
  const rare=itoRare(period,r);if(rare)return rare;
  if(period!=='day')return period;
  const season=itoSeason(date);if(season&&r<.35)return season;
  return itoNormal(c);
}


const temp = n => Number.isFinite(n) ? Math.round(n) + '°' : '–';

// Apple's native reverse geocoder: use municipality fields only, never a street/address.
function municipalityName(mark) {
  if(!mark) return '';
  const raw=[mark.locality,mark.postalAddress&&mark.postalAddress.city,mark.subAdministrativeArea];
  const names=raw.filter(v=>typeof v==='string'&&v.trim()).map(v=>{
    let name=v.trim();
    if(mark.administrativeArea&&name.startsWith(mark.administrativeArea)&&name!==mark.administrativeArea)
      name=name.slice(mark.administrativeArea.length).trim();
    if(name.includes('郡')) name=name.slice(name.lastIndexOf('郡')+1).trim();
    return name;
  });
  // In designated cities, display the city rather than its ward.
  for(const n of names) {
    if(n.endsWith('市')) return n;
    const hit=n.match(/^(.+?市).+区$/);
    if(hit) return hit[1];
  }
  return names.find(n=>/[区町村]$/.test(n)) || names[0] || '';
}
async function resolveMunicipality(p) {
  try {
    if(fm.fileExists(cityCache)) {
      const old=JSON.parse(fm.readString(cityCache));
      // Cache by nearby location and time; no street-level address is stored.
      if(old.name&&Date.now()-old.at<24*3600000&&
        Math.abs(old.latitude-p.latitude)<.005&&Math.abs(old.longitude-p.longitude)<.005)
        return old.name;
    }
  } catch(_) {}
  try {
    const marks=await withTimeout(()=>Location.reverseGeocode(p.latitude,p.longitude,'ja-JP'),config.runsInWidget?2000:5000,'市町村名');
    const name=municipalityName(marks&&marks[0]);
    if(name) {
      try {fm.writeString(cityCache,JSON.stringify({name,latitude:p.latitude,longitude:p.longitude,at:Date.now()}));}catch(_){}
      return name;
    }
  } catch(_) {}
  return '現在地';
}
async function getPlace() {
  if (args.widgetParameter) {
    const [name, lat, lon] = args.widgetParameter.split(',').map(v=>v.trim());
    const selected={name,latitude:Number(lat),longitude:Number(lon)};
    if(name&&lat&&lon&&validPlace(selected)) { place=selected; return; }
    mark('地点設定エラー'); return;
  }
  // 以前の正常なGPS地点を初期値として利用。固定地点の予報は使わない。
  const last = [readJSON(gpsCache),readJSON(cityCache)].find(validPlace);
  const fallback = validPlace(last) ? {name:last.name,latitude:last.latitude,longitude:last.longitude} : null;
  try {
    Location.setAccuracyToKilometer();
    const p=await withTimeout(()=>Location.current(),config.runsInWidget?4500:15000,'GPS');
    const current={name:'現在地',latitude:p.latitude,longitude:p.longitude};
    if(!validPlace(current)) throw new Error('GPS');
    // 位置情報を取れた時は市町村名が未取得でも現在地で天気を取得する。
    place=current;
    if(fallback && Math.abs(fallback.latitude-current.latitude)<.005 &&
      Math.abs(fallback.longitude-current.longitude)<.005 && fallback.name!=='現在地') {
      place.name=fallback.name;
    } else {
      place.name=await resolveMunicipality(place);
    }
    saveJSON(gpsCache,{...place,at:Date.now()});
  } catch(e) {
    if(fallback) { place=fallback; mark('前回地点'); }
    else mark('GPS不可・東京');
    console.log('GPS fallback: '+String(e));
  }
}
async function getWeather() {
  try {
    const endpoint = 'https://api.open-meteo.com/v1/forecast?latitude='
      + place.latitude + '&longitude=' + place.longitude
      + '&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m'
      + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day'
      + '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset'
      + '&timezone=auto&wind_speed_unit=ms&forecast_days=2';
    const r = new Request(endpoint);
    r.timeoutInterval = config.runsInWidget ? 8 : 12;
    const data = await r.loadJSON();
    if (!data.current || !data.hourly || !data.daily) throw new Error('API');
    try { fm.writeString(weatherCache, JSON.stringify({p:place,d:data})); } catch (_) {}
    return data;
  } catch (error) {
    if (!fm.fileExists(weatherCache)) throw error;
    const old = JSON.parse(fm.readString(weatherCache));
    if (Math.abs(old.p.latitude-place.latitude)>.01 ||
        Math.abs(old.p.longitude-place.longitude)>.01) throw error;
    mark('保存済み予報');
    console.log('Weather cache used');
    return old.d;
  }
}
function validArt(art) {
  return art && art.version === VER && art.background === BG && art.images && art.icons;
}
function partPath(kind) {return fm.joinPath(splitArtDir,kind+'.b64');}
function readArtPart(kind) {
  try {
    if(!fm.fileExists(partPath(kind)))return null;
    const icons=readJSON(iconFile);
    if(!icons || !icons.sun || !icons.rain)return null;
    const img=Image.fromData(Data.fromBase64String(fm.readString(partPath(kind))));
    return img?{dog:img,icons}:null;
  } catch(_) {return null;}
}
function allPartsReady() {
  return fm.fileExists(iconFile) && artKinds.every(k=>fm.fileExists(partPath(k)));
}
async function getArt(kind) {
  const cached=readArtPart(kind);
  // ふだんのウィジェット実行では選択画像と小さなアイコンだけを読む。
  if(cached && (config.runsInWidget || allPartsReady())) return cached;

  // 初回のアプリ実行で既存の全画像データから個別キャッシュを準備。
  // 新バージョンの画像データを使用。
  let art=readJSON(artCache);
  if(!validArt(art) || !art.images[kind]) {
    const r=new Request(BASE+'widget-art-v19.json?v='+VER);
    r.timeoutInterval=config.runsInWidget?6:25;
    art=await r.loadJSON();
    if(!validArt(art) || !art.images[kind])throw new Error('イラストデータ');
    saveJSON(artCache,art);
  }
  try {
    if(!fm.fileExists(splitArtDir))fm.createDirectory(splitArtDir,true);
    fm.writeString(iconFile,JSON.stringify(art.icons));
    // ウィジェットが先に実行された場合は今回の1枚だけ保存。
    const keys=config.runsInWidget?[kind]:artKinds;
    for(const k of keys)if(typeof art.images[k]==='string')fm.writeString(partPath(k),art.images[k]);
    console.log(config.runsInWidget?'Art part cached':'Art cache prepared: '+keys.length);
  } catch(e) {console.log('Art split cache: '+String(e));}
  const img=Image.fromData(Data.fromBase64String(art.images[kind]));
  if(!img)throw new Error('イラスト画像');
  return {dog:img,icons:art.icons};
}

function footerTime(data) {
  const local=itoLocalTime(data);
  const c=data.current.time;
  const date=c.slice(0,10)===local.slice(0,10)?'':c.slice(5,10).replace('-','/')+' ';
  return '気象 '+date+c.slice(11,16)+' / 更新 '+local.slice(11,16);
}

// 緑色の更新ボタン。文字と背景を含むスタック全体をタップ可能にする。
function addRefreshButton(parent) {
  const control=parent.addStack();
  control.layoutHorizontally();
  control.centerAlignContent();
  control.size=new Size(62,24);
  control.setPadding(3,6,3,6);
  control.backgroundColor=new Color('#607d5d');
  control.cornerRadius=9;
  control.addSpacer();
  const glyph=control.addText('↻ 更新');
  glyph.font=Font.boldSystemFont(11);
  glyph.textColor=new Color('#ffffff');
  glyph.lineLimit=1;
  glyph.minimumScaleFactor=.85;
  control.addSpacer();
  try {
    if(typeof control.setAction==='function') {
      control.setAction('天気を更新',{id:'refresh'});
      return true;
    }
  } catch(e) {console.log('Refresh action unavailable: '+String(e));}
  // 旧Scriptableでインタラクティブアクションが使えない場合はスクリプトを開いて実行。
  try {control.url=URLScheme.forRunningScript();return true;}
  catch(e) {console.log('Refresh URL unavailable: '+String(e));return false;}
}

function makeWidget(data, artwork, artMissing) {
  const c = data.current, h = data.hourly, a = data.daily;
  const [, label] = weather(c.weather_code);
  let i = h.time.findIndex(t => t >= c.time.slice(0,13)+':00');
  if (i < 0) i = 0;
  const probs = h.precipitation_probability.slice(i,i+12).filter(Number.isFinite);
  const prob = probs.length ? Math.max(...probs) : null;
  const umbrella = prob === null ? '傘：予報なし' : prob >= 50 ? '傘が必要' : prob >= 30 ? '折りたたみ傘' : '傘は不要';

  // 中サイズの縦横比に合わせ、カード全体に3カラムを配置。
  // 背景、イラスト、文字を同じキャンバスに描き、余白の偏りを防ぐ。
  const w = new ListWidget();
  w.setPadding(0,9,5,9);
  w.backgroundColor = new Color(BG);
  w.addSpacer();
  const footer=w.addStack();
  footer.layoutHorizontally();
  if(typeof footer.bottomAlignContent==='function')footer.bottomAlignContent();
  const W = 350, H = 164;
  const ctx = new DrawContext();
  ctx.size = new Size(W,H);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  ctx.setFillColor(new Color(BG));
  ctx.fillRect(new Rect(0,0,W,H));

  function t(value,x,y,width,height,fs,bold=false,align='left',color=INK) {
    ctx.setTextColor(new Color(color));
    ctx.setFont(bold ? Font.boldSystemFont(fs) : Font.systemFont(fs));
    if (align === 'center') ctx.setTextAlignedCenter();
    else if (align === 'right') ctx.setTextAlignedRight();
    else ctx.setTextAlignedLeft();
    ctx.drawTextInRect(String(value),new Rect(x,y,width,height));
  }
  const art=artwork&&artwork.dog;
  const iconCache={};
  function drawIcon(key,x,y,width,height) {
    const source=artwork&&artwork.icons&&artwork.icons[key];
    if(source){
      const img=iconCache[key]||(iconCache[key]=Image.fromData(Data.fromBase64String(source)));
      if(img){
        const scale=Math.min(width/img.size.width,height/img.size.height);
        const aw=img.size.width*scale,ah=img.size.height*scale;
        ctx.drawImageInRect(img,new Rect(x+(width-aw)/2,y+(height-ah)/2,aw,ah));
        return;
      }
    }
    // If artwork fails to download, show an understandable weather symbol.
    const fallback={sun:'☀',partly:'⛅',cloud:'☁',fog:'≋',rain:'☂',snow:'❄',thunder:'⚡',moon:'☾',mooncloud:'☾',coat:'🧥',jacket:'🧥',shirt:'👕',umbrella:'☂',folded:'☂'};
    t(fallback[key]||'–',x,y,width,height,Math.min(width,height)*.75,false,'center');
  }
  // 左：犬のイラスト。画像の縦横比を保持、境界は紙色にフェード済み。
  if (art) {
    const area = {x:3,y:5,w:126,h:153};
    const scale = Math.min(area.w/art.size.width,area.h/art.size.height);
    const aw=art.size.width*scale, ah=art.size.height*scale;
    ctx.drawImageInRect(art,new Rect(area.x+(area.w-aw)/2,area.y+(area.h-ah)/2,aw,ah));
  } else {
    t('🐾',9,49,112,60,43,false,'center');
  }

  // 中央：現在地・現在の天気
  const placeLabel=Array.from(String(place.name));
  t(placeLabel.length>9?placeLabel.slice(0,8).join('')+'…':place.name,130,9,79,17,placeLabel.length>6?9:11,true);
  drawIcon(weatherIcon(c.weather_code,c.is_day),129,25,34,29);
  const displayTemp=temp(c.temperature_2m);
  t(displayTemp,128,50,82,47,displayTemp.length>3?32:38,true);
  t('体感 '+temp(c.apparent_temperature),130,95,78,18,12);
  t(label,130,114,78,18,label.length>5?10:12);
  t('↑'+temp(a.temperature_2m_max[0])+' ↓'+temp(a.temperature_2m_min[0]),130,133,79,18,11);

  // 右：4つの3時間ごとの予報を右端まで均等に表示。
  const start=213, step=32;
  for(let j=0;j<4;j++) {
    const k=i+j*3, x=start+j*step;
    const hour=h.time[k];
    const symbol=Number.isFinite(h.weather_code[k])?weatherIcon(h.weather_code[k],h.is_day&&h.is_day[k]):'missing';
    const hourLabel=forecastHour(hour,c.time);
    t(hourLabel,x,11,step,17,hourLabel.length>3?9.5:11,false,'center',MUTED);
    drawIcon(symbol,x+1,28,step-2,30);
    t(temp(h.temperature_2m[k]),x,59,step,20,14,true,'center');
  }
  ctx.setFillColor(new Color('#e3d5be'));
  ctx.fillRect(new Rect(216,83,122,0.65));
  drawIcon(c.apparent_temperature<12?'coat':c.apparent_temperature<23?'jacket':'shirt',215,90,22,24);
  t(clothes(c.apparent_temperature),238,93,104,22,12,true);
  drawIcon(prob!==null&&prob<50?'folded':'umbrella',215,114,22,24);
  t(umbrella,238,117,104,21,12,true);
  // Attribution is drawn as a small, separately tappable native text element below.

  w.backgroundImage = ctx.getImage();
  footer.addSpacer();
  if(artMissing)mark('画像未取得');
  const message=(notices.length?notices.join('・')+' ':'')+footerTime(data);
  const stamp=footer.addText(message);
  stamp.font=Font.systemFont(8);
  stamp.textColor=new Color(MUTED);
  stamp.lineLimit=1;
  stamp.minimumScaleFactor=.75;
  footer.addSpacer(5);
  const source=footer.addText('Open-Meteo');
  source.font=Font.systemFont(8);
  source.textColor=new Color(MUTED);
  source.url='https://open-meteo.com/';
  source.lineLimit=1;
  footer.addSpacer(7);
  addRefreshButton(footer);
  w.url = BASE;
  // 自動更新は30分目安。通信失敗時だけ早めの再試行を希望する。
  w.refreshAfterDate = new Date(Date.now()+(notices.includes('保存済み予報')?10:30)*60000);
  return w;
}
function errorWidget() {
  const w=new ListWidget();
  w.backgroundColor=new Color(BG);
  w.setPadding(11,12,11,12);
  w.url=BASE;
  w.refreshAfterDate=new Date(Date.now()+10*60000);
  w.addSpacer();
  const title=w.addText('天気を取得できません');
  title.font=Font.boldSystemFont(15);
  title.textColor=new Color(INK);
  w.addSpacer(5);
  const desc=w.addText('通信環境を確認して再実行してください。');
  desc.font=Font.systemFont(11);
  desc.textColor=new Color(MUTED);
  w.addSpacer();
  const retry=w.addStack();
  retry.layoutHorizontally();
  retry.addSpacer();
  addRefreshButton(retry);
  retry.addSpacer();
  return w;
}
let widget;
try {
  console.log('Widget start: '+new Date().toISOString()+' / '+(config.runsInWidget?'background':'preview'));
  await getPlace();
  const data = await getWeather();
  let art=null;
  try { art=await getArt(itoKind(data)); }
  catch (_) {
    try {
      const oldPath=fm.joinPath(dir,'ito-art-v14.json');
      let old;
      if(fm.fileExists(oldPath))old=JSON.parse(fm.readString(oldPath));
      else {const r=new Request(BASE+'widget-art.json?v=14');r.timeoutInterval=5;old=await r.loadJSON();}
      let k=itoNormal(data.current);if(k==='thunder')k='rain';if(k==='kotatsu')k='cold';
      if(old&&old.images&&old.images[k])art={dog:Image.fromData(Data.fromBase64String(old.images[k])),icons:old.icons};
      if(art)mark('旧画像');
    } catch (_) {}
  }
  widget = makeWidget(data,art,!art);
} catch (e) {
  console.log(String(e));
  widget = errorWidget();
}
console.log('Widget finished: '+new Date().toISOString()+' / '+notices.join('・'));
// アプリ内プレビューでも完成したwidgetをScriptableに渡す。
Script.setWidget(widget);
if (!config.runsInWidget) await widget.presentMedium();
Script.complete();
