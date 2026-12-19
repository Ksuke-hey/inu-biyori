// いぬ日和 Scriptable Widget — Ver.2.6.0
// 小・中サイズ共通
// Scriptableで一度実行して画像を準備。サイズはiPhone、テーマはアプリの設定画面で選択。
const BASE = 'https://inu-biyori.github.io/inu-biyori/';
const VER = 26; // サーバー上の既存画像データのバージョン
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
const splitArtDir = fm.joinPath(dir, 'ito-art-v26-parts');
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
    const marks=await withTimeout(()=>Location.reverseGeocode(p.latitude,p.longitude,'ja-JP'),widgetExecution?900:4000,'市町村名');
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
    const p=await withTimeout(()=>Location.current(),widgetExecution?1800:10000,'GPS');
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
    r.timeoutInterval = widgetExecution ? 4 : 10;
    const data = await r.loadJSON();
    data._fetchedAt=Date.now();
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
const LIGHT_ICONS26={"sun":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAADmt2vhrVvswnnYplnPmE/NmE/ZplfNl07Pmk/YpljKl0/ntmeyez3XqWO6h0PVo1q8ikXJllG8hkLup1XXqmW/iUPXplW8hkLisF7Xo1jCi0XcpFG1e0jZtGnZpVfXqmTesmvAikb/AADktGbWqGLks2T//wDCjEbjrmLNmErHllLirmDRmmTBjUnCj0zDjki3lEzVp2PXrGTarmfwxHjesmzwyYHzvFLDhzu8iEXit2rjtWq7hkHhqlrhrl3hq1i/v3///1XjsV7twXLnonPAiUThsWDlsWDfv1+5hD+4hD6qqlXhr2LIfza5hT+wiTq9kVDesWq8hT8A/wD/vz9/fwCqVVV/f3/hq17/f3/cs2fni1wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADowC40AAAAgHRSTlMA+vr79BEpUvjSaJDPFCwS0ylWZwyq0BWs+yX7swsLlYz1kgGsz5UBKElmqvAJXGHQEFln79vd/wkRWBIvh1aX1wQD2B0Lt19sCGBeA6MOLA0jlKQBBAIDAisCJQsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFLqjJYAAAHhSURBVHja7ZZXe4IwFIZzYsJWlljraJ3de2+7997r//+OBhGhNUK57dNzIXnC9+Z8OZyACP2HH6MLFZoIEFaqC4mADFQziYACrAjJLC0tifE27gMXdNgIMgxVFvd4hamknM+ACBVpEZoD3AxO1Sn0TlOFGOI719O0A83OwpsfmUNvVFeJ3Hf/W03HBc7GG9rystY4zbqTimz13/fRNPsRNUilVldTAFMK8/5YrkcX6wQAmNiLkc3Y4ops+a6eEUOxerZ8G8DQTjWyH6lf0+BnbEUC4wDhLbjRigSuPCBMHHCfMhWEu3mEBrRQBh9jXfhMvzcLEg1CDJWiwnfAuyoIzcqTk7KqB4BKJEZQJOz6RnCQggE1dpvI8yFHljlmsY6hu9AbOwjp1uzMhMnZylPJT4DxoA8Uoqo0gQOiM2pEvj4o6chJl4g+qqNKW+/K8SBzhaF0Hd1La61OAoLboBz78sgOQ9fP1C/0LkH8CuFSjP5WtdiprAuq4SbQSqLbRoI61hewJcmroSAqys6bd3ZUKZ/my3W7ODeT7Zk2j4sPJhfYlnLcG+t5KcfNYcsb3fGlvR1ozFxN5wEvoWX0nBTQKJ2Ore1rvnie7JuVL14k0jNLdiKgXJu7SWapvP6H/yN8AZmHIYlhCOdKAAAAAElFTkSuQmCC","partly":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACqs7nPqWiirrSaqLLKoVzFm1fUsHGPpbDEmVW7lVbEl1CWprG0iEq8k1azh0mZqLO0vMC7lVS7k1ayiVCZqLO8k1WLmrG0iEnDl1OZp7GyhkmvfEqzqI+XprCwiEvGllKwfTuqqlWXqbGofEPFlU+8lVi0ik3Ko12gq7SStbXImmTLol7QolymeT6wkmt/qqp/fz+qnIKPnKuqtrzMoVy7wcGsfUTArITAmVrAm2PEjTzDnmD//wDEn2G/f3/EiU7DjkOiormirbOhr7agrbe4sZylsrKlsrinsrqms7idsL2os7uiudCRf0jMomCZZjN/trZVVVWZmZl/f3+4kFS4kVWqVVV/fwAAAP/JoVeyhT+3nXF/Pz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADn4obEAAAAgHRSTlMA+vr68vr4+hPNS0pVTSzOlv4V1BLU9BT4jGWSEPusKxEQAyonJZ6p0VoPD1wLQQ8GBJYp2Yf/R/yrKVyeAckEDSILLJGz/RQoQ2LntAsOQgUOAwUCYa0DAgEmKPwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHdHa34AAAI0SURBVHja7ZRXd5swGIYlBAKx97CN92iSNkmTdI90JN17z///NyoBthGGUN/1ou/xORLwPv6WAABepvflAGwjFXsPtgIMYQ62iyDcutru+qaaa8BzV/Wop015YLJ0uYk6LrY+wWoDMPCEu3vVm/4cE7Mpp2Ei3L9d7S+eu81VuEX44VtN04Z5f4l/Ud0mS32WEEmSMElmAIxMs7VZGhGYKEO08V+MQJOEXHTFRrv/BxFKIu0JXRPk3CvLdCMlbf4rlzIjs7ONRJp6OjWoaAM15i2CsAisza46mBqDCmCFGIfde+DyyiplncJ3AOiGoRdbIx5YWIuF9RkUQGaV2DB+HenvDS8M426PB/Z64Peb71lKxRCohBRBCIPOwcjvfW0smtkxzrAUOpDJfn1hW5mfFSA/gc71glA+KdFhPTAjOSDLKXU6OQDtvohePW84Gqxa1igEeTnwRS0w1girQL5Z+Mrczub89um7/zAhNKd00+8ESsU/suLsfA6PUiTCGnUmHOJ3Y+snXXftl5wNoVWck5OzZ+uPgJXPU7FFvmDEXaPOErgRW9n8O/lzhGC9xEkBvNufsuVRwFJAsMFPH/b5ynUR1phX8URRDCY8UGkn4gCEKKFzwA7/jzlQqpsSHQ54zHcS1QB8hI/n5QDrVNZAcLxR9TJAaWSrWyLqfwBVAi0TKY0sv2A1TzbOoB6Iyx6WUy8AveaMK7rdR5lnQ/Zxw7t6qDzdVagi9osiJVekgP/6h/QHtaQmu3kcAhMAAAAASUVORK5CYII=","cloud":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACrtLqhrrScqrK1vMCYp7G5wMNVVaqXprGZp7KXprCns7mnqq2cqrOgrbWUqKuqtbtVqqqzs8ShrrOqs7aXprGiq7iTsbGqtbq0vMGhrbaos76gq7ZVVVX///+wucCos7m1u8B/qqqNm6qtuL1//3+fsbT/AP+ir7cAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC1mrtKAAAAgHRSTlMA+vn6+537AyzMVI0Lq54RzAMPUBNnMAuwkNlLaAMB3CwtBhJhAkgBrgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALgh/PoAAAFfSURBVHja7ZXpcoMgFIVlEQUU1yZptu7L+z9h4QJBI2Tsz05zZgLEez7uBWHMsrv+r6rN+Bv3Ydc+tfKw1v+8oxRR/ZPrsry0DIEYe+xX+MeWMQoA1USW9WNzu37JPKAJ9C51L8tzGtjo6i+EgWD4kAYklMLQXPiY8m85zErpFYGGZEUoTtTbiPttyDlKEFgs7M2wD3HKrlPwWonZBvdyFl8sQovU5XR7YpaAmyjGPBBD0ownAOG+qv4brRAhxL/Ccn/LiI1MTwivLCDgQcxqfVouhVuFsLVGpobStSCsRyIAkSTuGV4CpZmJLN+ALcnk8LU5oGpdcLmldj8BIGENX8f4IgKgEdNyfwibOla8/wfbBG24SiVHSQRrM7YJJuevrPGVEYcEbsinpy/7+Ky5i1zug+2I3T08O612JSIHKZUrO8idlFS5eI3cunNVFEWnm+5UdAUIulNX3b84f10/3q8NpT6jhykAAAAASUVORK5CYII=","fog":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACutru1vcCGl5yVpqmDlZp/jJm6wcOKnaB9mJiptbuXpqyGmJuHmZyMnKF/kZeNnaCrtryhrreVp7CVpKiotbqqtriZprGhrrd/maWmsrmqtbWBk5qHlpqxucD///+NlZmaqbCptbmyssOdrLSzvMGbp7CirbV/f3+mrrcA/wCzv8W2v8J/kJWNnqSfv7+JmZ6qqqqkr7iirrQAAP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADt/magAAAAgHRSTlMA+vrq/lQT+/8TlZqjmqVUmquaE6VGLSvLFNEQcy2YARBRbhXNz2hoAiwBLKwuLQjbDFf6AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOIAcLwAAAGaSURBVHja7VaJcsIgEA2YBELMaWJivG/tff3/t5UFakNI1M50ptNpnwos897u8oiOlvUPifnbV9jjnCXJ6nhzLX94hwl/YTa+jn+7JZyNMCGgOFzOv+V0DBpeg/c2y9fnBUzyCeIQQpQczxZAsh0hIMBHuBp28w8rLFJLAYK+uD557Eq/YhVSwEKJhAFoWQxa6AuGFUsqkKoFi6rM8iZ/oPNPhU57e53/zNAl7OZ1Qa7lNdIDbO0gDGuN1KcTlvXHM8FGCdw8lN9ZAYnLq9HlKqsLXhrm6P3IQKuwLltO3RAsNV+LTZfg4yybxnUXpc57bcjLwvhq7hNlPSbYKFAZfMuzBvlsxtI0ZYylvoBYQ7AzHz+nF/oBII6DmHNjFYAuDp8cQ9C3bWR3o28IHvwsC/uAMAxhUOtMvOPpb/g9nQYTx4kc+XFqM2ASTNtcsm1qUw5Y0B6f6ccObXHJ6Z2FeQ+Wuxh5nuuN+MjhAiCGcbRwf8qlSFkT1R2KeDQJ7ltcouJ09BPCN7n5LS4pZ1xXzZ50y5Nbf/tfwjsGWBjO2wo7RAAAAABJRU5ErkJggg==","rain":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACutru2vcC6wcNcg5uaqbJPeJGos7hRe5SirrVOdY9niqGjrrVTfJWVqrHAxcZjh56qs7lPeJKrtLuksLios7qrtbtTe5RUiJd/f39MdpGbqbNZg5ecqrSouLiXl69OeJJpi6Jih5ydqrOerLWeq7NMbJKqqqqgrbZwlKm6wsVagptVqqphhptplZUAAP+yvMEA//9heZ2grrZ/qqpVVapWgJhehZ2ZmZlVf3+Vq7H//wBih57///9Vf6o/fz+wusSzv8WZsrK1vMC0u8EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACbpBYXAAAAgHRSTlMA+vr6+VVPVI9aFPrz9BD6+C2rZZal03MPAi1nLZQTCsqwsajM5RcDifvD1QNPBgHSARUjBgOTtAoGLgFiAQYEGiwKb7IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfunf8AAAHQSURBVHja7ZTXloIwEIZJwSBYUJqKrnWLbXvv7f2faVMROAT1Ym/27O+RjPH/kplJDobxJ9UiHmntYQ9CAGEY7Ip41A0gQgh4O/kJoIAgoLebnwHcDyEh/nQQN0r8ByHkAPcjFtMFQtLVb8CcDGFPwArhOxIt8C1SoQAzcpgOMLwqzqflAQEIpxQFoF9gf/9aIOpsNhHK+AH7VYtjM1f7xwJtBNJiXaaqzeLr9PGe86Uhbw6EoFD+QeL/DGQy8hg0yIYwgUgfJnWmkpEhi03pfzoBvDXKIAOYIdhzeiyAbqBamSDKlm3AYUMBqpUQZbNnLSgADE8Zc0C6/hr7KqAFlB9pWioUyBqMF19mXNjPWvIwk4No+LmupCrfAIP7zVE3BmCrBpnr1H08CUHRJVLbzOJh/sIOTaUqFyFVGtIP1/D33mudTtm/r5f5mVXULwPWz/mZPq6U+E8nk/zUrVsGrOdjFdpi6GEnKqnvbj6WJdrWG/ePXKdtaxOysOPIEqMlt1nYdfVFVOqu41gXfK+l26PDWRtTbQHYm/QhcnBPTGE8OtIB9gjjOl8uwi7mqd9ULKunL7pvtbn/iK4r0d1k7wusIkrou1lYf9uyjX8p/QD8PRlB9Px07QAAAABJRU5ErkJggg==","snow":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACutru1vcC7wcPBxsdykqWbqbKptLlyk6ZriJlzk6WptLpqi56jrraUqa6hrrVtjaFriJqttrttjqFqiZxqip6tt72stryos7lolpiWma5pip1zk6acq7Rzk6NzlKdqi55/f39ujaJzk6Zui6ZtjaGjtbmnq66dq7O0u8G2vcFnh51vkp9ujaFdeZVykab///+hrrdVVVVVjY2frLU/f38AAP8Af3+2wMCVprFtf5FVf3+hq7C8w8a+xMWgrLKyssygrrWcsLBsjKF/qqp2jqb//wBtf6MAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABWIUWqAAAAgHRSTlMA+vr6+/RZUc0Ui2fuVQ/v8Skqjk2ry6iUDgyFEpBGtNEDUXYPyBALZlvRbyixDSwBzwMJowQBAjUuDgYx3aGdCqoafQYrAQ4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALiZybAAAAHtSURBVHja3ZRnc6MwEIZVkCUkwGCKjW2w45Ler/dLrv3/f3SSABk4yHDfMtlhYKV9n90VEgDwIm1CBZ0Ml7//+gUhlEyHIgJZFsbYwkgM0p9hq7RhBMU6fQFAd5Q9fDudP6E/OZc6ZZKSgDaU0KMnC8BSByWnHYzPeoGpTAwrM4B13v3GjidCinCpU0pUgnjWIX8USSkz3ZtyCApBvdbuJhAZoNIZVLWXiJ8NfRWCuCaDZlYxs2Oj/z49rFWnQ4fUtcCBoLAlMAtXL+FA0FL/e4Y7MxbFasPpSQEcyY5UBLXisDWEY68ClFjVx009bhEVAER1Fv4p0F0BfO7rATaHr8s1gNusL6fOC8fjwhuZjfBm9bfUTcl9qH0aXjbu76S0rPEpvfuQ3bVXUr/Du1OvfWDnrjtyR9Io1Q+X6rt+uO78+fwH7SXY7fqCaQrSZWsuZMGPVdoDcBZsV3ZzbkPidfyqB8hJuG8CKd/uiR+HQZd8ybdMBvmv+gpWxCGOwzadgJQTGc9rc2/tYO04C/tTZ0fe5V4Fb6V7k4PLXP8iF/5FvL7uWzS5uGJ24eWcaC9a2FH4sQfYhNcb/kd5N4wRfj94s3Z8e0XIggdDgSVjPvEdFg0/D5G/9uMgHX6CQhKFzu4/jlwQyesNeKH2F3JGHUNHJGA6AAAAAElFTkSuQmCC","thunder":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAAB7hY2BjJSHkpq7k1CQnKJyfYa2jEdueYN5g4yLg3F7h5DAmlavhTpzfX15g41odH2zhTysfDiVoaZueo2zhT2yhDtwe4WBjJR5hI2ziEJ7ho6xiktve4V7hY5laHexgzq0i0e7kUxwfYWqezW0iEOvgTp/fwBteYKcfzmJk5p/jJGxikOAi5OBjJSZZjO1hjmuiDe1i0mCjZJ/P3+7kUlpdIWNjY25jkuqVQC/lD9VVVWFkZitfTatfjevfjhVqqo/f3////+YgluCkJCFkJCLi6L/AP+CjZORkUgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC+QzVbAAAAgHRSTlMA+vr6+/r3+1ZT/Cz8LwqXVvEP+hDOko7NzZGt12tnDaoZ06EraWwCzwliFS1hpAVWFq0vBJ8uCV8DDAPaS2GHAwQB/SUXCwFYBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEuI/I4AAAH1SURBVHja3ZbXdsIwDIYjOySYACEUSNmblu699+77v1Atr6QcaJ2rnlNdMMz3S7+kQHCcfxkB2/14yYDvrVNKb/aOLfldQmkOg25Z8YxwfM1ekQcuWJOCHGUsbIe97R/4WlMUEALeCFdTSpqsvNoQIsIRxSDiAYCtFLSJaZlgSB6awVL6NeiJlCokz5+4IlyCb/dw/Cr1dx3XdLuLjQQSRwEAVwhRzgjQV6+8yKdSEmOIgMDxIKwl42yreRAwIL7Q2UHWCd+Scap5ABBqMhOqeZmJmPm+x8jpXMaY5j3QVdoPUnAylkUhMS+7FgJP0kKq+n4cQ2KHaFuJwNMKr688dVNusJDam7bkKVOmghOI2aUGBMtjfK0ETyHRs0OR+riA8U2QN4s4D6VNVQTQRMF1Xf/ZS5mKU7uuxaozolqFgo8CeSgFcS19MZXP4k3dm+hI8AV5xAXeZre/eMH28yoYY/kO592jinhfwej//OU+KGKBkvWP06SDgqk1Px/wDoqd0s5kf6O6byGYYceuOxp1jk4b1d/5Hcm7RR7udP4rPxwhrUQtC0PDi2mrNfDFIlpDy7YvJxHyNg2oaPAC/uDQmq/WuaW6/eKc28j3s/DOfUa+OvCjgyz3xVIU3W1kEcyiWaYb72e9kSm/U8qwMBGHV3/5x+ILeTUdgCYTqEIAAAAASUVORK5CYII=","moon":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAADTtXLJq2bDpFy6mVLRuXe4lk/HqWTOuHjPu3rHqWPYw4O7m1LPunvEpF3OuXnHqWPQtXG5mlO6m1PIqWXLrWiqqlW6mVLColvLqmfHq2PMvIXixIHUwIB/fz/Ot3bBpFzVw4j////RvYLiw37hwXvAoFt/f3+/n1b//wC6mVG/v3+qqqrGm2PfwX6/pGTMmTPRwHzUwYH//6rixnHGoF68oFXTv4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACxPbMYAAAAgHRSTlMA+vr4UawQVisUZvvUfM1QldMtYK7XBI+XEjkX/6gEiEoVASff/6gC8gGzBAMS/zAFTt8DCRs2ugAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABbzqHIAAAE0SURBVHja7ZPHesMgEIS1C6h3q9mOYzu99/L+bxaQlMSWEEaHfLlob4J/tMOwGMZU/1Snz+P45erFPlEje9vbT8+DSIXbkbP76QSet7IV+PqMbfeXAuYM81ZyDt3fOUsFjwDxiEAEjwt9fpEDQG5q80XGeWDH2oINNwRHTN9RDOMEZigEDzJLd68yQSocASTz/la0lglm2Cj6sToMZLNBG75/cZyHJJJ1aATw2BUE4DFJC0qgMRUX3a2AvUksvfOUEIXG7ZmSjvftBXIBEQpL7yIohwkhwpa7k21xPXhzPqexOUdm3beLlF4Ot7gSdBtWkrmW5Va+nypMlbWfNqy6kFDlOJVY878CMjswgBV+Z1srfXr4leY/AiQ3qUa4c7cK67DCkmq+1qeUbij9MI2ppvrL+gJX5QwbjLC0PwAAAABJRU5ErkJggg==","mooncloud":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACps7ihrrScqrK6o2nCqnCWpa+3nmG0vMCxlFe0mlyyl1mYqLOYprDIsXiXp6+zoWi3oWaaqbWzmFq0nWSunWeVpq6vnWavqZG3omeup1C2pWyxlGmoqLWxlVqtnWihrbW1pGqYqLOZmWb//wC0mVy1ml6hrrWhrreznWKksba4nWGqjE62omqwjTPApGqtllwA/wCZsrKirLbGxsann4PAo2pVqv+q/6qxo2jCqW//AP+ksbq2tm2vjE+2oF6Nm6qsjlKnhkmkp5aZmZkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADMe/aWAAAAgHRSTlMA+vn5+vtZ+P0o91OsaPwpsdiQ04qoEyv7TwgYCw5nUl4t1QYBlrOi1nbc06OSFUwWAQppCYCeBgN91wGsBx0jEiJMSQoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPsL1o0AAAHMSURBVHja7ZLZdoIwEIZJMgGFIILibrVa9637vrfv/0wNicgWW7zoTU//4xHO8H8zmclo2p9TsXiI+8QaV6xDsvsGHbfy+48XFGCm/NJU5ncpBUPVQrvs1k8y0c415Vq8qfwAkK3RpCUOuIoKpzOA8nE6OlyV9gGadlfuZGL1+1JQApRT7bSzsY04EaXVvDPdSD91OzmBJjcDHFDCAu4PCOMo51pUYCszHzEcwY4YFcVCrdc/nAnACJHykWVV/V70tdXNAE9VvklcguD9NBCaT/Twa08xi5eKYZhbgNsLhQIqYHu3TnVV36YZEHy+gR8J9cWB+Pq5PQWx5ETgB5FfSrcZs1cAfl3V+fuyYvLeGzs7QhjzH/P94Z5hPVuWdYUi/xYiH98M+MYLjTGOne9xX+psQETWZBF04Ti3Cr8zQQoJeD71nIy/+xhPjrH8F30Hr0RP+R+8WEb+IDilNFEj8dQiOcGEyBIkCLJaAtBRlDqaqHCGD2cfsHsj0omIrG7nAUjsmEmgi+VMIpEUgFNde6LF2AVIIIoMkk1rrywBYBxVkAXtzE0zkly6eAVMvFrmrs90Ng0vb2uXDIcH9qdy/2q63e/rCjnav35NX30zGYyiKEmSAAAAAElFTkSuQmCC","coat":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACliHaXemidgW6vkn2wlYKOcl3GqorQtpaIa1aJaliXeWa9oYKkiHWUd2SXfGuIaliIaVmOcV6Ud2SWeGeXe2aUdmSLalWPcV2dgW6KbFqPcFycgnB9aFWjh3SdgG6oinaOcF2zf2+Jald/f3a5nnvDqIaegW65nH2LbVuci2rApoJtVVWihnK5nXy7oX/Bo4R/Xz//f3/CpoO5m3q/v3+2lHWnjHuggm6ig3GtmnaZZmYAfwCNcV6qVVW/oICcgW3/AACdgG+5oou9oH+2kZF/AACPdVt/fz9/cVXLsZDIsI2RSEgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADFP7MqAAAAgHRSTlMA+vr6+/r7/f75qVD+0aoRTimll2st0xNTmmmPKxGUuFfSCI8EM8nVrNYPKwqmyloZCAKbeQhDHTNjHAUCGwPZdAFZC/8HAicEEmOfBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKU4jDQAAAKYSURBVHja7VXXctswEBQOIFgkURRJdatZjh3Hdnrvvf//9+QKQNIqyUxeE8xIBMHdu729E9Vq/V9/s56snlf71eD4T/Cni655+Nnd3DBqsfr0W3ypTBCax3Jz97RjjJr0DsNvTZRSQRidXtDd/QdhaFQQdI8O4Qcp4pWJoujHI7y9E4ZRgISg296Pbw8JrzpIiL5jAW+QEBoTBAbKk114rwRVE8KLDzdD2gRyuFsIy2dFjAtvCz7q8JlR24UcLZUnmJAWX5AoBCrk/TXCxGAUIwSCdigVroDPqHIF82YBZxzFMTphxyiNRGqDk6QUNL3qSRRXoflo0BljHBwf4UbDuOmoE+rLMKigxhsiABRbhMYKiEAbrX0FSqu0QXjLOO3UEkQIAEShDHhdNib3inBaOqc1xwW6gkYK14CXRiuOlxIOBK4pF9CXkOShUoN66rocm+JxxEoS5wX/Xfs6qJ6BqFbbBA5U7jNJO5+aBMSysKKa2WfkA36c8VK0gCSt2Ju+cPh3C5wKI53mOsgbC2ChWkwdjhzh5xXNkRC0dj5Z7aG6IvT9JHWNDIQIEMdi4C6IpVYK99M0OJOJETfERhuDyKdDa6kMgMybpFXTV9nFTr2PQulm2wSIYw+xcaNksaEev5l0H2HJubPGIoFWjLwcXOOUtykXF/BwY8Er85K0ng09Ab4xfnTu3cunPH4sgTPwg6L01biq54mLZqdj7VuLGZiACYu+NFHD2jXiXiaU+LJNk60rgggpsEgk2PX0VTV982yDlLw1do1ll5hAkloZBkuy0fVXWX+zHremTpv4w1VYSC/nSZJ93X27fum9TPhHJxl8CxSOUH+0//39OneCQFooBOgf/EM5KdM0wZXnSb3SYvTP/+//Aja5Id5qEsnUAAAAAElFTkSuQmCC","jacket":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAAC5mG/DpHrHq4Sui2S+oHbPtJKuiFyqhl25lmy5mG+Ia1O3lWuthlvAnnO3mXCyjmKthVeUdVu3lm65lmuwiV2rf1W4lmyyjGGbfWGthli+ooKth1msiWKwiV2xjGHIqoe0jGSegGS0f2mzjWHCnnN/fwDDqIOhfll/f3/IqobEqoLJroWqVVX/f3/atpHBoXa8ooB/fz/EiWLDpX0AfwD//wC5onOff1//v3/AnnO0j2TAnXTDm3O7o4HBone+oYGcela/pIShfliZZjPMmWaRkUjDqovEongAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACldYAcAAAAgHRSTlMA+vr7+/r+qPnTrf5TUP0Pqif+L5eVD22Q/hT+bRfUT8ot/gxknQKS/gJQJxwDAgeZYwQNMwIBCwgEpsRRMzVgm6jKpwUKB3naAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+ousEAAAKDSURBVHja7ZXndtswDIUFkNSqJcu2PGI7iZ29uvdMd/v+T1QAJEVZsdtz+rfFyXFI6X7gBUjTUfQ//iZurm6ace/96z/Jn52v4h+XbjICPH338Lf6W4xjpa7spL9SiFjv75b3H6GiiFfXPHvwUSmDWGajXfpRjiqmv1id97kAGhGAkPW263sZ58eFIlOPo+g649VIDyVMj7fYmaL4QaDEsfrwMmdzChCQC+nf0dek51cGFBOf8wX/J8DwC+gWwvbFAFlYxLwEKAkAI0bLTiGnXo7Wk4IjJhZgDK9ADwHarp5ygcjvhKGqCYAFsH9bBQGHLWAO0g8PsJU91khRNDDQAXplWECKRAIUoA/Ww6wNhNROoofgh4pbR6vlLWBKOZDbzoRQDCiXxC6B+bcA5JTDLmBDgCa/tYQ/w1ZM8sYt+t3Y8xVIwdKAAAwy12p+LMcnAE7OHQxbt4YGEBm9hSOzAfBo2mlSAKjBnRWIhrI+C01Swa2xiwzl2Ang9qfMvzr9i1q1NwjcPshO+jmPMv9l/f4mADrVklLfAxHz1BUG2doB+1lrfzQFCAD6gsetOAxdtQfAWdJaAKNTJ9QdoNecstIBIJYawMds8+g1PSehkRo2AWqTA2qnNVBlUigJHcBmKg80bcqbAzOWz/TCAtoCs7d+DT2xF0bm9dXS1wC+rXQrzZZaQPosBDjO6aqS/p0UjWEG3HGsB2macrfTg4G19KqoJIeeFLxpxgOOHZ+NrXw5D1+IYkyFJlHB2+wBH2N+nCbFZPMqW88OiohrQGgDlDqZz6ukeHL3dh30nyehhqHXa3I+mGy/v+9X2AW4y4OdPyiXJ1VVJRJfPiU+xvN//nf/F2GUH6ccJw1EAAAAAElFTkSuQmCC","shirt":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACLpZZ7lYiCnY6VraB6lIent6l4k4dxjIF3koV6lYh5k4Z1joKbsaNVVVWCnI94fn5win56k4untqmKo5Z2lntwi4dtiX6mtah5lYh1jISLppeOqJmKnZJuinyLpJSNpZeJo5VzjoKAmYyDmo2DnpIAVVWBm43///92iH+pt6qutquWs7Naf3+yubIA/wCCnY5//39mZmads6WPp5pxjYLMzJl0j4OLoqJVqlWarqN/v3/MzLJuiX+0wLC2wrGxvbFvjIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAjQ0skAAAAgHRSTlMA+vn6+lX3nKWp0W36+wPOB6YWrJUJFF1KMS4WLxUkTrXWm6szTAOMARzQLgoHDAFmAgXOYF4F0wsDWQQKZo8ukGkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADQG2j0AAAHxSURBVHja7ZTZdpswEIY9GiRAMoECXuLEdezse5ek+/r+L1WhBYmC8Dm9bf4LrJH+j5mRhCeTF/2Ljr4ctePN8dd99uP6PVva4OEmqzd3Y/bHJ8gY+3VlwiXLIqjXYf+6hiiKMnarw29VBlL5WbCcE1BiP2wCHed02L/ZRmCIn6qDyoRAxKxvL99AK3azvPtwWzE3E5e9zazVQqSTRKyqGIscAPnhQPnYAjIJy1qzmuw2MjuR+9cAjvCk54i/WWfggCFCPS894BIifxFhSLm7MmXeXUIcRFwXtLfuEI+N3xn/PPW9BDs+JMQOycoAq3bqdGvf7QEJ2pEwgLAFbGkOvfJR2AIwvVf+TxzNe0+vufz9mzin5iVI9HFfHQquCz0vGgBcv8pJ57wZIIlpewdLkRKZ4K3sBr09RRUKWTMgF93bNKMpoXJ/sTG5HZPCeFJyLua9+11czyYULIAtQJLicV0Evjlq2284dQZSu4PwR02949LtSDDeDzQ+Q8jHGPBs7gVxksDnMLBQgO8nBMYyLNQWSWCqzdMpGe9h0ZSgMkxdTXsB03KrXREGvuu9sV1oNLkP+oudsgF2gI/zIHCRoiF0uxrgr4PAQWyPuAGMH0eAi7jTrg6Qr8IZEiA9AQlnKH4nUq+kklRKB2n/n/u/0x/bFxmBwI0ISAAAAABJRU5ErkJggg==","umbrella":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACYs7qLq7OjusGEaFOHqLJ1WUWIqLN2WkaguL52maiJqLB+YUyJp7GGprB4W0eIprCHpq91mqh9oa12WUWducF5nap2WkZzmql9pa99Yk14p69zmad/f392m5txk5l+Yk98Yk98Y092nKl4nKhuiZh3WEaFalWVsbp2V0Z5vLySeGNvVz1tVT59jY+EaVWBZ1GowcZ9ZFF6TjyXtLtYWE2McVuQsLB3ZkR+mJ1tbbaUsrqImbtmMzN0VT+CnqV6XUuEnqVtSDqKcFt+pLKqqqqDnJwAAP9mTEyDqsGSs70AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACXCZTEAAAAgHRSTlMA+/r7/NBaq6r7MI78UWvzEi1r+HD+0owSK6YMTwIHJtFrXuySEBiolSwH/xQu7l7W/ygOpwf/Eg/aB10PBVxv0qsjqN4DHwEKId8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJv5FTMAAAHlSURBVHja7VbXduIwELVGErKRe8G0UAIkkLbpZdO2l/z/B0UtYCDJ2g/svuw8SNfyvdM0PseW9d+E7YXe7fT8nDHme+Hen9hhy2cIYXxygnGWIaC823yH3ukykHSMEXIcJDehicO3+HVJl+YgTcYCAAD1XnfvSzpItqAijZUCAYvW+VdTpNxp38r0gxQg2lqrdpphRXEcmNNFcti4oSsx7rjyLEmwCAD6AZSiviTgOm9Q7wDmPIX0TjsFvjdPQ/MLAjCnCHihAGaa+UKCAtQKuSyS8lT/FjEKbBNNnYx7ht9kGULFUpcUyEgARi8hIn1CGQNqcqBHRzcKQ5KAeEFVaXGxZB41LY+34kYCwKOOTYa//UaSjMZ1j/d6kS8kiBnBWMj9Lcvqf/4hBqqRxAK3SU3ikcT+oxw0oaB6cn+yDHwJJn01gl257l5uz3GobrlFEZhR50/s4+qoaMGSxd8aE3MN0dXaLO7uf1g9mvTr39/+lr6uC963NtmuJrBllyoJ3NqGI7TJpiP8BUHlLgUbj1BRcGG7D5UEOwOSGljLd0oItoZkoHmzoFz5Z8dkqEDq2gelkkrJ4Fps97ablqviS0Das9PTPCh7IWe5S8gxIUF+ULazh+knN8hnVZr7q3b4D34UngG6ZRxvp14qwQAAAABJRU5ErkJggg==","folded":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACIp7F5m6d2mqdyl6V1maaWsrp1maZ9oKxmi5p1maV2l6Z5XUmBZVB2WkaJp7J1W0iJpLJsk5x8YUuOalCDo69tjJeAn6r/AACmh21xlaSHqLGHp7GUsLlmmcyFhXxzWEd0W0d/f3+FioVymZmOcVn///+XfGOXeWKXe2JxqqqqqqqEkpJnj59ojZx5io58oKuNdlyEpKuZmcxxVTh6X0qZd2Z/fnZ/ZE+Vs7yfgGgA//96i42jv8dVVVWYfmR2WkeNqsYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABsHkwZAAAAgHRSTlMA+/nVUbH/ivwQMRWV/jLKricu7hORk/4B/25zsj4F/hdMA/8H/wGJzv8JA/sgWHYrYUkFCewP/8az0AHj/wNreQkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFoWgocAAAEZSURBVHja7ZXHdoMwEEU1AiRRjQE77r2m917//6cimxCWeXOyTN76vqO5jAAh/vO7jJojXmHYGLL4w4eXwQeDP+orpfqMwiUpRRTAfNiwONEgRAstKqNXGN+kKi7vACInxAy+C6SvgIJb8+QtfuZnLVWPFLCUSULSvZrXCL/wSB58CfhIwZU2pUCG8E/tqoAJiBPHyP1IRmNb7kkqT8AEhO/thjHgBmyy0pcMeO2Eru4QyPuOYWzA5rR8pqiAWHlGjudSogIikHS8XI7b8MufOUTz7Xbzdos2zm3jedPtruEzzqxAsX68gAvRnRWYFa8oP8nzKesbPI3vJxy+SOOowykkN3nCmug9Tq85fCeKU95/Kol4E/2JfAKP/A5MXOONrAAAAABJRU5ErkJggg=="};
async function getArt(kind) {
  const file=fm.joinPath(splitArtDir,kind+'.jpg');
  let dog=null;
  try{if(fm.fileExists(file))dog=fm.readImage(file);}catch(_){}
  if(!dog){
    try{
      const r=new Request(BASE+'assets/widget-v26/'+encodeURIComponent(kind)+'.jpg');r.timeoutInterval=widgetExecution?2:8;
      dog=await r.loadImage();
      if(dog){if(!fm.fileExists(splitArtDir))fm.createDirectory(splitArtDir,true);fm.writeImage(file,dog);}
    }catch(e){console.log('art: '+String(e));}
  }
  return {dog,icons:LIGHT_ICONS26};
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
  const updated=Number.isFinite(data._fetchedAt)?itoLocalTime(data,data._fetchedAt).slice(11,16):'不明';return '気象 '+date+c.slice(11,16)+' / 更新 '+updated+(notices.includes('保存済み予報')?' (保存)':'');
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
    if(typeof control.addRefreshButton==='function'){control.addRefreshButton('更新');return true;}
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

const EXTRA_ICONS={"paw":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAACceF2hfGGFZlRzV0iObliKalaMbFeTcVp9YlB6XVBsSkqeemCScFqCZVRoSjFVVVVVODige19yOTmRcFpcRUV/f3+Sb1imgGRVVSoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC1C7vGAAAAgHRSTlMA/P9NFahvj9EuJgv8uTkLAwn/BF0LAsf/BgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKe58y8AAAFYSURBVHja7VTbloMgDCQJ4Y62dq///6MbkNpWPcV92ZdtXuTgDMkMIUq94m+C2Ory1YbN6QDeJkQXBO8Q0V66+AEkkIWIZUX9BAWHEDTURe4VNbp6cKKaSUi6Q9AwAw2leeU7hLgQWobw1E6v4lwSkG+EUUWxd68wA4gwXEXrc2WKXZHF3hw3eA+T/P8cfXEHrRyAqUowlWi2CbBpJMDEUkK0QjXqlCvBjWsCI7STvKG5ADJ+sW0r/kZY+4z7BNvcWe838dsLpCq27euBiPR9r/BG9IW/YJorIpbeEItyTRfkmN370wKzolbbVrV8iluKHLj9pg3ld8wNXimubL173WvvG4O/e+8TVtF7QYyPeOTnLyi6VYLeC9KwidB5P9PvCB/3pkIqxp6fizZr0bY3BNzjPXQqujbhgk90YLQCpgX/dmQYB5ZxUALycHB+e8M5s/HqFf84fgAFbAheT/T0xQAAAABJRU5ErkJggg==","run":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAAC5vaTSybGsp5Lc0rq8wKfm3MOZl4Oys5zr4ciim4jg1r7GvaZkXFBtZllaU0hqY1aLh3VkWk+MhXR9dWZMOjOBfW15dGWKhnSDfm5bVkpLRzudlYNORzgeHhSDfGttZFdUSUOUkX4xMSs3Jyd4cGJ0b2B0b2FbUUd7eGh/AACfoItVTkJkXE+ZkH5wal1oXFF0bV90bV8nExM4OBxfWEtmXlGEfGt/emsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB1Xy4hAAAAgHRSTlMA/v/+/////P7/9v//S24tV/E3s5AS17PV60Ek0xYOtDoW7A0Qd568GdIC/ypgy5wWoNkNCWWBnP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJWcTQQAAAFXSURBVHja7ZTXcoMwEEUtLWJFE9WAe+KS3vv/f1m0GBjsOLb8lpn4vACz92qLduj1Tpz4X0TBcfrzARbR8gjDPXAGuboyNhSMMSEgTwz1YSwYWUAZGhSwCnlhpu9fc92ClJLlb0aGADn3gYhDI8Ojzwnf5/BxY3IJ8VpPKdzZnhyRioIknLy+A6/RmeTg1ztXKAEQ52XMGv26j2Ky+3wUdFmEfvIOsgx2TkawTRq9PgCfg/6WPplv67sIiXGhko5pkrP96DSA5dn28hzyXC7ainQH4qBHYNt99IWItwCS1T69SNVMaaPW0Ae+NEWFA6saOza4LrS4BHmZ3+57H23tsDTVJOnF01ietYENTU1DcGxNN+6RxfbsGsfRCgeazQpnvtMGaqoDaEGYpLLG4zJNs6em66lyrY3wQ5qmn1mm9EIOw9FoMf2xG0mWrVZV+G60nJ7+zH+fbyRXE+3tW6x0AAAAAElFTkSuQmCC","ventilate":"iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAMAAABg3Am1AAAB/lBMVEUAAADX5d2wl3fIrona6eGQc1XN1symjG2tysqst6+pp5aiq6HAvq6hhWXDxLWKbVHKsIuNc1WRs7KnmoWTl4iUopmFqaiqwLy10dG8oH2Yel2binTJzsJ5nZqkh2icwMN/fz9/f22CjYKQblWfgmN9oJ7h8eqcgGIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACrA+HoAAAAgHRSTlMA//3//1X//v//////v/8p/yr///3//////xL////A/wQqLx6q//+RAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB1/MJ8AAAGOSURBVHja7ZXrcoMgEIWDEmAhJQZBc+398v5v2OXSxBpF05n+y9FhAsPn7uJxs1jcNV/Py7w2fWBZ7IqMdvytD+xKVFVV5ZX8UlVsriKURcFR4YEcL5z5MS6WQwBnTMvaOgAhRNu2OAI4W0vNBoGKM0opQUhKFRgl/WaCi2MRKCEkQUpADSzMUDmABEgrIfUnJUIExspRIDJ0pbaYlmkM3kKYk8xH8ID5cEZgTgwxwJTWg0V3gCfXxvz9OAj0Igi1OpdEZkSQQp6BmyP8DRg+paSQEgKUpPlIBA1aHxljnRpwpjUcR4CVrOvk/xpTAhl/oqFGawgnj09l4IEQjGRS6ngpFu19SON7sC9Tp4Re2ramaQD3b621rxOAMydnAM0EDVLo1vUk4CCURFnLJr+HmNLPi6OzvKQ6XqKzIkx76Wa3XgAsViMAqQNkzJdKZBo7BnYNmdpGpoawObUlbGMKW5RmGbdqyQ/WKbhIOXsoxsyX696DwK923dfQKZUZVbwP7N8fHzJ6/Nrf/6X/U9/chhz/l9N0KwAAAABJRU5ErkJggg=="};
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
  ctx.size=new Size(W,H);ctx.opaque=true;ctx.respectScreenScale=false;ctx.setFillColor(new Color(BG));ctx.fillRect(new Rect(0,0,W,H));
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
  w.url=BASE+'?from=widget'+(theme==='forecast'&&!small?'#weekly':'#weather');
  w.refreshAfterDate=new Date(Date.now()+(notices.includes('保存済み予報')?10:30)*60000);
  return w;
}
function errorWidget() {
  const w=new ListWidget();w.backgroundColor=new Color(BG);w.setPadding(8,10,7,10);w.url=BASE+'?from=widget#weather';w.refreshAfterDate=new Date(Date.now()+10*60000);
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
  const stale=notices.includes('保存済み予報'),kind=stale?'weather-unavailable':itoKind(data);
  let art={dog:null,icons:LIGHT_ICONS26};
  if(stale)art.dog=widgetErrorArt();
  else try{art=await getArt(kind);}catch(e){console.log('art fallback: '+String(e));}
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
