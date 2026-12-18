// いぬ日和 Scriptable Widget — Ver.2.5.0
// 小・中サイズ共通
// Scriptableで一度実行して画像を準備。サイズはiPhone、テーマはアプリの設定画面で選択。
const BASE = 'https://inu-biyori.github.io/inu-biyori/';
const VER = 22; // サーバー上の既存画像データのバージョン
// 2.3.5: beige widget action with native reload fallback.
const widgetTapRefresh=String(args.widgetAction?.id||'')==='refresh';
const widgetExecution=Boolean(config.runsInWidget||widgetTapRefresh);
// いぬ日和 2.2 — プロフィールと記念カード（端末内保存）
// Pure helpers are also used by the Scriptable script.
function cleanBirthday(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
 const x=new Date(s+'T12:00:00Z');return Number.isFinite(+x)&&x.toISOString().slice(0,10)===s?s:'';
}
function normalizeProfiles(raw){
 raw=raw&&typeof raw==='object'?raw:{};
 const person=(p,id)=>{p=p&&typeof p==='object'?p:{};return {id, name:typeof p.name==='string'?p.name.trim().slice(0,40):'',birthday:cleanBirthday(p.birthday),age:p.age!==''&&p.age!=null&&Number.isInteger(+p.age)&&+p.age>=0&&+p.age<=40?+p.age:null};};
 const seen=new Set(),dogs=[];
 for(const p of Array.isArray(raw.dogs)?raw.dogs.slice(0,30):[]){
  if(!p||typeof p!=='object')continue;
  let id=typeof p.id==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(p.id)?p.id:'dog-'+dogs.length;
  if(seen.has(id))continue;seen.add(id);dogs.push(person(p,id));
 }
 return {owner:person(raw.owner,'owner'),dogs};
}
function profileAge(p,date){
 if(p.birthday&&p.birthday<=date){let y=+date.slice(0,4)-+p.birthday.slice(0,4);if(date.slice(5)<p.birthday.slice(5))y--;return y>=0?y:null;}
 return p.age??null;
}
function profileBirthdays(profiles,date){
 const p=normalizeProfiles(profiles),out=[];
 function add(v,role){
  if(!v.name||!v.birthday||v.birthday>date)return;
  const md=v.birthday.slice(5),leap=md==='02-29'&&date.slice(5)==='02-28'&&new Date(Date.UTC(+date.slice(0,4),1,29)).getUTCMonth()!==1;
  if(md===date.slice(5)||leap)out.push({...v,role,age:leap&&v.birthday<=date?+date.slice(0,4)-+v.birthday.slice(0,4):profileAge(v,date),key:'birthday-'+v.id+'-'+date.slice(0,4)});
 }
 p.dogs.forEach(d=>add(d,'dog'));add(p.owner,'owner');return out;
}
function birthdayKind(profiles,date){const q=profileBirthdays(profiles,date);return q.some(p=>p.role==='dog')?'birthday-dog':q.length?'birthday-owner':null;}
function birthdayMessage(profiles,date){const q=profileBirthdays(profiles,date);return q.length?q.map(p=>p.name).join('・')+'、お誕生日おめでとう！':'';}

const BG = '#f8efdf';
const INK = '#503b2b';
const MUTED = '#806a55';

const fm = FileManager.local();
const dir = fm.documentsDirectory();
const oldWeatherCache = fm.joinPath(dir, 'ito-weather.json');
const widgetConfigPath = fm.joinPath(dir,'ito-widget-settings-v21.json');
const widgetThemes=['standard','art','forecast'];
const lifeKeys=['clothes','umbrella','walk','laundry','run','ventilate','stars'];
function normalizeChoice(v,size){
  v=v&&typeof v==='object'?v:{};
  const mode='gps';
  return {theme:widgetThemes.includes(v.theme)?v.theme:'standard',mode,point:null,
    life:[...new Set([...(Array.isArray(v.life)?v.life.filter(k=>lifeKeys.includes(k)):[]),'clothes','umbrella'])].slice(0,2)};
}
function normalizeConfig(v){
  v=v&&typeof v==='object'?v:{};
  return {version:1,profiles:normalizeProfiles(v.profiles),preview:v.preview==='small'?'small':'medium',bias:Number.isFinite(v.bias)?Math.max(-10,Math.min(10,v.bias)):0,small:normalizeChoice(v.small,'small'),medium:normalizeChoice(v.medium,'medium')};
}
let widgetSettings=normalizeConfig(readJSON(widgetConfigPath));
let family=config.widgetFamily==='small'?'small':config.widgetFamily==='medium'?'medium':widgetSettings.preview;
let choice=widgetSettings[family];
let applied=false;
function applyConfig(){
  const q=args.queryParameters||{};
  if(!q.itoConfig)return;
  try{
    let raw;try{raw=JSON.parse(q.itoConfig);}catch(_){raw=JSON.parse(decodeURIComponent(q.itoConfig));}
    if(raw.version!==1||!raw.small||!raw.medium)throw Error('設定の形式');
    widgetSettings=normalizeConfig(raw);
    fm.writeString(widgetConfigPath,JSON.stringify(widgetSettings));
    family=widgetSettings.preview;choice=widgetSettings[family];applied=true;
  }catch(e){mark('設定保存失敗');console.log(String(e));}
}

const cityCache = fm.joinPath(dir, 'ito-city.json');
const artCache = fm.joinPath(dir, 'ito-art-v' + VER + '.json');

let place = {name:'東京', latitude:35.6812, longitude:139.7671};
const gpsCache = fm.joinPath(dir, 'ito-last-gps.json');
const splitArtDir = fm.joinPath(dir, 'ito-art-v22-parts');
const iconFile = fm.joinPath(splitArtDir, 'icons.json');
const artKinds = ['sun','cloud','rain','snow','hot','cold','wind','night','newyear',
  'setsubun','hinamatsuri','valentine','dogday','childrensday','tanabata','summerfestival',
  'moonview','halloween','christmas','newyearseve','sakura','sunflower','autumn',
  'winter','thunder','hydrangea','kotatsu','dawn','sunset','midnight','belly','yawn','secondnap','bedhead','outing','ears','flying','lick','bath','welcome','dinner','seasunset','pajamas','nightsnack','campnight','lateawake','futon','dream','sunbathing','walkwait','cosmos','birthday-dog','birthday-owner'];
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
  if (!Number.isFinite(code)) return ['fog','不明'];
  if (code === 0) return ['sun','晴れ'];
  if (code <= 2) return ['partly','晴れ時々曇り'];
  if (code === 3) return ['cloud','曇り'];
  if (code <= 48) return ['fog','霧'];
  if (code >= 95) return ['thunder','雷雨'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return ['snow','雪'];
  return ['rain','雨'];
}
// 2.4: one-day forecast based on all hourly data, independent of current time.
const DAY_LABELS={sun:'晴れ',cloud:'曇り',rain:'雨',snow:'雪',thunder:'雷雨',fog:'霧',partly:'晴れ時々曇り',unknown:'不明'};
function dailyClass(c){if(!Number.isFinite(c))return null;if(c<=1)return 'sun';if(c<=3)return 'cloud';if(c<=48)return 'fog';if(c>=95)return 'thunder';if((c>=71&&c<=77)||c===85||c===86)return 'snow';return 'rain';}
function dayForecast(data,date){
 const h=data?.hourly||{},a=data?.daily||{},i=(a.time||[]).indexOf(date),fallback=dailyClass(a.weather_code?.[i])||dailyClass(data?.current?.weather_code)||'unknown';
 const rows=(h.time||[]).map((t,j)=>({t,k:dailyClass(h.weather_code?.[j])})).filter(v=>v.t.slice(0,10)===date&&v.k);
 const count=rs=>rs.reduce((o,v)=>(o[v.k]=(o[v.k]||0)+1,o),{}),dominant=rs=>Object.entries(count(rs)).sort((a,b)=>b[1]-a[1]||['thunder','snow','rain','fog','cloud','sun'].indexOf(a[0])-['thunder','snow','rain','fog','cloud','sun'].indexOf(b[0]))[0]?.[0];
 const one=k=>({keys:[k],label:DAY_LABELS[k]||'不明',join:''});
 if(rows.length<6)return one(fallback);
 const am=rows.filter(v=>+v.t.slice(11,13)<12),pm=rows.filter(v=>+v.t.slice(11,13)>=12),first=dominant(am),last=dominant(pm),main=dominant(rows),tot=count(rows);
 const nonmain=Object.keys(tot).filter(k=>k!==main).sort((x,y)=>{const wet=k=>['thunder','snow','rain'].includes(k);return +wet(y)-+wet(x)||tot[y]-tot[x]});
 if(first&&last&&first!==last&&am.length>=3&&pm.length>=3){const x=am.filter(v=>v.k===first).length,y=pm.filter(v=>v.k===last).length;if(x>=am.length*.55&&y>=pm.length*.55)return {keys:[first,last],label:DAY_LABELS[first]+'のち'+DAY_LABELS[last],join:'のち'};}
 const k=nonmain.find(k=>tot[k]>=3||['rain','snow','thunder'].includes(k));
 if(k){const join=tot[k]<=2?'一時':'時々';return {keys:[main,k],label:DAY_LABELS[main]+join+DAY_LABELS[k],join};}
 if(main==='sun'&&tot.cloud>=2)return {keys:['sun','cloud'],label:'晴れ時々曇り',join:'時々'};
 return one(main||fallback);
}
function messageHash(s){let v=2166136261;for(let i=0;i<s.length;i++)v=Math.imul(v^s.charCodeAt(i),16777619);return v>>>0;}
const ART_ALTERNATIVES={sun:['お外、気持ちよさそうだね。','今日はどこまで歩こうか？'],cloud:['のんびりお空を眺めよう。','おひさま、顔を出すかな？'],rain:['雨の音を聞きながら、のんびり。','お散歩はもう少し待とうね。'],night:['今日も一日おつかれさま。','明日も一緒に過ごそうね。'],midnight:['いい夢が見られますように。','あったかくしておやすみ。'],dawn:['新しい一日が始まるね。','朝の空気、気持ちいいね。'],sunset:['今日も一日ありがとう。','夕日を一緒に眺めよう。'],snow:['雪、きれいだね。','あったかくして過ごそうね。'],wind:['風が強いね。気をつけよう。'],hot:['お水を忘れずにね。'],cold:['ぬくぬく過ごそうね。'],kotatsu:['もう少しここにいよう。'],sunbathing:['おひさま、ありがとう。'],walkwait:['そろそろお外に行こう？']};
function variedMessage(kind,base,profiles,local){const key=local.slice(0,13)+':'+kind,h=messageHash(key),options=[base,...(ART_ALTERNATIVES[kind]||['今日も一緒に過ごそうね。','のんびり、いい一日を。'])].filter(Boolean);let msg=options[h%options.length]||base;const names=[...(profiles?.dogs||[]).map(x=>x.name),profiles?.owner?.name].filter(Boolean);if(names.length&&messageHash(key+'name')%5===0)msg=names[messageHash(key+'who')%names.length]+'、'+msg;return msg;}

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
  t+=widgetSettings.bias;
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
 const n=Number(date.slice(5).replace('-','')),y=+date.slice(0,4);
 const around=(target)=>Math.abs(Date.parse(date+'T00:00:00Z')-Date.parse(target+'T00:00:00Z'))<=86400000;
 if(n>=101&&n<=107)return 'newyear';
 if(around(y+'-02-'+(y>=2026&&y<=2050&&y%4===1?'02':'03')))return 'setsubun';
 if(n>=213&&n<=215)return 'valentine';if(n>=302&&n<=304)return 'hinamatsuri';if(n>=504&&n<=506)return 'childrensday';if(n>=706&&n<=708)return 'tanabata';
 if(n>=810&&n<=816)return 'summerfestival';if(ITO_MOON_DATES[y]&&around(y+'-'+ITO_MOON_DATES[y]))return 'moonview';
 if(n>=1025&&n<=1031)return 'halloween';if(n>=1101&&n<=1103)return 'dogday';if(n>=1220&&n<=1225)return 'christmas';if(n===1231)return 'newyearseve';return null;
}
function itoSeason(date) {
  const n=Number(date.slice(5).replace('-',''));
  if(n>=320&&n<=415)return 'sakura'; if(n>=601&&n<=715)return 'hydrangea';
  if(n>=716&&n<=831)return 'sunflower'; if(n>=901&&n<=1014)return 'cosmos'; if(n>=1015&&n<=1130)return 'autumn';
  if(n>=1201||n<=229)return 'winter'; return null;
}
function itoRoll(date,minute) {
  // Identical pseudo-random value in each local half-hour, independent of GPS jitter.
  const key='ito-v17:'+date+':'+Math.floor(minute/30);let h=2166136261;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;
  return (h>>>0)/4294967296;
}
// 晴れ・曇り・雨の通常イラストのみ、午前・午後それぞれの日中の代表天気を用いる。
// 短時間の天気変化で通常絵柄が次々に切り替わることを防ぐ。
function itoWeatherClass(code) {
  if(!Number.isFinite(code))return null;
  if(code===0||code===1)return 'sun';
  if((code>=51&&code<=67)||(code>=80&&code<=82)||code>=95)return 'rain';
  if(code===2||code===3||code===45||code===48||(code>=71&&code<=77)||code===85||code===86)return 'cloud';
  return null;
}
function itoHalfDayWeather(d,date,minute) {
  const h=d.hourly||{},times=h.time||[],codes=h.weather_code||[],day=h.is_day||[];
  const daily=d.daily||{},i=(daily.time||[]).indexOf(date);
  const rise=itoMinute((daily.sunrise||[])[i]),set=itoMinute((daily.sunset||[])[i]);
  const count={rain:0,cloud:0,sun:0};let n=0;
  for(let j=0;j<times.length;j++){
    const t=times[j];if(typeof t!=='string'||t.slice(0,10)!==date)continue;
    const m=itoMinute(t);if(!Number.isFinite(m)||(m<720)!==(minute<720))continue;
    const daylight=day[j]===1||day[j]===true?true:day[j]===0||day[j]===false?false:
      Number.isFinite(rise)&&Number.isFinite(set)?m>=rise&&m<set:m>=360&&m<1080;
    if(!daylight)continue;
    const kind=itoWeatherClass(codes[j]);if(kind){count[kind]++;n++;}
  }
  // 時間別予報が不足しているときは現在の天気にフォールバック。
  if(n<2)return itoWeatherClass(d.current.weather_code)||'cloud';
  // 同数なら雨、曇り、晴れの順。短い晴れ間で晴れ絵柄を優先しない。
  let best='rain';for(const k of ['cloud','sun'])if(count[k]>count[best])best=k;
  return best;
}
function itoNormal(c,representative) {
  const code=c.weather_code;
  if(code>=95)return 'thunder';
  if((code>=71&&code<=77)||code===85||code===86)return 'snow';
  if(Number.isFinite(c.apparent_temperature)&&c.apparent_temperature<=0)return 'kotatsu';
  if(!c.is_day)return 'night';
  if(c.wind_speed_10m>=10)return 'wind';
  const normal=representative||itoWeatherClass(code)||'cloud';
  if(normal==='rain')return 'rain';
  if(c.apparent_temperature>=30)return 'hot';
  if(c.apparent_temperature<=5)return 'cold';
  return normal;
}
const ITO_RARE={"dawn":[["yawn",500],["secondnap",300],["bedhead",200]],"day":[["outing",150],["ears",150],["flying",75],["lick",75],["bath",25],["belly",25]],"sunset":[["welcome",500],["dinner",300],["seasunset",200]],"night":[["pajamas",500],["nightsnack",300],["campnight",200]],"midnight":[["lateawake",500],["futon",300],["dream",200]]};
// 景色の空が見えるカードには、その時間帯の実際の空模様も考慮する。
function itoSkyClear(d,local) {
  const c=d.current||{},h=d.hourly||{},i=(h.time||[]).findIndex(t=>t.slice(0,13)===local.slice(0,13));
  const hourCloud=i>=0?h.cloud_cover?.[i]:null;
  return (c.weather_code===0||c.weather_code===1)&&!(Number(c.precipitation)>0)&&(!Number.isFinite(hourCloud)||hourCloud<=35);
}
function itoRare(period,r,d,local) {
  let end=0;
  for(const [kind,weight] of ITO_RARE[period]||[]){
    end+=weight;
    if(r<end/10000){
      if(['seasunset','campnight'].includes(kind)&&!itoSkyClear(d,local))return null;
      if(kind==='flying'&&((d.current.weather_code>=51)||Number(d.current.precipitation)>0||d.current.wind_speed_10m>=10))return null;
      return kind;
    }
  }
  return null;
}
function itoPeriod(d,date,m){
 const a=d.daily||{},i=(a.time||[]).indexOf(date),rise=itoMinute((a.sunrise||[])[i]),set=itoMinute((a.sunset||[])[i]);
 if(m>=1320||m<Math.min(300,Number.isFinite(rise)?rise-30:300))return 'midnight';
 if(m<540)return 'dawn';
 if(Number.isFinite(set)){if(m>=set+30)return 'night';if(m>=set-60)return 'sunset';}
 return d.current.is_day?'day':'night';
}
function itoKind(d,now=Date.now(),rollOverride) {
  const c=d.current,a=d.daily||{},local=itoLocalTime(d,now),date=local.slice(0,10),m=itoMinute(local);
  const birthday=birthdayKind(widgetSettings.profiles,date);if(birthday)return birthday;
  const event=itoEvent(date);if(event)return event;
  const period=itoPeriod(d,date,m);
  const r=rollOverride===undefined?itoRoll(date,m):rollOverride;
  const rare=itoRare(period,r,d,local);if(rare)return rare;
  if(period!=='day'){
    if(['dawn','sunset'].includes(period)&&!itoSkyClear(d,local))return itoNormal({...c,is_day:1},itoWeatherClass(c.weather_code));
    return period;
  }
  if(r>=.35&&r<.40&&c.is_day&&itoSkyClear(d,local))return 'sunbathing';
  if(r>=.40&&r<.45&&c.is_day)return 'walkwait';
  const season=itoSeason(date);if(season&&r<.35)return season;
  return itoNormal(c,itoHalfDayWeather(d,date,m));
}


const ITO_MESSAGES={sun:'今日はお散歩日和だね！',cloud:'おひさま、どこかな？',rain:'早く雨やまないかなぁ。',snow:'お外が真っ白だ！',hot:'涼しいお部屋で過ごそう。',cold:'暖かくして出かけてね。',wind:'お耳が飛ばされそう！',night:'おやすみ。また明日ね。',newyear:"あけましておめでとう！今年もよろしくね。",setsubun:"鬼は外、福は内！",hinamatsuri:"今日はひな祭りだね。",valentine:"いつもありがとう。だいすき！",dogday:"今日はわんこの日だよ！",childrensday:"こいのぼり、元気に泳いでるね。",tanabata:"お星さまにお願いしよう。",summerfestival:"お祭りの季節だね！",moonview:"お月さま、きれいだね。",halloween:"トリック・オア・トリート！",christmas:"メリークリスマス！",newyearseve:"今年もありがとう。また来年ね。",sakura:"桜の季節だね。",sunflower:"ひまわり、元気いっぱい！",autumn:"紅葉の季節だね。",winter:"暖かくして過ごそうね。",thunder:"雷の音、ちょっとこわいな。",hydrangea:"紫陽花の季節だね。",kotatsu:"こたつから出たくないなぁ。",dawn:"おはよう！今日もいい一日を。",sunset:"夕焼け、きれいだね。",midnight:"すやすや…おやすみ。",belly:"ごろん。たまにはのんびり。"};
Object.assign(ITO_MESSAGES,{"yawn":"ふわぁ〜、おはよう。","secondnap":"あともう少しだけ…。","bedhead":"寝ぐせ、ついちゃった。","outing":"今日はどこに行こうかな？","ears":"あれ？お耳がぺろん。","flying":"思いっきり走ろう！","lick":"ぺろり。おいしいものあるかな？","bath":"さっぱりしたよ！","belly":"ごろん。たまにはのんびり。","welcome":"おかえり！待ってたよ。","dinner":"マテ、できるよ。","seasunset":"海に沈む夕日、きれいだね。","pajamas":"パジャマに着替えたよ。","nightsnack":"夜のおやつ、ちょっとだけ。","campnight":"ランタンの灯り、あったかいね。","lateawake":"まだ寝たくないなぁ。","futon":"おふとん、ぬくぬくだね。","dream":"すてきな夢を見ようね。"});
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
    const marks=await withTimeout(()=>Location.reverseGeocode(p.latitude,p.longitude,'ja-JP'),widgetExecution?2000:5000,'市町村名');
    const name=municipalityName(marks&&marks[0]);
    if(name) {
      try {fm.writeString(cityCache,JSON.stringify({name,latitude:p.latitude,longitude:p.longitude,at:Date.now()}));}catch(_){}
      return name;
    }
  } catch(_) {}
  return '現在地';
}
async function getPlace() {
  // Ver.2.3: all widgets use GPS; old fixed/parameter settings are ignored.
  const last = readJSON(gpsCache);
  const fallback = validPlace(last) ? {name:last.name,latitude:last.latitude,longitude:last.longitude} : null;
  try {
    Location.setAccuracyToKilometer();
    const p=await withTimeout(()=>Location.current(),widgetExecution?4500:15000,'GPS');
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
    else {mark('現在地取得不可');throw Error('現在地を取得できません');}
    console.log('GPS fallback: '+String(e));
  }
}
async function getWeather() {
  const weatherCache=fm.joinPath(dir,'ito-weather-v21-'+place.latitude.toFixed(2)+'_'+place.longitude.toFixed(2)+'.json');
  try {
    const endpoint = 'https://api.open-meteo.com/v1/forecast?latitude='
      + place.latitude + '&longitude=' + place.longitude
      + '&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,precipitation'
      + '&hourly=temperature_2m,weather_code,precipitation_probability,is_day,cloud_cover'
      + '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weather_code,precipitation_probability_max,precipitation_sum'
      + '&timezone=auto&wind_speed_unit=ms&forecast_days=7';
    const r = new Request(endpoint);
    r.timeoutInterval = widgetExecution ? 8 : 12;
    const data = await r.loadJSON();
    if (!data.current || !data.hourly || !data.daily) throw new Error('API');
    try { fm.writeString(weatherCache, JSON.stringify({p:place,d:data})); } catch (_) {}
    return data;
  } catch (error) {
    const old=readJSON(weatherCache)||readJSON(oldWeatherCache);
    if(!old||!old.p||!old.d)throw error;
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
  if(cached) return cached;

  // 初回のアプリ実行で既存の全画像データから個別キャッシュを準備。
  // 新バージョンの画像データを使用。
  let art=readJSON(artCache);
  if(!validArt(art) || !art.images[kind]) {
    const r=new Request(BASE+'widget-art-v22.json?v='+VER);
    r.timeoutInterval=widgetExecution?6:25;
    art=await r.loadJSON();
    if(!validArt(art) || !art.images[kind])throw new Error('イラストデータ');
    saveJSON(artCache,art);
  }
  try {
    if(!fm.fileExists(splitArtDir))fm.createDirectory(splitArtDir,true);
    fm.writeString(iconFile,JSON.stringify(art.icons));
    // 今回表示する1枚だけ保存し、次回以降も個別キャッシュを再利用する。
    const keys=[kind];
    for(const k of keys)if(typeof art.images[k]==='string')fm.writeString(partPath(k),art.images[k]);
    console.log('Art part cached');
  } catch(e) {console.log('Art split cache: '+String(e));}
  const img=Image.fromData(Data.fromBase64String(art.images[kind]));
  if(!img)throw new Error('イラスト画像');
  return {dog:img,icons:art.icons};
}

// Embedded fallback image avoids a network request while offline.
const ERROR_ART_B64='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';
function widgetErrorArt(){try{return Image.fromData(Data.fromBase64String(ERROR_ART_B64));}catch(_){return null;}}
function widgetArtMessage(kind,data){if(kind==='weather-unavailable')return 'あれ？ お天気がわからないみたい。';return kind.startsWith('birthday-')?birthdayMessage(widgetSettings.profiles,itoLocalTime(data).slice(0,10)):variedMessage(kind,ITO_MESSAGES[kind]||'',widgetSettings.profiles,itoLocalTime(data));}
Object.assign(ITO_MESSAGES,{sunbathing:'ぽかぽか、気持ちいいね。',walkwait:'ねえ、お散歩まだ？',cosmos:'秋のお散歩、気持ちいいね。'});
function footerTime(data) {
  const local=itoLocalTime(data);
  const c=data.current.time;
  const date=c.slice(0,10)===local.slice(0,10)?'':c.slice(5,10).replace('-','/')+' ';
  return '気象 '+date+c.slice(11,16)+' / 更新 '+local.slice(11,16);
}

// ベージュ色の更新ボタン。文字と背景を含むスタック全体をタップ可能にする。
function addRefreshButton(parent) {
  const control=parent.addStack();
  control.layoutHorizontally();
  control.centerAlignContent();
  control.size=new Size(62,24);
  control.setPadding(3,6,3,6);
  control.backgroundColor=new Color('#e6dac4');
  control.cornerRadius=9;
  let active=false;
  try {
    if(typeof control.setAction==='function'){
      control.setAction('天気を更新',{id:'refresh'});
      active=true;
    }
  } catch(e){console.log('Refresh action: '+String(e));}
  if(!active && typeof control.addRefreshButton==='function'){
    control.addRefreshButton('更新');
    return true;
  }
  control.addSpacer();
  const glyph=control.addText(active?'↻ 更新':'自動更新');
  glyph.font=Font.boldSystemFont(11);
  glyph.textColor=new Color('#503b2b');
  glyph.lineLimit=1;
  glyph.minimumScaleFactor=.85;
  control.addSpacer();
  return active;
}

const EXTRA_ICONS={"paw":"iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAYAAADnRuK4AAAo10lEQVR4nO19e5Bc1Xnn7zuPe3u656UnBuEESBZnh4p3K6KSdSrQPJwqAgJC2FZiQAjWKeFKIlhCwmND0uoNjxiCSWKXs2ZJeEq21Y5ZIDhsFByGpNaOE+LYa9gFLxYOEqDXaEYz0zN97znn2z9un+7TLQlLoBlofH9VU/O606fn3N/93t93gBw5cuTIkSNHjhw5cuTIkSNHjhw5cuTIkSNHjhw5cuTIkSNHjhw5cuTIkSNHjhw53lXQu/0GFgvc+l+p/W1/r5NjEVCtVkW1XFbc86BUy2VVqVRkv62TYxGxtefGVddfPFq9bv3o5zZs0P5nzEzM70wKH7TOdetHq+svHt2wevUxXee9ivfjP0UMgAC+ed0vniolPkGgn4oi9WFnLBnn3gTE88l8+tBdX3hyG5BJkFqt5t7JOlqKT1iT/pTW6sMkiKxzbxpjn4dUD9354GPvZJ33NN5XBGKANgFUA9ytV19yfSTlbaNDcTHWBK0yQeEc4Ehg3+QspqbntszOHrjp04+N79haqci19bo92nVuufKi6ws6um10KCoWCxoEh2xbCY35BLNNi8Rii3P6ptr9m49qnX7A+4ZA3Tf1Fx8+ccXwOq0YWgpjnSNmFnEcw1nLQpCbT1IyFvKNPTPbG9aee8+jT24/EgnBAG2qgmo1uFuvuuTh45YOros1ECtpmEDGWAEwCMRSCGccE5OUO3ZPbZ9ppke8Tr/g/UIg2lqpiEqlgpsee+CBVcctXbd0OE6sc9oYS9Y5SCEgpQQRIU1TkCAIIE2d0K/tmto+c2D6o3/05We2V1skfKt1AOD5eP6BVStG1o0ORYkxRjsHEkLAmBREBBICgghEgJIinZkz+vU909tTEh/9gwe+/IPW6RuId/sNHAtUy2W5tl63Nz7x8LUnrFyybrgoE+M4SlNDRARBBCEEmDtetRQSjkkXNNIfOW7k5Lg48OCG1avVaZXKYR8qv84/6tlrf+S4JetGSjpJEhM5Bkkp4JyFlBJKKQgiWGthrUNqnB6IKD1x5fDJ0rkHN2x463X6CX1PoCogauPjtrr+4pNKsb69VBBGSKlNmrav0VrDOQfnHIQQoNbNZXZwTDrWIjlh2fAZS/7tCb+6tl631XJZHXada375pNGhodsj6Yx1VouWpAEAKbs9dv89M8M6aC2RHL98+Ixl8x887Dr9hr4nEMplAYCbDjeuWjk6EGkFY2wmeUT272Vk4TZxiAjMDCEErLVwzqqhkuY41jduWLO6iPFxbwkftM78zNyNy4bjASEISWrIxwqNMWBmOOdALUKJQG22JKAqFSQXIn1jdcOaIsbHXW/sqN/Q1wRqSQVzwxUXnjxYjNZHCs46ltS6caHK8qSx1nZ9n0kHFoLILh8eOGlkyfFX1QBXLZflodYpDej1AsYxIJkZaZrCOdeWciGJ0jRtr2ethZBSWJPYJUPRSc1ZXFUD3KZgnX5EXxOoJRUgCRtXjBSLUgrnnCNu3UhPEi8BjDFtiQBkKqYjJSCKsURB6xs2nndevGl83FLPOmTdxuOWDRaVUk5KSZHWEEIgiqI2GZVSsNYiTdO2unTOwVqLJEnADDEQCQgpbth43o/Hm8bH+9ql72sCbRoftxs3nhdHUl2oJGBSmxGqJX2cc112iNa6pbJc+2dtNedYCAE7NBCdFB+nTyeAv9iKMvt14khdqCWBmYW3p4QQLWJk5AEy1aWUahNVa50Z1kKApBRKSbt0uHTS4HEfPp0A7o1m9xP6lkCVSkUSwAP749WlWJ4COGusE0TUtke8NPA2EDO3CeV/7snkHMNZx8OlgoigfgkAXti9m/w6erdYPVSITmG2loQQoXrUWrcJ69fwv/eSzxNYCgFi5sEBLZxN2+ss7u4dO/StFzDW2vRmc+6M4rKiYMdGqk6cxxMGQFsSeNsklBZSytbPASElkSMoQR+pVCrRi4AdG8vWKcT6jKGhAeGsNSSpTU6gZd+0DHK/vpd+fu22vWUtpJSkFBBr/ZFqa51F3r5jhr6VQB6R1qsLkYKUAtY6JEnSVkvevumQhLpIBKAthTLpQSKLNfNpQzt3xvV63b7xxocIABzz6khlxNFKdXlbXvJ4m8errNCt93Go1jVCCoJ15rTXms24Xq/bfvXG+pZAL65cyZ/bsEFLIVeSIJAQxJzdVG8cezvFP/2eUCHBOtdJMFtYaznWWpzwE6tOAID9+/e7bB1a6Zjh2JGXcGFcyZPTfwBoS6heY7pFONZSiGVDzRMAYFNOoMUDA1Sv1+12OTOoFZ3OzsI5Ft72CKWQ98KUUl2xHwDtm52RipCmhpQkO1yKB9M0WQ0A9Xrd/svOnYMgPj1SElIq0UsaY0z7e2/veEnkidYTPiCtpB0pDQwaI1YDaHt6/Ya+fNMec6/vZBAlSsn2Ux9FUVsKqZaqCdWWc67tIYWGcMdjIxhrIUgk/nfRcsVKqMS5zBg3xrYJAWR2lP/e2z0hkT25OvZQK/BIgI4L7XX6EX1JoFDWEwnyKipJkrZaSdO0Hf/x0Dqr8fLX9BIpU2kEZCRpLzM5OQkmkCeBENT+e29jee9LStmWQl7ahdFvD09CYfpTdXn0rReWYRTsHHu7ptlsdnk9nkTe6/KqBuh4Tp5MADLviQDrHJxLuLPKKNg6TlMDIahtHBtj2u9EKYW0lX8LjXa/Xvi1MQYEhiABR7av66bfSxKIuPXxgy70O56UDIEQtVVKywYJJYx/6kOihPZLKBmU0pkHJSUcU+TXGygZAjhSyksbdL1WqCa7EqiBER0SqmPIM0h01jnW+7QYeNcJVC2XVSsSy9T6YICq5bJ6qzpiBqgoksRafi21Duwse/vDSwBPGq+6gE5iFUCXoe2cQ5omcAyanU8Tx7QDyMpQU5EkSWpeS40DmJnZtdWlV59+XWMMrLWdyHMrgevXaas6pck4SpSWO4DMqzzafcIR7NNC410jULVaFQBQGx83a+t1W7388uHr1l88Wl1/8SgBXBsfN0TgQ3U1EMCbymV5z6PbZh3jO7GOIIV0hI76ADpellc13oDuNZ69rSSVZGudnJtPm9Gg+iYAvPHGG/KeR7fNklDfaUkNZ4ztyrRrrduJ01CF+tcP3fiWXcTOOTk9O9dM9ppvAsDWev2QxWW9+7Tx8vOyfbpu/Sh+wD4tBt4VG2hrpSLX1moWAG68/MK1zO5Sq2fOGRFSCUF80+UXfNsxP26t/tKnvlh/rVKpyPph6oiFwM7EWBQ0kBqbpQpahOhVUd5bcs4hiqK2zeKjx3EUsXVMzPaN2ekDzABd49cBdjIEBDG0PpgkYXbfk7RXTXo3X0nJzSQlEuKN4omKD6eOwn2q/mplrTHmUkk4RwhSNDvDt151ybcF4XHN0Zd+98EvvuU+LRQWnUCVVlH5DZdfNFaK5GcGB/TZQ8UIkfb5I4bjYtlYKk8cmL/+psvW3PzJLfUtVUDUMrHdJeqljLY15tPrCjoCAe0b6G8e0LnRnjxxHLelklcxXrpYB5FafP2z9fGZFeWyOv6llxgAmilvm2k0r4uGIhAIQor233ly+LW8rZOmKXQrY98VZJTSMUg0E/P1ux54bAblsqqNj5vw//L7dMvlF43FA9FnRkrR2aXCAKJItbxEA2O53ExteWomub66oXJz7b7D79NCYVFVWLVcVvV63f7Wr5x/xWAs/umE5YNnLx+JTRxJSwQWglhKyXGkbKzYfGDZwAdXLB3a/LtX/9KDqJZFq0aHgCxDDgCT09PfODDb3GesUy0DBdbatisdZtx7v/aSKvsZwRiL6UbCzPwV/55rrXWSyYlvTEzN7DPOKSEFW9MJDPpAoX99/73Pt3niNpvNtt00nzALodvrHG6fhoYG/ukDSwbOHoxhCNZaY5iZmYg4jpQdHYzNB5YVPzgcq823Xn3Jg2dVq6Ja7ezTQmPRCLS1UpG18XHzn3/5gjOWLRl6ZNXywUJBC0NCKmudtNaStZYAUJKk0jqniNktG9bpB5YOrp99efCu2vi48YVeBHC1XFafrj+9JzV2nEhAK21Dr8h7O71Gc7PZ7MpVZQYvMYPkgdn5AxN7924D2uTJ1nn67/dY0DiRRJo0rbGZwAilUJi87XLZW0SN4xhRpibl5MzcgXi53AZ0HoZwn2656uIzlo4OPrJ8OCpEEoaEUERCMjMBICklNZtNaaxTWgo3UhTpytHi+m2vfuuuWq2zTwuNRSFQFRAvjI3xbddUVi0dKT24ZFAzgV1ijMrUTHcJhFIqe3oJgoRUQ0WZLhsZvPbmqy6p1MbHjTcYveeSEj6778AcQERh4DC8sd4WiaKoTSSv4tI0BZitdUSpdVv+7K+/PtGqV2YAOK21DhF9ds/+GRAJ8mECD2/3eC8M6Ei5dsKWGUoIa5loPjFbavfWJ6rlsvJ1sX6frq9csEoL8eCK0QHWWjoIofz/48tDwlon65wQUqmhAZkOlwrX3rzuokptfNwsRp3R4kigclnUajU3MTl76/FLi6cUImFICBnmqLx768V/q+wBzjmy1soVo7FU7D61Yc2a4tjYGKOVD6tUKvLuhx5/ZmomeTZJrWBm618X6FZV/maGNUKtm8GOQXsPzM02p9NPAkCrLhoAsLa1zp0PPf7MgUbyLEiKOI7soWwfH432BntYHySl4MRY2r1/ZlZaddA6fp90JG5dtXzoFCXYOMcSQDstE+bU/IMgpYSxlqx1ctmQlpLwqQ1r1hRfGBs7rIF+rLDgBPIiuXrNx3562Wjp4wLWOCbtn/5ms9l+kvxNBjob1upoEEqSWTZcOHHZEnlrrVZr1yxXWusQyVqj6QjM7FyW1giTnB7hk5vdBAklhbEOcno2eeSeL3/l+9VyWfX2bPl1EmtrkzNNco7ZSxa/ThhC8DZQ5/cCkmBSy3Lv5PQjt2/5ctc6fp9uvPKCnx4uxR/XEsYxtLeFfVQ9dBDCKLeSEkpHQgoyK5aU2vu00DXXC04gX23XnJm+asVoSYdhfh9s8zcgtFV8mWh2nQRAolTULIk/tvHy84ZbdgOtrdft1kpF3v7QXzz7+p6prcYJpSSl4eZ6VRaWobarE511TFLt3DO9KxHmtmq1KrqkQgt+nXs2P/XsnqnG1unZptJKpqEh7gnljfiOIU1gZ10zseq1Xft3zc8evI7fJ8HyquWjRQ1kVZJhLbeXZGGYIPQ2U5NCCCGGB2OOI9nep4WUQgtKIAaoNj5uNlbOWxHH+jIiy45ZilamPEmSdjCuN/gXpgSSJIFjFrFWdtlo6aQBJ89vGdESAF6o17larQrl6Node6a2p05oKSj1fx92S/ivsxd3zpHgN/fNUjNNf+Peh5/aedqLLx62Y9SvIyK+dtfE7PaZuVRrKdLQ9lFKQWuNOI5bpHKQghwT8b7plJqJ+Y3PPfXV3nWoNj5urj7v51ZESl4Wa8mOWfoqA09SH6j0HmZ7n4NouGMWAmxHhwonDdLA+T7oujB3eIEJ5N+4FvQzS0cGhwuRtgDItZ5QL41C/R56TaFEcsxwjlEaiFhG6hfCdWqAQ62GO7/w5C5W7tzX3pzcnhrSSlJKYEdETNQxnKWUrJUyqXFi98Sc3LV3ct1dm5/6UrVcVm81+KC9zp89uYt1dO6O3Qe2zyVOay1TKcgppbiHpBxFylgHsXcqkfv2T6+75wtPH7SOfxCOW7H8Z5YMFYelgBVCUFhjDaArVBDWNXn4IKoxBsVYMaTr2qeFwKIY0VEUnRMpIms7+amwa6LX+PS2UFdnRfaUCSlASsr/sGHDmmIonmuA21qpyNvvf3L7XKNx7u7Jub+darA2LIRzjiItjSAyWitOU0PTjVTtmmzumE/sx/7kL7Y9Wj1EMO9Q6KxT306Oz319z+zf7ptKdDNlQUQkiIwgGIDZOdB0w6jX98zs2D8997E//MJXDr3OWdknKcU5g8WIsppq25WcDZyKrmBpWErrJZQQUkRakRIH79OxxmJEoonZnZqV2TCYO+6zL4EIRbS1tl3J53W93xjHTEpJKIFV8X5TIqARbszaet22Jl9sB3DOzesvulYw/VohkicNDkQxkUAzbWJ2PtktSW5lUfjkbQ9t3XGk5DncOjdedv61Ezr6tWKsTyoWVExEmJ1vIk15NyC3NpqNT961+enDr/Nstk/O2lOFACQkbOvh8QiL1nyU20ubKIraD6ZzDiAQM0MrsSr+14P36VhiwYwrBogA3lD56MjygYGXTzlhyUoiZiFkuwCsFyGxPHG8O56pPAVBMPunE7F7YvbSOx99/H8c6qZUqxC1WhbO37BhtV5pTjkFbH6SGTSfNHcNkvuX2uanDwBZyuDt5o+61lm9Wo/8xKpTCPYnhZDEFrsKlPzAdfw+3VT56IgulV4++fjRlQCzEIK8Me7tqrDeOowx+T3yvxNCgJ0zkzOJeHNy/tK7D7NPxwILLoEGiiWShJgIIBLdBl+PKxqWYfign9+UTFy7bPIOQVh2h62jqdU6rvHa++op8PxLAF4Kr9laqcgXxsa41kpWvh10rVOvp3j+cOvUuVZ7a5IWiiUSSsXMHbsnjPXMz8+3JbPfuyjKtsAY0+VdZnKBwYCgt9inY4FFSaZKqZiZAc5cTf+Phzo9FMGeTGF/VyeH5bJHnt0PTBa2DFWqVquEZ58VQBa9rtfr7lhOCTsW60xOTmLpiuWslIZzndZooHvKh//ax5dCqZ0kScu1ZxCo5fbTgiZVF4VAxhhWSsNa09Wp4NMBPpgYbkZYPxOWSkgp4GwKpaIj3Riu1WqMhR/m9A7XGYVj5rb01RrmEMVvnlih8+FrkbwDksXV0Lo+WVACLbgXluw1pJTUvmcrjDT7GE+nWL1TPRhWDgJexak2idgafcgF+xQDJUPsnLbWwBqDtBXm8CEOoNMo6b8Pc2KhlGIAQkgIImgpFnSfFoxAhKxK7t+vWjVjHH/TOgYROd/SAqArDuRJ5KVTGCzzQToisHUsG03TKA4V/hkAcNbBUeN+gt+nkwdXzViHbwqhoCPtqKXOfZdrWDICdFIyYXNku3yWmY21crrRbMRFle3TIaLrxwILKoHGdu+ma+67L2XGK0lqQcjqicOwv/86SRKEHZ9e1QGddpxWTokac83pqZnJHQCwqdb/0+D9PlnnXjGO4YzlkDRh0LW308M/bD4I6ysZpFSUGjc999qr2T4tUIHZogQSmWm8mXa3+Xr4/E6ovrx6802Cbb0vhAWILfM/Dv7Yz86FpRDHGO3Oh/BjAdbpgrE83phrAtRJMoflKKFR3ds02Y6jOQdBsI6JU2P/cfBnL1nIfVpgI7olNlMjvzbXNOlIKVJhEjCsIfaBstB4Dg1IYwwKUYRG01KSmufuzDLy7/gBYIDCXNFpK1fy2nrdHootvdfirLPcMRnX29onIvra5PRcOlzSSnQX4bdVmTeYQ4cjLBtxnHXONpKULPNzdxyjfTocFpRANcBVKhV516NbX/6d9Zc8lw67cwqxstY6GaYxALRHooQdDABC+4itY7FvanYKJv0SgLet16vVqsCzz4rTVq5kqtctegJsG887b3jpcbGYnAQwChwfRzzXTIgeenyy69rx8TapWm772woN+H26e3P95ZuuuOA563COFLAASWst4jhutR2lByWfQ1OAs/4eBpGYaqRTKo7f0T4dCRbcjR/bvZuIiK//2C/86XSjcG6sJQPdsQ2gE0UFOrrdSypjLJQk22gatf9A45l769u2v53IaqVSkRUArU4HBwB3/Pq6ZRP7Js6Uik7SWn8kTVOppDxTRFoNLklAAOasZZZEN19x4beiWO+en093RJH6XwO68B267/P/15OKAapXKmJt1qJzVCqjNe+IAfrTRpPPHSlKTq2BFNk+he562FHrnZBs3wTA1hoWamZ27plPPvqXb2ufjgaLUni9tVKRXwOigWL69CnHj5zJbCyRkOGQJm8oAgd3eyqt2RnDO/fONuedPf3OB574P0czqLtarYpNtZpvxsOtV13wbwQV1oD455yz5eFSYVmpEEFLgrEGcRTW22QdpM4xjM3GwBhrkRhgano2sRZfY9A/g+Tjv/9Afdyv+XZSJNk+vRYVCiue/tHjhs/UWljnIFUwOMt7XaE04lalAhEYzPzGxFxz9+T+0z9d/+pR7dPbwaIRaG29bm+68qIzhwfir64cjZ1SSnmJ60nkDcPQu4jjGFIg3Tc1r/dMzd17x0OP/+ZRPFVULZelv/aWdWvKSkWXaik+XhpQxZFSAcwWjp2NpGT45GQcSWs7Q6MC28xRlqcCkUBijCKSsCwwNTOHAzPzf0NC3j9qin/5248+OttuCjxCO8mT7qbLLjpzeCj+6vHLio6IFDPToQrIelNBBJceaDi9Y/fUvX/4+aeOZp/eNhatJdb/M7dcedH1J65c8qmhAdE0xkbWZRn2sPzUG9ZpmoKAhElFr+zc93c/NV84+4Xdu8l3S7zlesF5FDdeeelpkeQ/Lkby3KUjA5CCQWAjpSQhpABAzWYCou7xLEB352pWIUhhHQ5rrR3YsbFOGsM0NdtEo+m+y6BNtT+rbwGOThr5fbrhsvOvP+WEFZ8qFdBMUxshKxVpvyfmbOaiDyZGWiXziYu+v2vq716ZL5w9doT79E6xmD3VVC2X5aZf/3W++YlHHvjgcUvWRcohUtJYx9I5R/5pstZyoVBwxho0E5ZvTsxsT5iO+IwJf8PWrF5dHDv1A7cNDw1cs3R4oBgpOCkFO5fV7riepnL/ZIfus5dC4XSPTqmtQpKmsK2MuSCyzMzzqVWTB+bRSOwzcPK62x7+ixeO4oCV9j79zlc+/8BxIwPrSkUNJcg4Zpm1hLWbIVmILDg737Ry1/7G9uZ886N3bnlq+6ZFOotjUZvyW6ULAMC3Xn3p9QUtbls6FBeVBJSS1tso1jnFENh/YB6NxG1pzE3fdNfmp3ccyU1oS7qrK2OabH3lktKYFhZCkI2iWIYRXa11ewhUOMMwbMsB0A5s+vqbsHWotx8MAKQgZ4yBcSQmptPG1Mzcr921+cmHtlYqslKvuyOIyfj7wr992ZrrhwcLt60YLRYlOSilrBTE1jo45myfpudxYLa5RUjcVLv/sSPap2OFd2OqA1VbxyXdfs3lY/PpXJXYnrtkuLQsy9gz5hLbNJb/IUntfbc/9Nhm4MgOa/vc6tX6muefT2+68sIrSnF039KheGC4FJtmkkohBAGdwiwfLghzcb0BznD6qldtYR13pyU6Q0i+7LXYWge5f7qJyZn5h+58+ImrKpWK3HqEJPLS9parLxpTJKsEnDs0EC1TSrb3KUntP8w25u+7+/NPHfE+HUu8a2NBwoPXqh+vLJ2dbZQdW6WU5Cgu/u/b/rz+EtDyoDbVmOitN9yT5/pfOf+KFaODj6wYiSEIloSUzh08pyfs6Qq/D2uS/M96e9Z8bMp7jmFfWzjqzhgLpSQzOzsz59Sb+2cfuePBx648ChJ17dP1lcpSKRtlElLFsWSQCvYJYtMm/MB9OtZ4V4cUVatVcdqLL9KhamaYQWvXVsSRGJ9ebf3W5edf8YElw4+MDkZWK0nGOeECddRddJUhVF3+572dpUBHPYVdreHQBKCTgvFkyspOBZSScNakTQP9+p6ZR3//wcfWVQGxqTPnZ1H2aSHwnphy9U5SBP4J/a1fOf+K0eHiIyeuGLQMCGsteU8urK/2aZFeiRMWZHlihOOCge74FNA5Rsq7+b1F7l6KxXEM6xzgTNqYZ/291/c+8tNm8Ooj9SiPxT4tFN4TBHq78OS55apLzxgqiOeWjxSsFCQYIBHc0LDYyseXeiPhQIcgoSQJO0jC/F3vuDz/mt4u6jXGhWzNMAeS2XkXvbF3+t47HjmqmNZ7En1LIAZobaUixopFnbiJfznphNEPaSksAOlvZHgUgdb6oH51/3U4JKG3vLa3Zaajmqh9eItfA+jungglVPtrY1hKYXZPpWJ6Pjnn9j//8nP9fBDvuz4j8e1iU7ks6/W6nTMTd5ywfPhDsZIGgPRJRwDtSj1fJhJ6XOGBLEBnKKZXUb2SJ5z0EZaXhraRf92wnimUaEII6CgiZsglg1oKx/c9UF1fWIwhCAuFviSQH0Rww2XnnzlcKlxbjIUx1sowxB8awGFHZ1h75KWCH5jp0Vu3HXaIhifvhITx6s23NYdk9XaYfy9CShFrYVaMFj/03Vcn71iMIQgLhb5kfaVSkWNjYzz3yj8/82MnLD2rEAubplb6Q28BdN14oJP990lIj97MfxgY9AZ2aEiHKi2sVwrblbzxHtYvh79rzbNmMPHOfY1kunlg7J5Ht7260InPhUDfSaCtrTTF7He/8ZGlw6WztCbbbDYls+s6UC6UON4uCU8R9DhUgVuvWgrJEh4qF/5t+HrhaJfQdgI6LcrMTFEk7LKRgQLZaCMA7sfzMvruDbcPZ2Nx6UgpgspOOmiTxA+19CrIe12+UTGsLQbQdXN7hxl4W8pf50MA3dFmdKk0/zphjbJ/L56g7SESDrJUUBgoRBdu3Lix+5jNPkFfEYiQzRP8440bY63ERYVIgpmFlxJhr5Qngh9px8xdjXj+JoeVfe0EaRAPSpLOWSieCOH1/rV8p0lImDAW5D/SNO0MRiASUpItxeqUeN+rXcds9gv6ikBfbB0/+f3dr6weLkYnM1trW8c8eYQGc0gQj3A4UziE00sQT0T/Wr32TajifHE70N2aHTYIAN1q8qCRNsbw6HBRFOIoO/5yrL+Ov+yrw1a8+pJanjE8VBRgNsY5qGB6F5Dd+CiKujLn3hvyEebeIjZ/TW9pbVgBCHQGXYYufyiJQjsrdPnDaa2hvcUAgS2S5lx2/OWL/XX8ZV9JIA9iXq1lViuNlmoKj1jyN9yrFmNM2yvyNz6cQ+SNby8hej97InrV5OM/YbjgULVEXqIBOEi1BgFNEUcKxYGB0xpD/Xf8ZV8RyB9zWSjEK6UUEFJQqIqATgWhv0H+qQc6U+zD733jXlie4X/upRaAdtzIw9tLvd6bfz+hKg3jUaHUCiQXC2KRTPff8Zd9QyBujfWdkDODgDtdZONiRBi3AbrdaABdKiMsVfXSIDweKvTY/M31hEuSpEvt9ebSvKQK1WGY5vAkD/u4WmsSge3QQDRY0IW+O/6yb96ox5uvzzIcJ6EXBHTSFl49AZ3SC/916HZ7lXYoY7e3rCPsYfMSxEuuUPqEUhDIjt8MyR2mRTrvS3qPDEzcd8df9h2BRkd9EA9t+8Ubtd6V9qmD3rKKUNWFLrm3m8IMOoAuD8v/PrRlwmClXzt8/fA9HCrSnf0Nt/+X0JvsF/QdgZrFEjnmSMqOyglTDe1jEoAulQSgrYbCYKE3sr1r7W+y/9tA1XTZMl619VYuhiECT5RDqVB/bZZ4zU5VSJvpgk4TWwj0DYF82+aO//edxBr7mstcFQYO7o/yN8bfxFCthVHhMCodRo9DD+1QEWSgW8qFBPbXh5LMq9veNInW2fAI65iM5SRNmzuAztkc/YC+IRBaA7Mf3fbtWeP4O5nYh+tVJWGPfejteGKE14ZqJVRXYbwG6CZFaEeFZbCedOHn3oNX/Gt1CM8wxrC1Ts7MJc3IDHwTACqHOb3wvYh+IlAbRNhpXdbOGx7o5m96ONk1TIiGkiBMtIaBxUPZRiGpQhXVS6hQCgLokmShjRSu57LjL8GMN2ZPjPuuLqgvCcSCtjXmOwechEG+3mHcXuX0Fsp7wzckRUiwNE3bwwxChJKpV915zy502b1d1SsB/bpRFDmSGvPN9Ouf/Wx9ZlO5LBdqls9CoK8I5A9m271r4huT03MTJKQyJuWwY9STpzeJ2StNQpuoN8UAdKRPeCBMmEgN3fowZuSv8+/BJ2N9LCm0q4BMSh2YmQcbc8jTC9/r6CsCtQ5YUQ88/fd75prJM6mxzM5Z/8T7co0wENgZ/y+61FhvEZmXXuG8xtDIDgnmQwZhnMj/Poxkh8VrvWu1ruXUGDUxNb3POHvQ6YX9gL4iUAjn+EtzTSbmjoHqn35/Q0OvqTcO1KuGeokUxpVCsoUuehiEDFuF/Gdvn4UZf7+mUgoEttYJpIbH763/9cRCjqJbKPQdgfzBIYMrljy9b7rxqnGQzhoXZt5DtRRGfcNMe1jyEV7vSeRVV29xWlj/HFY+emkVGsvhdQC6YlLZPEPQ3slZdsBngf5y3z36jkD+/KvapzcfaDbn75qdM6S1dqEU8WootEl6VUwYyPPBxDBV4X8e5rF6pYuXap0xxNRVEdlrD4WltVIK20ysnJxpjN+9+S+fqfRpa0/fEQgA/IGy+4tv3r93au65ZsqKCDYN3PbQSPVudBgdDssv/I33Pw/d8LD3KyyQ9/GmME8WSqpQ0vi/8SW3Wiu2lrFncnYOqf0EABqr1/tO+gB9SiAgOz3wvvueT43jDbsmZueFkEwAu0C6hC03wME1zqHHFaZFwmBgeE14DnxoE4X2VJgaCYeIhp4fgc3EVEPOzKW/c3f9f75ULZdlv3VjePQtgWqAq5bL6u7NT7w01Zj7L40mKylFip7cVS8ZvIoLz+M4lG0DdKLGQHfk2b9eiPB3hUKhTTxvS/nXloLSxEBPHGj+3avpwJ+0Wpv7TnV59FXU8xCgamvE7o8PNB/48VVL1ymJNDVWhzOAeovEgO4+rbAa0XtTYZzHq7/QC+tNUYSRaP+9J2s7sCmlEUKqV3bs2z7VTD/6R1ueOqKJa+9l9K0EaoFr4+N2bGyM73z4iSu//8b+R6WUWkmRZmNVus+OD+M5vWUZPfGZLqkU2kc+6epf138O/z58XQCQQkIIYSKt1J6pxvZ9M7Pn/tGWp75XrVb7mjxA/0sgAF3zme3vXXXxI6f+6PIrrHWJcS4SgVRQSmF+fv4gKeK9NS9pvOHsBymEHaZemoSH4flwgFdTURS1R+dlKRKTDsSxfnPvzPbtuyfO/czbnHP9XsT7gkAt0NYWif7rr17y8MknLFvHcNZZR44h/CG2vXGh0OXurWAMrwlrf8LWHz8pFeiUsXoJ5xxzdtiv0K/vnd7+8mv7z73/yfcPeYD+V2EhuFKvu2q1Kn7v/seufPHV3b+5b7IhhSAhCUYIwcZ0itq9nROqnrCFOezv8jmt3ghzmNPqLSgTgqyURKmB/tddM1/41vd2nXn/k9u2+8EQ7+ZGHUu8nySQR3uI5/Vrzz97dCj+zJLh4thALBFraZIkFQwSvqLRS6WwstGrst7yjTAkEKqtoCoxO7GQQc3UiX1TjcZcam+98+En7gUWfwDmYuD9SCAAnbmJa1avLo79xKpPlAr695cMF4qDAxoA22xguMv6guBJ0fHQkiRpF8X3Fq2FYGZWUjBALjVGGUuYnjOYmUu2TE5ObfqTL//Nd5lBmzZlpF7sfVhovG8JBHRPiL953S+c6pz4RKkQXzA6VDw11oRISwBsnbVMQpAQQlhrASISQgCcnYDM7GCtg5SCpZRIk4SVko4BctZJ4wBjgb1TjVlr+anU2v/+B4888TdAh8jv5j4sJN7XBGqBKpXOFNMbrvj5kuLCfxKE/1go6H9XKkQjpYEISgLZhFyCUsKydSyVhLXZwTut2mUlSMABmJ9P4UCYnG4kc03zPTD91XyS/LdPffGvXvbrVqtVer+prF78MBAIQOeMsFAaVDesWT5zwJ2jI3VxIYpOlIQPJ2lKo0MDI0r6tIUBkYDWCvunZxNruZGm5k0mfJuc+IfEuadOXJq8et2nn24CrflFAN6tsbuLjR8aAgXIzqLIZvF0GTT3Xrd+9LXd+xQznxFrqSwACSBNLQ8PD9LcXPNbseDdLza+26jXX+xqAqyWywrvgbG7i40fRgK14QOQRzuvGWgRBvCzmvlo/vb9hB9qAvXCd0QccuDlWQBwlmsdXNe6PEeOHDly5MiRI0eOHDly5MiRI0eOHDly5MiRI0eOHDly5MiRI0eOHDly5MiRI0eOHDly5MiRI0eOHDly5MiRI0eOHDly5MjxXsf/B/o/pi9q5xHOAAAAAElFTkSuQmCC","run":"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","ventilate":"iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAYAAADnRuK4AAA/LElEQVR4nO29WaxkSZrn9bPlHHe/q8e+Z0ZmVVZlV3YtdPdUVyPonqZFDxohwQNVAonhBWlAjAYkdomH7JKQeBikFiCNAPGAhDQSVW8jkJqHQV1iaGamC3V119qVW0Rk7Nv1u7n7WcyMB7PPjrln9sBDeo1CXJNCEXHv8ePnmH32Lf/v/30GZ+NsnI2zcTbOxtk4G2fjbJyNs3E2zsbZOBtn42ycjbNxNs7G2TgbZ+NsnI2zcTbOxtk4G2fjbJyNs3E2zgagflHfE8Jf8M3rP1//vVyjPuVatfa79Xuuf2b9nuvP8Wnf8f/lmcvPrT/TP+45/t/e69O+e/35P+1zCtQ//k1enfHuu79l/0k/w/8fx3e+803z7rvv6k1/zy9EA/13f/2vV5d/abL99PEi1ONGMZ0ym81gNgOmTKfxuln5oVn633TKFLgzmzEtro2XzGA6jdfK3+X9ZjOmxQdmcs98zZTZ7A7pU0C8fpYeZriP3D5eefv2tLjX2tfLPWYzptPbzIjvOZ1OmU6n3Fl77+EZp8yYxadIN5ymOck/K4a81+qcxeew5/f8X/v3/psjfgFjYwL07rvod3jXPmnf/7d0CH9Da3O56x3gVVSzCu89VVWhlKLrOgC01jjnMMbEG4WADwFjDFopeufQSn3COuh0vwAYrfHe40NAAdoYQgj5XiEErLVYW+H6DpW+MwSPVpoQAkorQgCV7mu0xnkfv1MpjNagFFopur4neB+fWSlC8IQQn6N3Dq01hIDW8d69cxACtqrw3q9axuJ9jda0XYdS8Yqu76mMwYeA1gprLM659H8t9wqj0aiD8D/3Qf+tp/Z/fADw7W/jN7HOGzEv7777W/bb3/5e/1/9Jz//Ny/t7/7XR/MlAJNxjUovKoIik6NUFB4ArUdZiLz3EAIqLYKxJl2vUGkBfQhxkY2ha1u0MXmxggiR1nRdj9IKay2khRyNR3HiFRhdZcHW6f4BcM4xHo3onUu/06BIC6ao6yp/v7yDdw4AY00WeOccla2o03croLJVFsyqqgBwfR/nRSkm1tB1HZW1jOoqP5OCOCdtYJQE0WiDcz2965nubP3Nw9PFV37v98Jvf+tb39Lw3U0s9WevgQIoAvyX/+G/vjU2/kfWmluvvXEznDs3NVFgSBqnx1obNYX3WGsAhVzjvQfSYhPoug6tNVVV0TRN1ALGorXCuSgAfd9jjEEpjVJxwbwPaVFFA4BO2iUKcpyCvncYo1FK0feOqrIQKLTOMF3GaEANAqpAKZ2fUWtN33cYY4jBQ1xy2SR977DWohS0bYvWJt1HpedReC+bK2o0WS7vHcbYLPTy7EopqqrCGM3p6ZwP37/bKajazv323/gv/qfvfec73zTf+tZ33We93hvRQEoR/vZ/6msHF5RWZn9/NyiFquuKvo+mqqpsVNOmpm1bIO7Wuq6SOYlGSmudJlYnoRm0i/MumSOTNZkxw2JUVUXf9+mZkkZJ941CqtJCKCZb4ygwrqeubV585VUWbiDf2/tkpvJiKqwdAyKYdf5OH6KZUklzaa3wPqCUZjwepX+rbIa6rksbZ9DKYqu9N+naCh88BFbmxBjD3v4uW9sTvTydq6D9dYAf//jpRtyVz16Akn5tRlUw86b3yqfdbdJOiS+a/YG0wFprvPO4EDeJCISYBtntWXicT2o+Lmpc0LDyWfF1xL8SkxkFiTzhAMGH9HmVd75ScXG6rsclXyYKyiA08rc8Xyn4+Zr0rEpFk+e8x1qb3yPOzfAdVVWt3M8nLSjCKz/LZlzrrH37vk8CT9R+3nSf+RoXY2Mh9hQ4NUZZa/IiiWkqhUMmHIYFloVfXySZIGNMniTRViGEPPGyOKX20Vrnneq9XxFcpVQyd6vPJj+X71ZKJ+3hKTWaS/5Oea91gQKy1rTW5u8XPy9rq2LDRL9tMIviN0L0l+SZrbUrWkg2QdTCaiOaR8ZGMRrZ4TIhMmml7yO/H37ussaSSZB7lRomL6w1EKDrurSDFX3f5wWQRZDdK0PuX97XGI33oRCkkIRHo7WhbVuUsnkhxbyUQqKUoq5renGEi+8TP0yCCPl+EdBSI8o18pxREw7KxLk+a/VSYEs/E8juwabGZy9AMmezGWq8Te8cbdswGtUpWgnF7ur54P27TLYm7O/vsr29lTWJ613erXHSA973aRe3BD8sRhS8AHjA4JzLP3OuT2o9+l9RC8aFkt0M4muEJJwe7x1am/x/baLAt22X39F7j0uRmCxgFLak5ZzD6GROiNqSAEpHs1ZVomV1ev74Tk3TYq3JG6HvepzxQKDvHXVdc3x8ynLZMN3fjQ65Fm3oc1QoQrbJsTEfiNu3cQ8eo3qVwtPBr+j7nqqyPH70lBfPXkLw3O07tra3MFWNUhFzMYXajkJgI1ZDMjEFVuMSniI7GYaf6yQEEmU577Em3ks+F4gaMCSzOvwBW1l80jjif4gAinmU71zRLhAhCDGLCVKQe4spk3vElyHOlRI8TCfhjhiYUgqjYH5yglcKYy1vvfUmly6fp2na+CZBzKmOeNUGx0ZNmLE2RxNA3tnGGJbLhoODQ1TwfOGf/V20rXj08x8zP3hGc3qITpOqbYUyJoe62o7odcRxtILg+ri4CQvxxsTQXSk8oExyNG2IwqIgEGh8wNqagCOQ/BNl8TiMNRkL0gmPCTicOLDBgbb4EMFEkh/jvUfbiiDfrRTeRRNTCWiYcCutFE4psJqgFMFYPAqtLa5bYnyPSxpUKejbhuAdKM14Z59rX/pVjp/e5+j5U1SCMkKImwA9mHj9ymmgpN5nd+5gRhO0rvOuDMEXzqBHa4PWiun117n51W/wuW/8DovDGYvZU05ePOPZnfc4ffGY5fGMZXOKUYrR/kVG5y4zufI6k0s3cdUEM97CGkPfd3GiXc9oNMrRk0q+hHcOnRZbdmYExVUEBwHnXdIEiuAHTaa0QqUspQLa5I8I6p1BzyIqEgBREHfvHNYYur7HWIsyFmUqcC3d6RHtwRPcwWOWTz9m8fwhwXu00dSTXXYu3+DK7c8zvX6b7YtX2b92i+9/93/gxYN7edK1To59Mu/OuRW/aRNjYyZsOp0yb122y6KIojPtEhgXQTjfdfSLOXjP1vQce5evctE53vj6X2Z5esz8xVMOHtzhxf0POX32kNOPfsTJ+z/AjCbYvYtsX7uNOX+damdKtX8Jtvex9QjVd3TNEpLWUz46maY2URCURhGd+5CEObj49wA7JPwG8N4RfKCqK+pqlF9ZJ0gA76KQaYW1NYooPDalQcxoC13V6LbF+J728Bnzp/fpHn3A8sVD+tMjgneMtnfZv3KT6bVbTG99jouvv8V4Zw9b1ygUi9MTfNvgk49T+jniz8umre1mc9kbu/sMqCHuIl06mTHcXC6b6Ns4h7EWYyydX6CAxXHMA9ajmqoesX/jNvs33+CNX/9tfNtw8uIJLx/c4dlHf87R43sc/uT/ol0uULam2j3H5NINzPnrbF15Dbt3ETPeRmlN6FqU99EUAD700UfSGoLHOyB4tLJ0bZu0lCL4IZ9ldDRL4svE+/ghygue4JLpUBo7GqG0RrdLuqMXnDx8n+bpx7jDpyxnz2jnc+x4wrkbt9n5wle4+PrnmF67xXjvPNVoEpH2vot/uhRRpWhr3d8rQVRBunv3mYPPK2NzONB0yvzJ8+yclkhpzj0ZS/AhRxsU6Qggg4XdchE1iFaYumZ64zb7N97gzV//bZrTY2aPH9Acz5g9/IiDjz9i+fAD5n/+fzOrx9idKdX5a+xcfwNz7ip29wJqtJVD7dAso4AkTeM8gMrPGYq8HZBzZUBeSGttVLzGgkqouGtxJy9pD5+xeHKX5tl9moOn9PMTxts7jPbPc/XtX2F68zbnb9zm3PXXsaNx9KX6nuAdfbNIyHW8Z9f3VFWFjl+dn0PwtBhd6uzDhRj6bWqJgU060Yl+UFdVykcN6GwM44fEI5BheXG6S4ymHo2yn4H3MX8kgGM94sJrn6MejXBf/Qa+a2lOZjy98z4H9z/k+PE9Th69z8t7P8ErRb13gdGF64yv3CZMdqj2LzPaneJU1DCVJZq9+BBZ+EXIh+SuwtYjDAofwAZPPz+mPXhM//IR7aMPWB48pT09JgA75y9x/tbn2bt2i+tf/Ao7F69QjbcwCV4IrqdfLlZAzaqqEoYVQ/fsqGuVU0HW2gKOCBlDkzk0pt7YEsMmTdgMqnFIwrMKv8cc1SI6mmZAWXXyFUIIjEajHEnIxJWoa9ZUIRBcz7JrI5XDGEZ75/j8138T/2v/DO1izvzwJcdPHvDy4w84uP8Rx/d+yvH7P8ADdrLD6Pw16ks3qS/eZHT+Cnq8g3N9FlIBIus65u2q8YS+dyxOjtHLI5YPP2D57GOaF4+gmUdneWuH3Wuvc+HWm5y/+Qb7V29STXaw9QiCp2sb2sWcuq5xSbNQMBQk9BfEuStoHd75FUTdWktVWRaLJvmWEsYDmw3CNoxEE0Pmtu0YjeJOkAUBlcLkYSJEwGRy5HqAEqEtfak+TX7f99lp1SGwOD7Kn9k5f5mdi1d57Z/6DRbHR5wePGd+8IzDxw84fHiHk6f3Obj/86htxttMXvslzv2lf4HgXOL3xGdo2xZtK04//CEnH/0Qd/SC9ugFvmuot3bZvXiN/euvs3/9dc7feJ2dC1dAG4L3KDyu72kXJ5FFoBTKWnyK+LqEB0nIv55nE40UQqD3Dte77O9EJDrNeDJtEUj0LF45JLoYou7jAgxJRuf6hJdJjkk4QSqHwS7hJwLnl1B+Bt7Sv5umWXEg8z2EihE8ru1YNkustexfvs6FG7e59eWv0yzm0DccPnnI4/d+xJ3v/x8sPv4Ze1/+TVQ9JqR7aKWiuWkWHP3g79GfHlHtTLn2pV/h3M03ufrWO4x3p1TjSfRP+g7fd3TdHFvZDHiaRALTRfhvrc0phzJNIpuonKOofSOWMKQ5NL2LJlYlRN37CFRu1oBt1ImG08bE8DUlIkHyR5Y+xLxYmbcKBU+nnDQgq/DstIaQhUjUfJmTEpMo6YZABDZDCLi+pW0WmR+kdMWVt97h/Gtv8uTnf0Z0oi0mYTdRA0TmX991OB+odvb5jb/277Jz8Uokp7URBV6eHGcBV1qjTRQerTVt2yYmpM2UjTLnVSaXRbPKe8nv5Xp5x0ym0wanHX3fMR6Pcu7x1UtlCJA4m2HH25lqKhORHb7AJ8xW78OKyYCBwiACMXBx4qSKX1JSG2Si5bOSLigz33U9yju86zqa+Sm+a6PAoAiElaz9kPA1QzpmNMZ3Da7rE1oNVXJ2RfjrOjnCREGvrCRxh4Ut2ZdlgrYUHnk/oWtoFYVH6URxVZFfFIKj63q0TnPxmS/w6thcomQ6TfkqTVXZvPNyyBlCRoNFqGRBxXxJvshlLRAnWBzpruuyEJaLJjiILIaYwPIaGISzquqUbO1zEjIkwpc8Yw6ZQ8Aai025sJgrqzJMER3uyF/u+pjIHY9qaqOpK8v79x/x83sPIyBpDEYprKDY6ZlMikRL4ZE5MiayAtquo10uMX2D1ZrDFmDVhwwUG3ZDY3NINFOO1dMV6kVJiIqXDn5R13UrqYCSPJZJX2mB1kN9uQeQ/QcRwpJHJFpMKLHihEetprNPFpzL2W1jLSGlJVSiv8ZkrB78uyJSFABvXEUBni8b7j455KPHz3h+dMzHT58DcG5nmzevXeHahSlXzu2zN5mgKkvT9fRJCIXsL/cVcz+qa7a3JpjxhOP9a/yf3SXc4Yjf3X7OqKriZq0qtGo2HYRt0oTdwY63V+x6qQWapok5GxN9BaMNwVpIqlp2jmBBIiylMJV4h3yPCF65o9c/J5+Rv0vWX/m74D2tixEjKRUiFNIQfMyrhUC7WLA1mTAZ1TjnOTw95dHLQ+49e8GL4xOevJxl0xwJ/oaXx6fMTu/gfu7YGY957fJF3rx2mesXzzGpa6xS9N7TpkCk6zpMMuHLtuOnP/1zfhDOc3j7G1gVaDr4oNvhHX3CYhkjvkDAmFctlVHkwk6bPpmdgS0XtUzyB+qadjGPYa5WaKMz+ixRlQic4B2y0OJId11HXdcrlAoYHHGhXZT4ioTDWWMkqoTk5lzvYnmPUvnZFaCMxhtN7zyVUVQm0k874NnBIfeev+DB85e8OD5ldnyazPTgu4zrmnM724wry4uTU04XMZ2zaFp++NFd/vz+QyqtOb+3w5vXrvDG1ctMt2M6gwCz0zl/+tE9Pnj4lOP5Ams0k6pi2Xsq5TjoNV0difnOuTiv1We+witjc+I5neIfPUWrgd87LGKkfpWRlHc++xRl+Dpk8gfeszjTck3JKhSHdP2zYrJKJmGJMmujUSikiqO8Z58Ww4RAZS3WtTgqHr485MOnH/Hs8IjHL2cs25a6ioGz0opaW0aV4eL+Hq9dOs/nrl1hezJmVFccnsx5Mjvk/fuPePByhmoVy2VDA8zblrtPnvP9rQ+5euEc53e2aLqeDx4+oe0ddWUxWoGtcV3L5+wpX9pr2bMBHwzGaEajEe2i4eTkZGNLDJtEou/MqCc6+Q2BwLCIcTjats3YjrUW1w5+hoS9okFyKoPBZ7KFsym7vNRaIrSl9pHPrBLVGWgfWmcKhlERVpjUI5x3zJdLnp+e8PDKO/STXX76D/6EvutyeZFgMpO64uq5fb742k0u7+2wuzXBGk3b9QSgbTsmteWXbt3gl27d4OD4hCcHMx6+OODe8wMOT+csl0uavufO46d8mDbCuK5RWrFoGi6fP8/28w/xd3/MO2/d4MLkEk0X2QPlJpzUk00tcVy3Td14OoXjuUtMPoM1ls5HYSk1AiQfJnGFhNwF5FxQaaJKf0c+W/KK1xHcdc6xDNFGcl1lK9q+G7AWE4V/sWy5++QJi6bh4PiIzjnU7lVC8CjXU1U1lTVs1xVvXLvC529c5dzONtuTSPdw3tN1PW2fvleeC1g0TcyTTcbsbV3jrRvX8MDD5y/58NETnh4e8/L4lJP5AoBl03Dj4nneun6Fr37xC/z4737AeyczGl6jK/AzrSNpTSnow6sWhcmYTjHtC0DC8kFYUOC7ZIq0CEDUKuPJhK7raNuW8XicNct69UQJCQjldb0kpqTDlmYPWHGarbX4EE2oBAEidE3X8uHDB0Pejej7+OWSq5cv8ea1y9y6eIH97Qlb4xF972i6jq53MT2BENaGiLHUpMKdJr2b0Zpbly9w++plnPc8PzziwfMDFk3Dpekety9fjNRcY2g8BK0jkyAMJh+lc2Vt2zYbW2LYaDJ1RuU92FiCU1YhlFxia4Q071bQWp+y7mW5cJkDK32Zuq6zYImwlLhRXdcr3ytmUcL6QSMKVUPFKKbrmO7usbu1zelywbgesT8Zo9/7h+z5Ob/5u3+T8xcucTqf40Pg+HS+Eu1VBY1FAMlylNhO3/fY9NnFMi56VVVMtydcnu4DEfD0wGK+YHu3xiSTW85PCCET+eXemxybq8ogqm+zBhJGPySy/eIL+wFIDB6tzIoQlE4xDDhPaebyVxfYTrmQ6wAjkPCauOu10VgdozFjLLgYoiulwHteu3IZqw37e3sY1/HkT/+X9HvN8WKBW6s/E+RdUhZKKUajUYQuwlAsmLVcyuVVVZU3jTxz1zs6txxI/MB4NEqMyqFIUjaV+HS96+n7zZov2HAyFWA8meTa9bKEt+v6lKhUOSQX6miZspBR5rrKaKxMuJYdPgSxLjWZmMP1Yr5YLepouzaSxHyMuiSzffPKVYL3dM7hOh/J9yGi7DoyviJCXcAMQNY6JdugzN/JNcL1aZpmFa0vokit0vckhFlKidq2JQSPD36lFk200KungTISDXNrUzLS49xqVrmqhk4YsQIi2u2yimAd4BPNVBKpSgBxEMTVytd18HEFDU9arqrqmB9Lgux9ANdTWctiERmRgVQC7R22ihpMaYUmEt3KyK7MtkdfpM0/X8essu/CpwOfZSQaqztcjGvTs0a6bbyXJIgjE0FqrDY3Nlo0VOao1pOF3ru8m4DkxMYqirZts6YocZ7SH5Lfl5FcGZHJri8TleXuLhfSGJMbIFSFiZO8E0hkGMHOWA2bHHU19DMS4ZYhZlLuJYJdVpLKPA0FlD6bYdEopa8UAxKpPQOdOoUoNXxfn8hwWmsWi8Uml3gDAlRk4yGRyoIkNCV0HkJOMRNaa0yaxHL3ycSW2XYg72r57LoAlfco/RFxaMWklIvbJ8zIGINLAh5TDzo61aXZS98lWrE0V2WwAIOwr9SGFZpTnkVGKeASRa7DF6R5Jad5Bo1r06ZzzrEz2SwO9NkLUHq/6XSKd0PDgjiZgs2kPjldl/lC3nn6bqjSXM9C+zUTsR6Se++zw1o6qeViw6BZ1jXCkOMK9H2XtUT2QYxBJw3QdeLPqBVBLE2uaLacJE5DhHugh9icG1z3/cpnLjeGLoQpmvJI3xCBHDasYdOc1o2asDKcLkNsWdRyMuq6zkV/gh7LxAHZ7ykdzLquV2gbZRRURl5Avl/ZQqUckdS/6ldIKxq5z9DoKSLrwQ8d09ZhAnmuuq5XfBzBqeQz8nzj8Xjl2cqOHzA45OU7lj8v2+9JjlBrvXFO9EYFqKRclrteTJhMVrb3DD/XWrNcLv9C81T6V2W0UtI55LNyPxmlD5Jr09XQV9H1PYTYBIviu0OKIq2xVLYaTG9hwmC13Kb0ZUrnXuZntWfRaj6v/Jl8Tp7ZaJMFNQyMYaS1S8SW3CvIByqG87FTBPAJjaB1pLvmSCXlzHINfFr8tm1T6zYz7CqGnVgKQ6ltyutkActrypA/hKhJMj1EF3hSzo25WG2qqtjnMYXxENdOYAMRJNGSZfOEkqJSJoNlE6xTdeVdPhG9xT4VKTIL1HWFUqIF+5yXqypLP8jfRsZGNZBCmkYNNNNh4YSc5fJiiW8kvo9EMOJnlJNdhsLy87KPYtlkqvSX1jPtpcr/pOlLXT9UpHX4hLvAEBGWKPM6Gq6UYjwefwJ3kmtzBFhoLBiEr4w+S221SrQLOZgY2uJFp7rr+lewP1AaM8AE4TjHvj2y+CV+U8LusvNLZ1R8ibZtqetIlSjRXpnYEIZaMpn4KlFNSzVeCmIZoaEUXbquruuMs5QCp1QklLVtizWT6GyjqJNfU6YU1r+vFJIy1C/53OsCHLXIkNvLPmEu3Yk5tKihh1Z+4kQrtXkgcWNhPLNZ0QuHlV0T1fHQbi4vaurSKotaOpAldaP0f9ZzWjJGqZq19D/K7DsMiDUkk5gSpiXqHfKiilkl9pd2PUppRvVoBc8BPlkI6Fd5TOuaUwREnmc9Qiw1G7ACInrnUlpo8Kskt1gCkpsaGwvjmU5jZMPg94iDVyZPV/AdVdZ5Dzu2DM2BHH0NaZEuC+MQ2g7qHgbTKPdcF6z4nJEgPzjNhdOaynOUjoi5EbxKkWvHyhKl8vnkO9fhh9K8ls0Syp99GrYVG0ilgKTAzYZ3ipdJDdomx0adaK1N7p8TJ3ZwYJVSuRk3JJ8glfWUpkDyROKnlCizaCkRmJIjDatNPGURSt9KfKnhOpXNqlIKbW0s8EnOqa1qeh/zd+IPeRXproay9MeumGulVNaIZUqivKaMLOV5S+CxDBiM1rkFXsTSYpeTwe8bsLNXTwOlMWUgu+uCZZhHIJevrP+uTEpKakMSojJKv6J0vAW5Lf2GEpwrzUbpd0ib3xACy2VsrhB/R/p3FMS6qvAhCvuorrHGZrJ76SR3XZcbf8KAE5XvINfLM8q/P80kloLvUmnzeDyiqmIfotiyL5k2PfhRm9ZAm8eBUnJPJnDVRJW9CAfV/8liPpu1zYAtmU/sctnVwMo1AubJ70R4yu5d8WerIXaMDgdT6H1skxeLAHRG0Vnzr0RQYtODauUZS+1TmrPSYS/TMCUuljWzD7nnQJxDKLvZiy/pvXt1ozBIKGkQx9Mm1ZqaS9LnxVkJzwVwRHJIMVlY7mRY9WlKwSx9ifJn8jzyfbKgkEL5+K+otVL3VPxqMhgVTZckL4P3dH1H33XZROX7hdV0StnaGFZDdhEMydWVQlzeS9556P8Tss8j8YNKfmRd17i6R9nNlmVsPJka6Rmy24aCwnIHiv8RT9WJjZ6CUonuEXKXM9f3xBN14r2iDxV9K9nLgo2IdiknWrjVMPgpQ7QlvpKna7scBsuCiDmIpc+J25Ra4UnqQTRoGWWJQDRNQ5coHfLH+0gQc32f/y2wsk4+ojGG0XiMtVUunwaFKUqltDaRw60Ghz1Ggu0rqIGKurB5GyF3iWQyeEfyPeQzStEuFyxmLxht7+aURtd1TLa3GW3vJgebrK6DD4zrcazhSqmSrmmGcNaq1G86ZtF94jsbo2mWTTpFJ1ajxoy7nEKlMqSgU65OKZVO0NEJdR7O7siOuHOJdBbTICqbI43rY8sW4T7H+wRsNUIbIYzFv6u6jmiyimj34vgI38cDWVCKrllGcz3eQsyXMBUFud/a3krTqqhf3QZTM8xoi8DQYGrwJaS5ts+wu3c9f/yd/z5FDil90Dvq7R12L16LYX8ybUobLrz+ViSPa+nYYdi9eA09msROqF1HpxST7W0YTXL7Ze884506P0s2F0qzdD3e+dh2l9gc1Lt+8D0YmH4SNSqlsPU4hfMh5i4TVqQU9F2PHWma02PaxTyeEQb0XcfBwztJm0JA0RzPOHr8cWQeuvi+R08f0p6epPRJILQN7/yVf4W9K7cilUOrRJNJjcW1yR1nY+S2qRWOY4M+0JQQmqRNAhR9IrTWBO9wBR5jtKGdHzM/PsLYyLqrqorlyYzDR/cgDHkyFDz88fdXAEUF1Nu7aCHph4B3PfXWLnuXr2NNTJc47xiPJ+zfeBNTVUk7RUro7oUrVHXkLospEQDRJUGSFjTGJCfaex7+9E9wfZc6z8P88CWHj+/lhg1Ka46fPaI5OcamjmQQaE6OskkMIfJ4fOJLiTaUDdd3PaaytPPTFF1G10ArtZJvKxkLIYDjVcWBpjOYT3LJsDFDdOWT81lVFQ0qtc6tufHOr9E2y9yI2/vA6csnqL7Fo4hncFn6Zsn8+JC6qnM2PwDd/ISQEFg5Eef04AWzB3eQczDEbwk/+AcrOEmzmPOVv/qvUY8nCW/SqTxGjlOoEJESWmlVVfRtw5/9r3+Hbpn6DQEgGf3II5KjFoKPgir+n0nNOYdyHMV4/3wWAud6xjt77Fy8CiFgbUW7nDPZm0aTqoUSPGBdfRLOzMYsIr1NjA2e1jPl1PQ5NVCG4d7HhkjSAVUpUNby5b/6r6JNPHAFouby7YKuadAmHgeljaE5PeLk2eN8+mE0dz0v770XFylFOFVdM3t8n/nRjNFoHAVDK1QInM5eZgakhNZVXUefhEisr40mYPIxmWmdYnSoYgsX6cOsksetCBhTMdrZzwGE6zvMaMKFG7dxvRDMAueu32bn/MXMG6/qEduXrqeUCkDA1mNG27uxEWc646Nvl/i+JRRszjLqs9YyGo1Yni5ewUbjEoUBViIEgd2VZMwjGd2nJk5dmtRmfkJJ4hKaazWJRxvYUcJn6jG7l25kSoPkyW595dfzMwQfYsv/5YKuXWb+Tu8c3fyEkxePEeKY857Qd4y293BdG30Iwa6KBYonISZaro78aW0MX/qdfwlsnWNpW1VMr7+OF+aFUlSjEfXW7gBP2BShCYAp3PAUaUZBqPCuZ3F8GH1JpdOxCg5fMCi1Vthq6HpWpc64SikmG6a0bu6wFciRj2gZwSriKTqeuqpZJoMfzYnNqQwRIuHkxPvF8HRU13TLec61+XZAgvs+dgurUjgdgMn2XlTngCEw2dnj3I3X87OE4KlHI+aHBzSLBQGGqg831OXnlEaCCoL3hGrEja/+Rk41xANbYhu94EOuvDVaszw5WokkFYm+aw19N/Q4HNU1Tdvi1WrNfg5AiAwH5xx1PcIm90B8RKGcRJjkVSvrSWMKHGtNyOdvVWsJVF20qK0ixdT1K7iNmKIuQQB1HaOnLgmJQn8iVVGlKtReWH1ACBGVlVOUnXO4rs3YTggBlWrBRP5712GrEV4lMpr3KGFUpuOaIjqs6BbzZMKgb0IWDInenOshRFR+YCDEeRLsS5K4TdPQpLRNFO7osK+0twnShTViPXKSdR88fR8y8q61pnWbxYE2lsqYQdxqOZc09PmJCxdPoZHclU9YTZl1F0GSVEaJLhtjGI0GKoUIQ3kSYX7JHL0NKQqd0ixKp9JnyEcYRBMofONUb0/Z6NNn0wdx8aMARBNXJX53m5BlMeEyJUAGIIVMJ3Mg7Et51/I0QvF3UCqXhA888oH4puT9whD5bmpsNJkqRYKC9XySr6xzVBJ8yKU0sHruFpT2vtzFQ3YbVvNf5Z+S4irOfJcXd2huLtolagSLMbFxQSSQDaT+WHM1sALKXF6Z9ypzY/KMEI/ptiZeu1wuV9iNJalM5ko6tg5D5QbtISV8pdSa4BmpgGsb2moL9ypXZcTyYCG6D020IfoeXddm6gTECSsbIZS+R5kfEm1UCkaJCZW5tb8otyQ7G8hnesXfDwlLUJnvLIlTYS8SSJn4odOG+F+B2IrFWktdVYyqisoYRnVF1/fcefKMe09fUFtDXVX5CHR5BqHXlkUB8szx4WIf6GjKI51kbKBSnl4ZfrIY88OdL/LojW9wsHU5AUF/eSNrvNna+BTaGmNpmjZB/rLQcQGaMOzY4AfOj/wpuUCfVpZcmqp1qoZABqVPNeSPigNs6xpUrOg0WtMrl3CqEXJEt3xfEIBRxebe+IFGoZViNIpHMunRiLbrmB2f8OTgkKP5gqeHxzx49pxlHwX/rWuX+PW33+L83g7LtovpClY7064njEsKb63B+JbGKz5YjvjodMzDRtPbMWoMo2qLg+u/vLfJJd54KkMWVM4H1UZjiI6j+CQZG0p+SWkGgE/sxBIAHDTHQLoSv0l2sjGDlihJZCXfWf7I8UghJXEl8RtxoJjAdd5jFIzqmvFkglaKZbOkaXvuP3vJwckpTw6OeHl0xMvjU1oXoQogd+i3AX509wH3nr3k629/nrdvXqOuLG3X53BcNkqXusRWVYUiUG9NcMFxWO/z6Mav8EjdpDms0vGe8dm1gu32mHpx9Pam1hg23N4FSOrWAdIrJy7kYrFM1SlDAymXFkjYeCUpbL0pecmvgdXMt2S/ywrQcrRtm4UypO9UhUAqpbGpJiz42BRUFjAEh/UOMxpzsmy49/KQh88PktDMmC8bXCAjxRL5xfxUYHdrixuXzrNoOz569ITTZcMf/ulP+cEHd/n6F9/k7ZvXCdbgfDRTfd+xvbVFXVlOF0seH8y48+QFHzx4xHG3RbjyZk6NWKOpfM/ndzzmyR38i4e4k9k/jG/9h5/5UsMv4NjvyNm1GQfq006M5zsM2gNiVUYozIUIi5iv9egMhuZSIoTy/1IzlVWuK/yedC9tTO6LGKkZ8ZrJeIzrO3oXjzl4OZtxcDjj4Nov0412eO/vf595wo1UoqxIh3trDeO6Ymc85sq5fa6dn7K7NeHydI+t0Yi27/nJvQf84IM7HByfcnB8wv/2x3/Gj+/c59e+8DluX72I0ZquN7w8OeVHH93jo0dPmZ2cEhIORAJpt7Tn6qjnVt1yLpxyfmL5yeIFh13PstraKCFoo3SOo3nZ0HuothTzEi8fylUEMxIWH6z22BH7v651YDhnrDyQpUS0S+GR4xEktdJ1HVVVp/xbrOFfti0vnz5l3iw4ns85Oj6m7bqoqXZjbsotlyn890z3dzEoLk33uHpun+n2VhSW8YjaRkwHBc4HlqmU51ffeoNfvn2LP/3wHn/0o5/RA3eePOP+iwN+6dZ1Lu/v8uf3H/H88ITeu5wu6bvYU2inPWT7+V2+dH2P61vbMfsfDG3QqGqE0nPGptpoaeHGTNid2Ywr27sFQrva5FIoqG1KVqIGtmFpiuRawUQkYSg1YqJpRICkRZ5ERWVpkBDKlsvlik9lrI1mKuMv8Tt+cvcepCRnrlUPAdV3aNdx8+pVdkY11y+c48q5KdvjmnFdZbKXS6mTedNGzlHiF8lGOpkvsMbwl77wBm9evcSffniPn91/xKJp+Mnd+/yYSPuI2I5iUtdc3N/l9Uvn+eKbb/DhH/wdPn76IdX1L+O0pW07tPaME8HNGot/dZOpAEPrXdL/JZzPNeNaIq1owipts8kyZjhYTiIx8YnWqa2ywIJWl8IjJkuI+YLnDNqxz36TImJBO5MJ2+MxRycnVMawt7vHuK7ZqmvcD/8e227Bb/+L/xGmir0Klda0XUvb9Xg/9HYUqGFIhbhslnX63OmyYX9ni3/ua1/iS6/f4O//6OfcefwEYyus1uxNxvzym69x+8pFLuztRpJbVXO3HtMSD1RRRMdZ6B2RADdssE2NzdbGOzmdefBFxITJi7ne5fMl+q5nNB4y5OtaSBDo0qfJVNO1qKoki5W8mpIZUKLexpjUVwcCUevcunwFf+ECe9s7bI3HkX7RLHg4fwnpOZwaOrGWWjKjxmmUOFUJFnrv48EtPrBslpzf2eZf/qd/lbtPnvHoxQE3Ll3g+oXzjGtL18ez5BfNkq3dGmE8RkblEBRIha9zm0eiN5dMnU5RjTRDWD3vIgpWzIEtGKoPxDcq6aKl5hEHGQZTVdZU5UdYC83L785dvIpqV0GVlVLYynA6X+C959rFiwTX41zqcRiZXyhbC5bIKBPEBp/MWpvr1eU95HeimaQfUAlXVNbivMf5wBtXL3P7ysVcdbpoOkIYCicz1MGwuXIyGam6jUzLTY4N14Xp7OuU6hwi+lumE9ajLAEUZcLFnAnrrgQES8Eo/SwRHjGHci8RnqGaI1FUiQ5x7JdYx6jR+YxGa63Bx4x8uXDlBoGBYlJqzVIjlb5eCUUMGhOWbUcfwKvYOS0En59fJTpMFBapKxt6Bg1Fi4ENExI3WJVxZ5Z4w8Nhc+WiRYLU0HhAQEbROmUeDIYy3xKRLSdeNBgULfOKJKTcs+zSWjrlsptRMUTuU6VEKbAgpUGReeicS7yh4RnLOvYyP1ZqQcG5xLSOx+NP+Gsq0gjQamjeUJp0IDViHyJVkIhzyCcu2letR2J6v+ntaV5w54biuKwJjEkHzpJ3KQzJznLxxW8qzRQMGXe5TjpdlDBA6XOJEOYcmDjSSsUmCVCwJAXmJDnfaYFTH6PscyUYQp5bcn1lmkUERX6+Xj0rHVzlmcoeQ+tVuRH4XNVm8hyDTziUS7+ypc1AonOspiCG9MQQZQlp3PWDlimFRyZVEqClcJQ4UJlYLX2osihxHUtSKnKTRfspXXQbC0M9GcnMaaVT7aeYyOE5REiF41RqjNKXK7WxCLwIoVwr96zrOm+I0lGW0xoFdhBHOvs+6f+vngAVhYU+h9px18okRyFKzbNDtNnaRGpHqY1gtRVe2TyhDMNliOCJWSprzsvG3rKIpTkVYNF7l2u0VHomocIqRT6ERSdWovd+BV4oBbR8PlncUkhKgRdYo9Ripe8kAYZNwi4a0iSKa6yqXe0Q4twnj1f4rMdGz0xVkFvOCkdXFhWic6j0gOFkugKsLAKQJ1gWS4ZoGWBF65RazyWHvcRjygVVqdITabFH7NARXCz5CSHkFF/wQ5tgpTR1VTGcsTE47hIRlWXXgv+UrexK30a0scyH+Gnr3CaQsD2kUF0N1SaF1odXscGU+EDTaWyLK+Yk+JVJdS4BhFkAhjLn0nkuTVqJ68h91jP0pUaSa0vnuozkcohdCK5PXGWhucc83tCeePB5Uhti/8kmmaXfVmoh0SZlx1V55xxhqdVeSCKspXC5XtoSFz2S2g7vhcYr1BWDa1+17hw5CrsT/5ucOoH3Bx9GpShHFn1wDkvaKgzqv9y1ksqQyZV/Sy5M/CsRurJbhlwr31M65yrRTFwyWXIMlNKxJ0/cIEO5c/CBtmlXHN+Sklr+EW1Ugp4wdDQTISpNXRnByf0DIftscqSmVP+uamQw9StKqoeyu8a6wytNJ/WKdjLarKnoQXWXE7we6ouglcnVdQd8XZOVAioEN+9DMqs6V4oI1OCcgwQ1xIoMMDbmqKq1vFzJiJTnL2GG0tSWGkqep0z/yPOKCRbfRo7mdEnAo9xHsyZz7n2g7TdbF7ZRE2ZMrNOWlx40yCpaLJFN7wd1W+7ksmVL2Y0eVpl6JbZS+kXrJqMs/5Wfy7PUdZ1Q53SSUMEAXBdeUbfybCIswEqN1rpQl2md0nwB+UjydQdc/i8bTfwu71LvAS8d4GLFi6SHNp0L22hVRsQhhqI80QaljwAJx0ltW0ofQEA/GSUyXfpJgnKXVA75nITI5UQKNzs3ncqCLLxpWTiVGYk2kdYFh5EksDRzKh3cElIoeUmlIIk5L9MQkt6AwQTLkGtL0ytc82iCQ9akwsT0/lVsspnGlFLL+JUdbtJiaK3RRg9ahaFL2QCKrXYbHUj50ZdY70q2Lnwlgaz8u/RNjB0OXMltYHQSmFQ5mqDhqB20omna/GwlYi38InGWy6iq9Gs+LRIbjUb5fcoGnCWeJKChd2Xf6SFYKCNNAF5VDQRDNYO83NBEICGy/XAck3Mu9xIS5FV8Afn9ujkajUYrwlCiryWQVwpOCeRBEfUp4jnv1mC0GTrMpsy2aKns4GudtFLMOQ3C5HO4LqOs9ZLvLu9VQhXyLuXnSvOldTqevMCyxHSt/j9qrfqVO60nA4mpfFcNCUb5I7u66zoUg3DJIkjHjTIrD6s5H4Dlclk01x4WommaT+TJRK2X2JCMgQIrJiaGybIQAiSCyl1ntTG4vqfr2ox1ySiz7+v4EKxqyk9z6GE49rz8TA4wjMaYsqf00Nal792Kdt302KAGmsWeiGGwzSUoBrGiU+rARKhK81NGKxKGyy6D4UgjIZGJ2SjZiqVWEA1W0iG8d7i+x1jLaLIdIQcTW8bFzw94kjjOtqoBxWh7h/HOLqauU6/okOvgYPic5OlKVkF5jQzRlCGspn1K4ZN0SgmGghzgFzffOltzk2OjnOiTRRtpnGniM+BnY7ZZhKHM1sdwdDBVUpEhQlVWY4hACjpd+kKl2gcy3A8DH6kej3N5smuWvPj4A1zfx0afejjDvgQnIeDbhhbPD//gO1x84232r9xg//J1+qR5VNcWZdKrxZAl4FkK0aeXZK9GX8M9Bqc9CmOXcouxxLlLjRqqytK+qozE6XTK8fxJTi5GRy/+zjufW9WCVG8kG/4piHJd15/oYComsMRW5F6DAzocTmurGmUiq682msXJMYePP+bl/Y84fHiXw0d3aY5n+L5jdOkWQdtMRclob9OgqhHbt99hfu8n3P/BH3Hv+99jsneOczffZHLxGudu3ObctdcY7ezFZgyA66TBQaBru9yJdsB1hmSvmPB1E+e9z4Q6OWZzSJ4WBDM1FFBqraHdrBnbmADdmc2ifUxaZjSyK5EFCc9okq0uG32XQiJ2XFS/TGLJI5IFloYNSsVkp7FVFKHgmR8dcPj4AS8+/oCjR3c5efqQbnlK3zQEW7N18RqTN7/G5MprVBdvoG1F37UrWq6q4/32fuWfZ+vtX8cdPccdPGbx4D2e3XmP/md/AijqnT32r77OlS/8MntXb7J/+TrVeBttNPUY2uWctm2iKUoMAHmP9egxTuFqrswYTWXToXQq1Z71Az4mWrPr+o0fOLdRJNpaG6s5fXGCHuRJCMVOkehsPbwtQ1r5dwYZfdFXWseWdEobXNeyOJpx+OQ+Bw/uMLv/ESfPHtKcHMadvLPP+NINRrvnqS/eZHzxBmqyS4+wDof2L2XuaoV+ur1PvXcBbr3N1tvfwJ8e4g6fsnhyl9PHd3l592ccfPRjlK2Y7F9k58pNLrz2Ofav3mL74lVGW7toreiahr5rV5zz0pGGgcFY5r1sndiMbjjVKITVg2mSEt7o2Dipvq6rZLNXz/0sF0M0hmuJ4bRfrWEvP9e2DcZYglKMt3eJPXkWtKfHHD55wOHDuzy/8x4nzx7EJpYhMN6dYvYvc+6tX8Wcu8bk0nXUaBuddnHwMe9lvYPkV6BUNp1lwlYWx3UtoWti8yulMXsXGF28TvXaO+y0Czh5yfzJx3TP77N88ZDDH/0j7v/gj9BVxd7V19i/9hrnb70ZBercRcY7uxACXdtEP0yp7I+JIK2XPMf5UcmPUwV9Q1Dx2K1jk2Ojpc3iMJaZ7zIqWaFyGEOvhwhNWIBCz9TGYkcj6vEWy9MTTl885eTZIw7uf8iLex+wPHxBOz+hdz3V1h6TSzfY+eLXMeeuMbpwFTPZxaV2Ra5r0a7HSf9lSN3EBi1QpicEsBR2oLUWIw0QhFzWdzjf4/uYS6su3aK69FrscNbM6Y+e44+ec3rvZ5w+u8/J43vc++M/xIwm7F25wbW3v8rulZtMzl1i78IlrK0x3tO1DX0+OippIq1xfjXChIEDVZZNoTcK9W0wCgNOCtZdGSVpHTt2dF1KVYTY6kWF2M3LVlUkbCmDsYbF8RHHzx9x+OhjTp/e5/nd91m8fEozP6EaT9Bbe9hLr7Nz7hL2wg3s9DJ6vIOtRylj3uPaJpE0AO+xdY33EauS8Ffq1FRiCsQWLrGqtm0agMxPlmbgAzQgieDIHfJNPO819B1ow+jSLbhym603v0Z3eog/esHy2ccsnn7MwcM7zD5+D5RmsneOvSs32b9+m3M3brN39Rbj3WkkkQF91+aUS1XF7vVRw+scrcl8W2vpNowFbbY23jmCkS6oFqlTklKV2LAy9lE29QhjLPQd/XLO8viQw0f3mD28w+Gj+5y8fEq3XGCqimrvAluf/xp7529gz11h68J1WuLk1XVN3zYEF0nxsZnlwEvSWqO9xyuFMik10PcErTG2XnHK27YlKI0Zj8ANpcVaqdgMExiNxxgBJlOOzTlHJ/TX2kaBCrGNnjIWu3cRt3eJ85//Gt1ySXf4DH/8nOWTuzTPH/Lk4zu8uPcB3nu2phe4cPMNdq/cZP/aLfav3EBXI+rJduwPlOdxOFZduqot/CkrJmEDY4N9okEth6y4REwRdY4ZeWNiu7bgHYcPPuLpBz/l2b0PWB48o1vMWZwcYozFB7B1zWhrCzvZpTp3mYDGHT6leXafhfo+vu8SxSHB+pAXTrQcDI2gArEOS56NHMnFYsiy6ZPsZukcEp392Pf5MKU1AiEfaYCK55USQqJ/pHYxRMdWOtyrRCHRVY2xFQqodvaxmmjyAnSLUz7+0ffhh38cTfj2LtNrr3PpC1/GLU8xts7aXSmK5+/YtPDAJgVoVoJwCjmCOmIciqq2jMc17XLCT/73v8v86JC+WaKNjQ0MlELZGozFJpXc9x53PGNx8AyfwlZUPLUvdvUYmI0DTjKAjs7FLhuKeDzAPMMG0sjSZfOKImfapSZL0isBMkGuaZYDd9lEwpnADb2L53TEBLBK7ex00mJFV9fgUyeOSJOtxmOUNkP0WY2ij9j3nBy85PDpYz7+4R8z3tqOPlhGRqQFDak8CdruVTtsJY0ZcorfKiCYuTVKszUZc3R4jMFx/eY19vb30Frllre5KVU+mDeexiego1KJ4K5iG+HsU0E2kZlG6vrcKzqnBZKfE5OW6bwJL718EvEr+CQE9Uo43eZOqj6DfNKeJoT4zOtpGSkGlFSEcLBL0phokphY9tk0aaNzlQvAYtEwO5ihdOyKJqNpGiaTMdYY6trS+VcUiYZERU2NlYyxMVWUKBuVrbh+8yqXLl9gNK5jaB6GYzFDiHRSmbR4KqDO3eZLAlWMmCQjL0h2SYlI1xCS+SBqLqStXaxsiJolHggs3x0SjpWJZt7FGvmk8UohVYUZjK2A5cjz+HeZEI2pHMkPkrVf1w2VGYIHDWh+1LAhBHzw3LhxJb/jkGiO7IAY6XYb5wNtrlP9bMalyU52XoHM4wXo2phFH0/GeWJDiN1UYDgcTkpt2gQJGGMSgXzoIySRnpyNFUPvdKaXGmrf5Y8kb6VbfNvEz0mTcJnzMld1enpa8GyGBlYwFDaWuJUsust9ml128iMzIGqzqDWH3tEigCULUuZDEv6hwHZKmogEK1JkKOeDbHJsMIyfEkKXgcGynCaEmAdbh+xLH0YmLiO/BZGspK+WqY8yW19WcpZ/5/qqyq4IiPgP0jtIPlMCn977zEGSZyyxIhhqueT71gsMm6bJSLp8ru9XG2aVWfz1dIY8j2yGkvYiG2kymhB7Y3+2S/tpY3OMxGmiJ6ihvFYWvKw8lYkvhUEmuyysk8krKQzrZCzRUOu7sqwxE80mwizCVvKkZZFlEZuEAUnXDUnsipaQvyVfVaLsQxnT0KUfBtppmR+UXJdEimVNWck+KOdHvl820PCOqxyiTY2NOtE6IaLlUYzljl4nWMk1Qs0ss9HlNSWHpuT5DKjs6jUlzbR8jlIoRdDKWq7y75JvXX52nWNU/rwkxIlwieCW2nfF0S6EvCy0FCe73FRiEktzV24c792rK0DMQI914fcMJmTQQrEatJzY0oeQEFtqntYrGcrJMiY6mSGETN6CgZEIg/lT6aTD8hx6lZzq0n+BVeEr6RKlyRABXOX5qBXtUeb9ykYR4/GYyJjsczguGluoG0KrLTfTus9Vzl/xXWEkRxxtaGzMiW7G82C8oe9717WdnmyNUEq6biR1WxxaEqsKhgiJINnnEs8Rov1QF2WsybwdadhgrEmn7JSlLoOfJdBClcqS8wLUNkMDhJD68oQcAcmhedamfkc+HnISwpAARsVjEmJJdIQxRNhtZdN7gQ9ShRo/Nx6PclVsBAR98ssil6ptm3RmR86+UZaLR4zN5mCi651XWtuu7TZaIL8R6Xz33d+y3/7299zv//vf+tvnpzv/9rztu+2difI+5FzS4HjGSRTzFA8mWWUC9pKVLnfe2v9LP0HI/L6ohshaRg0LV6LjpbNtq4ouN1sIud/zOv+opF0MjrMgzFGABMuK7xtSBBUFQGCdqHFUfu9Ss8BQhhTvE6PSUgsPWjHiYa73oVnMq9b5B6ZfvvNw/N3j3/u9dBTsZzw2ZMK+5wHOnT/3nzft4i0Nv9OcxuTioumKYwsY0N0g1QqsmAYB3GTCyt43mfqhhiK8NjT583LmfEuTvlNihhI7ioe8wADeBSl8THXwsQ7d4LxL6QpJEg/noFWVzaF2NHstSmnafFTC4L8prbO59N6ttPaLWq7LzyhcZ5B2LTpFVyExBDpEGw3aFoD3+rb/j/+dv/Xdw29+85tGqe9uJKu6SfuY+Qf/7X/2b/zmeFRfbqNJUGWY7VpH69ocPQHZycYR4WyXdmn6t1wvPy8/3y4i7lJPBnTWOYdrHZOdCW3b4tqWyc4OrnWYOnVvJZZQGWNYtIsV5qNcZ4jfNaknOFzGnTK538T+061rI7G9fNbiWcrPuNbFg3FdfGZjDIvFYmU+Vj6b5kR+f3JysnI/q1RA4Y5PLvzBf/D7v7+Q+OMzXttfzAgBFULYfEbvbHzqePfddzdLBuIXka4FvvPNb5off+npmSD9Asfvfft7Tm2c0Ho2zsbZOBtn42ycjbNxNs7G2TgbZ+NsnI2zcTbOxtk4G2fjbJyNs3E2zsbZOBtn42ycjbNxNs7G2TgbZ+NsnI2zcTbOxj/x8f8Al+vHYgp3roQAAAAASUVORK5CYII="};
function halfDayPop(h,date,start,end){
  const values=(h.time||[]).map((t,i)=>({t,i})).filter(({t})=>t.slice(0,10)===date&&+t.slice(11,13)>=start&&+t.slice(11,13)<end).map(({i})=>h.precipitation_probability?.[i]).filter(Number.isFinite);
  return values.length?Math.max(...values):null;
}
const pct=n=>Number.isFinite(n)?Math.round(n)+'%':'–';
function widgetLife(c,h,a,i){
  const ps=(h.precipitation_probability||[]).slice(i,i+12).filter(Number.isFinite),p=ps.length?Math.max(...ps):null;
  const t=c.apparent_temperature,wind=c.wind_speed_10m,wet=p!==null&&p>=50,dp=a.precipitation_probability_max?.[0],rain=a.precipitation_sum?.[0];
  const night=h.time.map((v,j)=>({v,j})).filter(({v,j})=>v.slice(0,10)===a.time[0]&&+v.slice(11,13)>=18&&h.is_day?.[j]!==1).map(({j})=>h.cloud_cover?.[j]).filter(Number.isFinite);
  const clouds=night.length?night.reduce((a,b)=>a+b,0)/night.length:null;
  return {clothes:[t+widgetSettings.bias<12?'coat':t+widgetSettings.bias<23?'jacket':'shirt',Number.isFinite(t)?clothes(t):'服装：不明'],
    umbrella:[wet?'umbrella':'folded',p===null?'傘：不明':wet?'傘が必要':p>=30?'折りたたみ傘':'傘は不要'],
    walk:['paw',wet||wind>=10?'お散歩：無理せず':p===null||t<5||t>26||wind>=6?'お散歩：時間を選んで':'お散歩日和'],
    laundry:['shirt',dp==null?'洗濯：不明':dp>=50||rain>=1?'部屋干し':dp>=30||a.temperature_2m_max[0]<15?'乾きにくい':'外干し向き'],
    run:['run',wet||wind>=10||t>=28?'屋内も検討':p===null||t<=5||t>=23||wind>=6?'時間を選んで':'走りやすそう'],
    ventilate:['ventilate',c.precipitation>0||wind>=10?'雨・風に注意':t<=5||t>=30||wind>=6?'短時間で換気':'換気しやすい'],
    stars:['moon',clouds===null?'星空：不明':clouds>65?'見えにくい':clouds>35?'雲の合間に':'星空が見えそう']};
}
function makeWidget(data,artwork,artMissing,kind){
  const c=data.current,h=data.hourly,a=data.daily,small=family==='small',theme=choice.theme;
  const date=c.time.slice(0,10),todayForecast=dayForecast(data,date),label=todayForecast.label,di=Math.max(0,a.time.indexOf(date)),i=Math.max(0,h.time.findIndex(v=>v>=c.time.slice(0,13)+':00'));
  const am=pct(halfDayPop(h,date,0,12)),pm=pct(halfDayPop(h,date,12,24));
  const high=temp(a.temperature_2m_max[di]),low=temp(a.temperature_2m_min[di]);
  const W=small?164:350,H=164, ctx=new DrawContext();
  ctx.size=new Size(W,H);ctx.opaque=true;ctx.respectScreenScale=true;ctx.setFillColor(new Color(BG));ctx.fillRect(new Rect(0,0,W,H));
  const w=new ListWidget();w.setPadding(0,8,5,8);w.backgroundColor=new Color(BG);
  const red='#bd6458',blue='#678fa7',line='#e3d5be';
  function t(value,x,y,width,height,fs,bold=false,align='left',color=INK){
    ctx.setTextColor(new Color(color));ctx.setFont(bold?Font.boldSystemFont(fs):Font.systemFont(fs));
    if(align==='center')ctx.setTextAlignedCenter();else if(align==='right')ctx.setTextAlignedRight();else ctx.setTextAlignedLeft();
    ctx.drawTextInRect(String(value),new Rect(x,y,width,height));
  }
  function fitImage(img,x,y,width,height){
    if(!img)return false;const scale=Math.min(width/img.size.width,height/img.size.height),aw=img.size.width*scale,ah=img.size.height*scale;
    ctx.drawImageInRect(img,new Rect(x+(width-aw)/2,y+(height-ah)/2,aw,ah));return true;
  }
  const art=artwork&&artwork.dog,iconCache={};
  function dog(x,y,width,height){if(!fitImage(art,x,y,width,height))t('🐾',x,y+height/3,width,height/2,30,false,'center');}
  function icon(key,x,y,width,height){
    const source=artwork?.icons?.[key]||EXTRA_ICONS[key];
    if(source){try{if(fitImage(iconCache[key]||(iconCache[key]=Image.fromData(Data.fromBase64String(source))),x,y,width,height))return;}catch(_){}}
    const fallback={sun:'☀',partly:'⛅',cloud:'☁',fog:'≋',rain:'☂',snow:'❄',thunder:'⚡',moon:'☾',mooncloud:'☾',coat:'🧥',jacket:'🧥',shirt:'👕',umbrella:'☂',folded:'☂',paw:'🐾',run:'走',ventilate:'風'};
    t(fallback[key]||'–',x,y,width,height,Math.min(width,height)*.75,false,'center');
  }
  function drawDaily(v,x,y,width,height){if(v.keys.length===1){icon(v.keys[0]==='unknown'?'fog':v.keys[0],x,y,width,height);return;}if(v.join==='のち'){const gap=Math.max(6,height*.23),w=(width-gap)/2;icon(v.keys[0],x,y,w,height);icon(v.keys[1],x+w+gap,y,w,height);t('›',x+w,y+height*.18,gap,height*.64,Math.max(8,height*.38),true,'center',MUTED);return;}const main=Math.min(height,width*.72),minor=main*(v.join==='一時'?.55:.76),left=x+(width-main-minor*.46)/2;icon(v.keys[1],left+main*.61,y,minor,minor);icon(v.keys[0],left,y,main,main);}
  const short=(v,n)=>Array.from(String(v)).length>n?Array.from(String(v)).slice(0,n-1).join('')+'…':String(v);
  const name=short(place.name,small?10:13),message=widgetArtMessage(kind,data);
  const display=temp(c.temperature_2m);
  function range(x,y,width,fs){
    t('↑'+high,x,y,width*.53,16,fs,true,'left',red);
    t('↓'+low,x+width*.53,y,width*.47,16,fs,true,'left',blue);
  }
  function pop(x,y,width,fs){t('午前'+am+' 午後'+pm,x,y,width,16,fs,false,'left',MUTED);}
  function current(x,y,width,large){
    t(name,x,y,width,16,large?12:10,true);
    drawDaily(todayForecast,x,y+17,Math.min(width,large?59:46),large?32:25);
    t(display,x,y+(large?39:40),width,large?43:35,large?(display.length>3?30:37):(display.length>3?21:29),true);
    t(label,x,y+(large?79:72),width,15,Math.min(large?11:9,width/Math.max(1,Array.from(label).length)*.92));
    range(x,y+(large?94:86),width,large?11:9);
    pop(x,y+(large?110:101),width,large?8:7.5);
  }
  function day(j,x,y,width,large){
    const k=di+j,dayLabel=j===0?'今日':j===1?'明日':a.time[k]?.slice(5).replace('-','/')||'—';
    t(dayLabel,x,y,width,16,large?12:10,true,'center',MUTED);
    drawDaily(dayForecast(data,a.time[k]),x+1,y+18,width-2,large?34:29);
    t(temp(a.temperature_2m_max[k]),x,y+(large?54:49),width,19,large?16:13,true,'center',red);
    t(temp(a.temperature_2m_min[k]),x,y+(large?73:66),width,18,large?13:11,true,'center',blue);
    t(pct(a.precipitation_probability_max?.[k]),x,y+(large?91:83),width,16,large?10:9,false,'center',MUTED);
  }
  if(theme==='forecast'){
    if(small){
      dog(5,3,47,37);t(name,55,7,103,18,12,true);
      day(0,8,36,70,false);day(1,85,36,70,false);
    }else{
      dog(5,1,41,25);t(name+'  週間予報',49,4,295,21,14,true);
      for(let j=0;j<7;j++)day(j,5+j*48,25,47,true);
    }
  }else if(theme==='art'){
    if(small){
      dog(3,0,99,105);t(name,101,7,61,13,9,true);
      drawDaily(todayForecast,102,20,55,25);
      t(display,100,46,63,32,display.length>3?19:26,true);
      t(label,100,77,61,14,Math.min(8.5,57/Math.max(1,Array.from(label).length)));
      range(100,91,61,8.3);
      t(short(message,30),5,105,154,25,10,false,'center');
    }else{
      dog(4,0,204,115);current(216,5,127,true);
      t(short(message,38),5,114,203,18,11,false,'center');
    }
  }else if(small){
    dog(2,7,74,116);current(78,7,83,false);
  }else{
    dog(3,0,125,114);
    t(short(message,30),4,114,123,20,9,false,'center');
    current(130,5,87,true);
    for(let j=0;j<4;j++){
      const k=i+j*3,x=219+j*32,hr=forecastHour(h.time[k],c.time);
      t(hr,x,9,32,16,hr.length>3?9:10,false,'center',MUTED);
      icon(weatherIcon(h.weather_code[k],h.is_day?.[k]),x+1,25,30,28);
      t(temp(h.temperature_2m[k]),x,54,32,19,14,true,'center');
    }
    ctx.setFillColor(new Color(line));ctx.fillRect(new Rect(221,76,122,0.65));
    const metrics=widgetLife(c,h,a,i);
    choice.life.forEach((key,j)=>{const [sym,value]=metrics[key];icon(sym,220,83+j*25,22,22);t(short(value,13),244,87+j*25,101,21,value.length>8?10:12,true);});
  }
  w.backgroundImage=ctx.getImage();
  w.addSpacer();const footer=w.addStack();footer.layoutHorizontally();if(typeof footer.bottomAlignContent==='function')footer.bottomAlignContent();
  if(artMissing)mark('画像未取得');
  if(small){
    const stamp=footer.addText(!widgetExecution?'v2.3.5\nOpen-Meteo':notices.includes('保存済み予報')?'保存 '+c.time.slice(11,16)+'\nOpen-Meteo':notices.length?short(notices.join('・'),13)+'\nOpen-Meteo':'気象 '+c.time.slice(11,16)+'\nOpen-Meteo');
    stamp.font=Font.systemFont(7);stamp.textColor=new Color(MUTED);stamp.lineLimit=2;stamp.minimumScaleFactor=.7;stamp.url='https://open-meteo.com/';
  }else{
    footer.addSpacer();
    const stamp=footer.addText((widgetExecution?'':'v2.3.5  ')+(notices.length?notices.join('・')+' ':'')+footerTime(data));
    stamp.font=Font.systemFont(8);stamp.textColor=new Color(MUTED);stamp.lineLimit=1;stamp.minimumScaleFactor=.75;
    footer.addSpacer(5);
    const source=footer.addText('Open-Meteo');source.font=Font.systemFont(8);source.textColor=new Color(MUTED);source.url='https://open-meteo.com/';source.lineLimit=1;footer.addSpacer(7);
  }
  footer.addSpacer();addRefreshButton(footer);
  w.url=BASE+(theme==='forecast'&&!small?'#weekly':'#weather');
  w.refreshAfterDate=new Date(Date.now()+(notices.includes('保存済み予報')?10:30)*60000);
  return w;
}
function errorWidget() {
  const w=new ListWidget();w.backgroundColor=new Color(BG);w.setPadding(8,10,7,10);w.url=BASE;w.refreshAfterDate=new Date(Date.now()+10*60000);
  const small=family==='small',row=w.addStack();row.layoutHorizontally();row.centerAlignContent();
  const img=widgetErrorArt();if(img){const art=row.addImage(img);art.imageSize=new Size(small?66:116,small?54:92);art.cornerRadius=8;row.addSpacer(5);}
  const info=row.addStack();info.layoutVertically();
  const title=info.addText(notices.includes('現在地取得不可')?'現在地を取得できません':'天気を取得できません');title.font=Font.boldSystemFont(small?11:15);title.textColor=new Color(INK);title.minimumScaleFactor=.72;title.lineLimit=2;info.addSpacer(3);
  const desc=info.addText(small?'もう一度更新':'あれ？ お天気がわからないみたい。\n通信・位置情報を確認してください。');desc.font=Font.systemFont(small?9:11);desc.textColor=new Color(MUTED);desc.lineLimit=3;desc.minimumScaleFactor=.8;
  w.addSpacer();const retry=w.addStack();retry.layoutHorizontally();retry.addSpacer();addRefreshButton(retry);return w;
}
applyConfig();
const manualRefresh=widgetTapRefresh||String(args.queryParameters?.itoRefresh||'')==='1';
let widget;
try {
  console.log('Widget start: '+new Date().toISOString()+' / '+(widgetTapRefresh?'widget-action':config.runsInWidget?'background':'preview'));
  await getPlace();
  const data = await getWeather();
  let art=null;const stale=notices.includes('保存済み予報'),kind=stale?'weather-unavailable':itoKind(data);
  if(stale){art={dog:widgetErrorArt(),icons:readJSON(iconFile)||{}};}else{
  try { art=await getArt(kind); }
  catch (_) {
    try {
      const v19parts=fm.joinPath(dir,'ito-art-v19-parts'),part=fm.joinPath(v19parts,kind+'.b64'),icons=fm.joinPath(v19parts,'icons.json');
      if(fm.fileExists(part)&&fm.fileExists(icons)){art={dog:Image.fromData(Data.fromBase64String(fm.readString(part))),icons:readJSON(icons)};if(art.dog)mark('保存済み画像');}
      if(!art){
      const oldPath=fm.joinPath(dir,'ito-art-v14.json');
      let old;
      if(fm.fileExists(oldPath))old=JSON.parse(fm.readString(oldPath));
      else {const r=new Request(BASE+'widget-art.json?v=14');r.timeoutInterval=5;old=await r.loadJSON();}
      const local=itoLocalTime(data);let k=itoNormal(data.current,itoHalfDayWeather(data,local.slice(0,10),itoMinute(local)));if(k==='thunder')k='rain';if(k==='kotatsu')k='cold';
      if(old&&old.images&&old.images[k])art={dog:Image.fromData(Data.fromBase64String(old.images[k])),icons:old.icons};
      if(art)mark('旧画像');
      }
    } catch (_) {}
  }
  }
  widget = makeWidget(data,art,!art,kind);
} catch (e) {
  console.log(String(e));
  widget = errorWidget();
}
console.log('Widget finished: '+new Date().toISOString()+' / '+notices.join('・'));
// アプリ内プレビューでも完成したwidgetをScriptableに渡す。
Script.setWidget(widget);
if(!config.runsInWidget&&!manualRefresh){
  if(applied){const a=new Alert();a.title='ウィジェット設定を保存しました';a.message='小・中サイズ共通の設定を保存しました。ホーム画面への反映時期はiOSに依存します。';a.addAction('プレビュー');await a.presentAlert();}
  if(family==='small')await widget.presentSmall();else await widget.presentMedium();
}
Script.complete();
