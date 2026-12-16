// いと日和 Ver.1.7 - 中サイズ専用ウィジェット
// widget-art-v17.json と同じリポジトリに置いて使います。
// Parameter: 地点名,緯度,経度（空欄ならGPS、取得失敗時は東京）
const BASE = 'https://ksuke-hey.github.io/inu-biyori/';
const VER = 17;
const BG = '#f8efdf';
const INK = '#503b2b';
const MUTED = '#806a55';

const fm = FileManager.local();
const dir = fm.documentsDirectory();
const weatherCache = fm.joinPath(dir, 'ito-weather.json');
const cityCache = fm.joinPath(dir, 'ito-city.json');
const artCache = fm.joinPath(dir, 'ito-art-v' + VER + '.json');

let place = {name:'東京', latitude:35.6812, longitude:139.7671};
let notice = '';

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
// いと日和 v1.7: shared illustration selection (Web + Scriptable).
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
function itoKind(d,now=Date.now(),rollOverride) {
  const c=d.current,a=d.daily||{},local=itoLocalTime(d,now),date=local.slice(0,10),m=itoMinute(local);
  const event=itoEvent(date);if(event)return event;
  const i=(a.time||[]).indexOf(date);
  const rise=itoMinute((a.sunrise||[])[i]),set=itoMinute((a.sunset||[])[i]);
  if(m>=1380)return 'midnight';
  if(Number.isFinite(rise)&&Number.isFinite(set)&&rise+60<set-60){
    if(m<rise-30)return 'midnight'; if(m<rise+60)return 'dawn';
    if(m>=set+30)return 'night'; if(m>=set-60)return 'sunset';
  }else if(!c.is_day){return m<360?'midnight':'night';}
  const r=rollOverride===undefined?itoRoll(date,m):rollOverride;
  if(r<.05)return 'belly';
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
    const marks=await Location.reverseGeocode(p.latitude,p.longitude,'ja-JP');
    const name=municipalityName(marks&&marks[0]);
    if(name) {
      try {fm.writeString(cityCache,JSON.stringify({name,latitude:p.latitude,longitude:p.longitude,at:Date.now()}));}catch(_){}
      return name;
    }
  } catch(_) {}
  return '現在地';
}
async function getPlace() {
  try {
    if (args.widgetParameter) {
      const [name, lat, lon] = args.widgetParameter.split(',');
      if (!name || !lat || !lon || !Number.isFinite(+lat) ||
          !Number.isFinite(+lon) || Math.abs(+lat)>90 || Math.abs(+lon)>180)
        throw new Error('地点設定');
      place = {name, latitude:+lat, longitude:+lon};
    } else {
      Location.setAccuracyToKilometer();
      const p = await Location.current();
      place = {name:'現在地', latitude:p.latitude, longitude:p.longitude};
      place.name = await resolveMunicipality(place);
    }
  } catch (_) {
    notice = '位置取得失敗・東京';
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
    r.timeoutInterval = 12;
    const data = await r.loadJSON();
    if (!data.current || !data.hourly || !data.daily) throw new Error('API');
    try { fm.writeString(weatherCache, JSON.stringify({p:place,d:data})); } catch (_) {}
    return data;
  } catch (error) {
    if (!fm.fileExists(weatherCache)) throw error;
    const old = JSON.parse(fm.readString(weatherCache));
    if (Math.abs(old.p.latitude-place.latitude)>.01 ||
        Math.abs(old.p.longitude-place.longitude)>.01) throw error;
    notice = '保存済み予報';
    return old.d;
  }
}
function validArt(art) {
  return art && art.version === VER && art.background === BG && art.images && art.icons;
}
async function getArt(kind) {
  // 31種類をまとめて取得してキャッシュ。元のWebアプリ画像は変更しない。
  let art;
  try {
    if (fm.fileExists(artCache)) {
      const saved = JSON.parse(fm.readString(artCache));
      if (validArt(saved) && saved.images[kind]) art = saved;
    }
  } catch (_) {}
  if (!art) {
    const r = new Request(BASE + 'widget-art-v17.json?v=' + VER);
    r.timeoutInterval = 15;
    art = await r.loadJSON();
    if (!validArt(art) || !art.images[kind]) throw new Error('イラストデータ');
    try { fm.writeString(artCache, JSON.stringify(art)); } catch (_) {}
  }
  const img = Image.fromData(Data.fromBase64String(art.images[kind]));
  if (!img) throw new Error('イラスト画像');
  return {dog:img,icons:art.icons};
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
  // 左：いとのイラスト。画像の縦横比を保持、境界は紙色にフェード済み。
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

  const w = new ListWidget();
  w.setPadding(0,9,5,9);
  w.backgroundColor = new Color(BG);
  w.backgroundImage = ctx.getImage();
  w.addSpacer();
  const footer=w.addStack();
  footer.layoutHorizontally();
  footer.addSpacer();
  const stamp=footer.addText((notice||(artMissing?'画像未取得':''))+' '+c.time.slice(11)+'更新');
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
  w.url = BASE;
  w.refreshAfterDate = new Date(Date.now()+30*60000);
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
  return w;
}
let widget;
try {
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
      if(art)notice=notice||'旧画像';
    } catch (_) {}
  }
  widget = makeWidget(data,art,!art);
} catch (e) {
  console.log(String(e));
  widget = errorWidget();
}
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
