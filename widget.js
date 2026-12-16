// いと日和 Ver.1.3 - 中サイズ専用ウィジェット
// widget-art.json と同じリポジトリに置いて使います。
// Parameter: 地点名,緯度,経度（空欄ならGPS、取得失敗時は東京）
const BASE = 'https://ksuke-hey.github.io/inu-biyori/';
const VER = 13;
const BG = '#f8efdf';
const INK = '#503b2b';
const MUTED = '#806a55';

const fm = FileManager.local();
const dir = fm.documentsDirectory();
const weatherCache = fm.joinPath(dir, 'ito-weather.json');
const artCache = fm.joinPath(dir, 'ito-art-v' + VER + '.json');

let place = {name:'東京', latitude:35.6812, longitude:139.7671};
let notice = '';

function weather(code) {
  if (code === 0) return ['☀️','晴れ'];
  if (code <= 2) return ['🌤️','晴れ時々曇り'];
  if (code === 3) return ['☁️','曇り'];
  if (code <= 48) return ['🌫️','霧'];
  if (code >= 95) return ['⛈️','雷雨'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return ['❄️','雪'];
  return ['🌧️','雨'];
}
function clothes(t) {
  if (t < 5) return '厚手のダウン';
  if (t < 12) return 'ダウン・コート';
  if (t < 18) return '薄手の上着';
  if (t < 23) return '長袖';
  if (t < 28) return '半袖＋羽織り';
  return '半袖';
}
function kindFor(c, label) {
  if (label === '雪') return 'snow';
  if (label === '雨' || label === '雷雨') return 'rain';
  if (!c.is_day) return 'night';
  if (c.wind_speed_10m >= 10) return 'wind';
  if (c.apparent_temperature >= 30) return 'hot';
  if (c.apparent_temperature <= 5) return 'cold';
  return c.weather_code <= 2 ? 'sun' : 'cloud';
}
const temp = n => Number.isFinite(n) ? Math.round(n) + '°' : '–';
const shortName = name => {
  const chars = Array.from(String(name));
  return chars.length > 6 ? chars.slice(0,5).join('') + '…' : chars.join('');
};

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
      + '&hourly=temperature_2m,weather_code,precipitation_probability'
      + '&daily=temperature_2m_max,temperature_2m_min'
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
  return art && art.version === VER && art.background === BG && art.images;
}
async function getArt(kind) {
  // 8種類をまとめて取得してキャッシュ。元のWebアプリ画像は変更しない。
  let art;
  try {
    if (fm.fileExists(artCache)) {
      const saved = JSON.parse(fm.readString(artCache));
      if (validArt(saved) && saved.images[kind]) art = saved;
    }
  } catch (_) {}
  if (!art) {
    const r = new Request(BASE + 'widget-art.json?v=' + VER);
    r.timeoutInterval = 10;
    art = await r.loadJSON();
    if (!validArt(art) || !art.images[kind]) throw new Error('イラストデータ');
    try { fm.writeString(artCache, JSON.stringify(art)); } catch (_) {}
  }
  const img = Image.fromData(Data.fromBase64String(art.images[kind]));
  if (!img) throw new Error('イラスト画像');
  return img;
}

function makeWidget(data, art, artMissing) {
  const c = data.current, h = data.hourly, a = data.daily;
  const [icon, label] = weather(c.weather_code);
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
  t(shortName(place.name),130,9,76,17,11,true);
  t(icon,128,26,37,27,22);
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
    const symbol=Number.isFinite(h.weather_code[k])?weather(h.weather_code[k])[0]:'–';
    t(hour ? hour.slice(11,13)+'時' : '–',x,11,step,17,11,false,'center',MUTED);
    t(symbol,x,29,step,28,21,false,'center');
    t(temp(h.temperature_2m[k]),x,59,step,20,14,true,'center');
  }
  ctx.setFillColor(new Color('#e3d5be'));
  ctx.fillRect(new Rect(216,83,122,0.65));
  t('🧥',215,92,23,21,15);
  t(clothes(c.apparent_temperature),238,93,104,22,12,true);
  t('☂️',215,117,23,20,15);
  t(umbrella,238,117,104,21,12,true);
  const source = (notice || (artMissing?'画像未取得':'Open-Meteo'))+' '+c.time.slice(11);
  const stampSize = source.length>20 ? 8 : 9;
  t(source,212,145,131,13,stampSize,false,'right',MUTED);

  const w = new ListWidget();
  w.setPadding(0,0,0,0);
  w.backgroundColor = new Color(BG);
  w.backgroundImage = ctx.getImage();
  w.addSpacer();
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
  try { art=await getArt(kindFor(data.current,weather(data.current.weather_code)[1])); }
  catch (_) {}
  widget = makeWidget(data,art,!art);
} catch (e) {
  console.log(String(e));
  widget = errorWidget();
}
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
