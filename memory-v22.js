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
// End shared helpers.
const MEMORY_KEY='ito-memories-v22';
const ORDER_KEY='ito-album-order-v22';
const MILESTONES=[1,10,20,30,40,50,51];
const MILESTONE_NAMES={1:'最初の思い出',10:'思い出アルバム',20:'思い出の窓辺',30:'思い出の宝箱',40:'思い出ピクニック',50:'思い出の木',51:'いぬ日和コンプリート'};
const MILESTONE_MESSAGES={1:'ここから、ふたりの思い出が始まるね。',10:'小さな思い出が、少しずつ増えたね。',20:'毎日の空が、こんなに賑やかになったね。',30:'集めた日々は、かけがえのない宝物。',40:'たくさんの季節を、一緒に過ごしたね。',50:'思い出がいっぱい実ったよ。',51:'すべての景色に出会えたね。これからも一緒に。'};
let albumOrder=[],albumEventOrder=[],memoryRecords={},albumFilter='all',memorySequence=0;
const CATEGORY_MEMORIES=[['season','季節','四季の思い出','いろんな季節を、一緒に歩いてきたね。'],['event','行事','一緒にお祝い','一年の楽しい日々を、ずっと忘れないよ。'],['weather','天気','天気の思い出','どんな空の日も、君と一緒だったね。'],['time','時間','君と過ごす1日','おはようからおやすみまで、いつも一緒。'],['rare','レアカード','小さな奇跡','たくさんの小さな奇跡に出会えたね。']];
const categoryKey=id=>'memory-'+id;
const META_KEY='ito-album-meta-v24';
let albumMeta={places:{},favorites:[],unread:[]},detailKey=null,detailFromHome=false,discoveryKey=null;
function normalizeMeta(v){const m={places:{},favorites:[],unread:[]};if(!v||typeof v!=='object')return m;for(const [k,p] of Object.entries(v.places||{}))if(ALBUM_ITEMS.has(k)&&typeof p==='string'&&p.trim())m.places[k]=p.slice(0,80);for(const f of ['favorites','unread'])if(Array.isArray(v[f]))m[f]=[...new Set(v[f].filter(k=>typeof k==='string'&&(ALBUM_ITEMS.has(k)||/^memory-|^birthday-|^anniversary-/.test(k))))];return m;}
function saveMeta(){try{localStorage.setItem(META_KEY,JSON.stringify(albumMeta));}catch(_){albumStorageOK=false;}}
function categoryCards(id){const group=CATEGORY_MEMORIES.find(x=>x[0]===id)?.[1];return ALBUM_GROUPS.find(x=>x[0]===group)?.[1].map(v=>v[0])||[];}
function awardCategories(notify){let changed=false;for(const [id] of CATEGORY_MEMORIES){const key=categoryKey(id),cards=categoryCards(id);if(!cards.length||memoryRecords[key]||!cards.every(k=>albumRecords[k]))continue;const last=cards.reduce((a,b)=>albumOrder.indexOf(b)>albumOrder.indexOf(a)?b:a);memoryRecords[key]={type:'category',category:id,date:albumRecords[last],cards:[...cards]};const pos=albumEventOrder.indexOf(last);albumEventOrder.splice(pos<0?albumEventOrder.length:pos+1,0,key);albumMeta.unread.push(key);changed=true;if(notify)showNewArt(key);}if(changed){saveMeta();saveAlbumState();}}
function recordPlace(k,point){const p={...point};if(p.name&&p.name!=='現在地'){albumMeta.places[k]=p.name;saveMeta();return;}if(!p.muniCd)return;warningAreaTable().then(table=>{const code=municipalityCandidates(p.muniCd).find(c=>Object.keys(table?.class20s||{}).some(z=>z.slice(0,5)===c));const city=code&&Object.entries(table.class20s).find(([z])=>z.slice(0,5)===code)?.[1]?.name;if(city&&albumRecords[k]&&!albumMeta.places[k]){albumMeta.places[k]=city;saveMeta();if(albumActive())renderAlbum();}}).catch(()=>{});}
const isFavorite=k=>albumMeta.favorites.includes(k);
function markViewed(k){if(albumMeta.unread.includes(k)){albumMeta.unread=albumMeta.unread.filter(x=>x!==k);saveMeta();}}
function toggleFavorite(k){if(!(albumRecords[k]||memoryRecords[k]))return;albumMeta.favorites=isFavorite(k)?albumMeta.favorites.filter(x=>x!==k):[...albumMeta.favorites,k];saveMeta();updateFavorite();if(albumActive())renderAlbum();}
function updateFavorite(){const b=$('albumFavorite');b.hidden=!(albumRecords[detailKey]||memoryRecords[detailKey]);b.textContent=isFavorite(detailKey)?'♥ お気に入り済み':'♡ お気に入り';b.setAttribute('aria-pressed',String(isFavorite(detailKey)));}
function cardMarks(k){return '<span class="card-marks">'+(albumMeta.unread.includes(k)?'<span class="card-new">NEW</span>':'')+(isFavorite(k)?'<span class="card-heart">♥</span>':'')+'</span>';}
// The original square illustration stays untouched. Only the diary/picture surfaces are replaced by actual collected images.
const CATEGORY_SLOTS={time:[[[35,156],[103,146],[121,183],[51,198]],[[45,204],[123,188],[139,226],[60,244]],[[60,250],[140,230],[154,264],[77,287]],[[112,150],[171,135],[179,169],[128,186]],[[139,194],[190,180],[209,218],[150,231]],[[158,240],[229,221],[250,262],[177,286]]],rare:[[[152,184],[214,190],[207,221],[146,213]],[[238,168],[276,183],[264,211],[225,196]],[[258,197],[289,211],[278,236],[246,221]],[[123,216],[178,227],[168,257],[112,247]],[[196,227],[263,242],[255,273],[189,258]],[[89,277],[160,268],[169,306],[96,318]]]};
function categorySelection(v){if(v.category==='time')return ['dawn','sunbathing','walkwait','sunset','night','midnight'].filter(k=>v.cards.includes(k));if(v.category==='rare'){return [1,2,3].flatMap(r=>v.cards.filter(k=>ALBUM_RARITY[k]===r).slice(0,2));}return [];}
function categorySVG(v,compact){const uid='cat'+(++memorySequence),title=memoryTitle(v),asset=memoryAsset(v),slots=CATEGORY_SLOTS[v.category]||[],cards=categorySelection(v);let s='<image href="'+(compact?previewAsset(asset):asset)+'" width="360" height="360"/>';
 if(v.category==='time'){s+='<path d="M11 160 96 140 170 133 174 146 185 174 206 199 253 264 166 311 78 334Z" fill="#f6e5be" opacity=".92"/>';}
 for(let i=0;i<cards.length&&i<slots.length;i++){const pts=slots[i],xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,id=uid+'-'+i;s+='<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="#fae9c9" stroke="#ddc29a" stroke-width="3"/><defs><clipPath id="'+id+'"><polygon points="'+pts.map(p=>p.join(',')).join(' ')+'"/></clipPath></defs><g clip-path="url(#'+id+')"><image href="'+(compact?albumPreview(cards[i]):albumImage(cards[i]))+'" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice" transform="matrix('+[(pts[1][0]-pts[0][0])/100,(pts[1][1]-pts[0][1])/100,(pts[3][0]-pts[0][0])/100,(pts[3][1]-pts[0][1])/100,pts[0][0],pts[0][1]].join(' ')+')"/></g>';}
 s+='<rect x="0" y="360" width="360" height="90" fill="#f8edda"/>'+svgText(title,383,19,700)+svgText('コンプリート　'+memoryDate(v),405,11,500)+svgText(memoryText(v),428,10);
 return '<svg class="keepsake" viewBox="0 0 360 450" role="img" aria-label="'+esc(title)+'" xmlns="http://www.w3.org/2000/svg">'+s+'</svg>';}

function normalOrder(records,preferred=[]){
 const valid=Object.keys(records).filter(k=>ALBUM_ITEMS.has(k));
 const clean=[...new Set((Array.isArray(preferred)?preferred:[]).filter(k=>valid.includes(k)))];if(clean.length===valid.length)return clean;
 const rank=new Map((Array.isArray(preferred)?preferred:[]).map((k,i)=>[k,i])),fallback=new Map(valid.map((k,i)=>[k,i]));
 return valid.sort((a,b)=>records[a].localeCompare(records[b])||(rank.get(a)??1e6+fallback.get(a))-(rank.get(b)??1e6+fallback.get(b)));
}
function normalizeMemories(raw){
 const out={};if(!raw||typeof raw!=='object')return out;
 for(const [key,v] of Object.entries(raw)){
  if(!v||typeof v!=='object'||!cleanBirthday(v.date))continue;
  if(v.type==='milestone'&&MILESTONES.includes(+v.count)&&key==='memory-'+v.count){
   const cards=Array.isArray(v.cards)?[...new Set(v.cards.filter(k=>ALBUM_ITEMS.has(k)))].slice(0,+v.count):[];
   if(cards.length===+v.count)out[key]={type:'milestone',count:+v.count,date:v.date,cards};
  }else if(v.type==='category'&&CATEGORY_MEMORIES.some(c=>c[0]===v.category)&&key===categoryKey(v.category)){
   const cards=categoryCards(v.category);if(cards.length&&Array.isArray(v.cards)&&cards.every(k=>v.cards.includes(k)))out[key]={type:'category',category:v.category,date:v.date,cards};
  }else if(v.type==='anniversary'&&[30,180,365].includes(+v.days)&&key==='anniversary-'+v.days){
   out[key]={type:'anniversary',days:+v.days,date:v.date,name:String(v.name||'').slice(0,40)};
  }else if(v.type==='birthday'&&/^birthday-[a-zA-Z0-9_-]{1,70}-\d{4}$/.test(key)&&['dog','owner'].includes(v.role)){
   out[key]={type:'birthday',role:v.role,date:v.date,name:String(v.name||'').slice(0,40),age:Number.isInteger(v.age)&&v.age>=0&&v.age<=150?v.age:null};
  }
 }
 return out;
}
function saveAlbumState(){
 try{localStorage.setItem(ALBUM_KEY,JSON.stringify(albumRecords));localStorage.setItem(ORDER_KEY,JSON.stringify({normal:albumOrder,events:albumEventOrder}));localStorage.setItem(MEMORY_KEY,JSON.stringify(memoryRecords));}catch(_){albumStorageOK=false;}
}
function awardMilestones(notify=true){
 let changed=false;
 for(const n of MILESTONES){const key='memory-'+n;if(albumOrder.length<n||memoryRecords[key])continue;const cards=albumOrder.slice(0,n),date=albumRecords[cards[n-1]];memoryRecords[key]={type:'milestone',count:n,date,cards};const pos=albumEventOrder.indexOf(cards[n-1]);albumEventOrder.splice(pos<0?albumEventOrder.length:pos+1,0,key);changed=true;if(notify){albumMeta.unread.push(key);saveMeta();showNewArt(key);}}
 if(changed)saveAlbumState();awardCategories(notify);
}
function awardBirthdays(date){
 let changed=false;for(const p of profileBirthdays(appSettings.profiles,date)){
  if(memoryRecords[p.key])continue;
  memoryRecords[p.key]={type:'birthday',role:p.role,date,name:p.name,age:p.age};albumEventOrder.push(p.key);albumMeta.unread.push(p.key);saveMeta();changed=true;showNewArt(p.key);
 }
 if(changed)saveAlbumState();
}
function memoryTitle(v){if(v.type==='anniversary')return ({30:'はじめの1か月',180:'君と過ごした半年',365:'一緒に過ごした365日'})[v.days];return v.type==='category'?CATEGORY_MEMORIES.find(x=>x[0]===v.category)[2]:v.type==='milestone'?MILESTONE_NAMES[v.count]:v.name+'のお誕生日';}
function memoryDate(v){return v.date.replace(/-/g,'/');}
function memoryText(v){if(v.type==='anniversary')return (v.name?v.name+'さん、':'')+({30:'出会って1か月。これからも一緒に。',180:'晴れの日も雨の日も、ずっと一緒だね。',365:'これからも、たくさんの思い出を。'})[v.days];return v.type==='category'?CATEGORY_MEMORIES.find(x=>x[0]===v.category)[3]:v.type==='milestone'?MILESTONE_MESSAGES[v.count]:v.role==='dog'?(v.age!==null?v.age+'歳のお誕生日おめでとう！':'お誕生日おめでとう！'):'お誕生日おめでとう！';}
function memoryAsset(v){if(v.type==='anniversary')return 'assets/memory/anniversary-'+v.days+'.jpg';return v.type==='category'?'assets/memory/memory-'+v.category+'.jpg':v.type==='milestone'?'assets/memory/memory-'+String(v.count).padStart(2,'0')+'.jpg':'assets/birthday/'+v.role+'-memory.jpg';}
// Each picture rectangle is a hand-mapped polygon in the original 360×450 design space.
const box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const MEMORY_SLOTS={
 1:[box(127,82,174,143)],
 10:[box(62,161,49,33),box(120,161,49,33),box(56,205,52,35),box(117,205,52,35),box(73,251,77,34),box(192,161,49,33),box(250,161,50,33),box(192,205,53,35),box(252,205,53,35),box(212,251,77,34)],
 20:[[[72,48],[113,55],[112,81],[66,75]],[[128,57],[181,60],[180,90],[128,86]],[[191,61],[244,57],[244,89],[189,90]],[[254,56],[300,50],[305,84],[254,90]],[[310,49],[323,45],[331,79],[310,84]],[[68,103],[113,109],[111,133],[64,130]],[[121,112],[165,115],[162,141],[119,138]],[[176,115],[220,115],[220,144],[174,143]],[[231,115],[277,109],[280,140],[232,143]],[[288,106],[334,99],[339,132],[290,140]],[[118,164],[170,169],[167,199],[114,195]],[[175,169],[218,171],[217,201],[174,202]],[[225,171],[253,171],[252,201],[224,201]],[[259,170],[299,165],[299,199],[257,202]],[[307,164],[340,160],[345,193],[307,198]]],
 30:[[[38,239],[124,236],[121,271],[34,274]],[[134,238],[221,236],[221,272],[132,272]],[[231,241],[319,248],[312,282],[227,276]],[[36,285],[123,281],[120,319],[35,326]],[[132,281],[225,288],[221,330],[128,326]],[[233,290],[330,297],[325,337],[229,329]]],
 40:[[[59,123],[128,129],[126,168],[50,160]],[[140,128],[219,125],[218,166],[137,169]],[[231,126],[305,118],[314,159],[231,172]],[[39,177],[121,177],[119,218],[31,214]],[[137,178],[221,178],[225,222],[133,221]],[[242,177],[321,172],[329,217],[240,220]],[[33,231],[122,230],[119,273],[27,260]],[[139,231],[223,231],[223,273],[137,275]],[[241,229],[323,226],[330,269],[243,275]],[[69,289],[147,288],[145,330],[69,331]],[[160,292],[232,292],[234,335],[155,334]],[[251,291],[311,289],[315,329],[251,334]]],
 50:[box(155,34,39,26),box(72,53,39,28),box(213,55,39,28),box(280,52,39,26),box(118,79,39,27),box(41,103,39,25),box(190,98,39,26),box(249,115,38,23),box(302,104,39,25),box(85,135,39,25),box(145,131,38,26),box(208,153,38,25),box(297,159,39,26),box(118,178,38,25),box(166,198,37,24),box(256,196,38,24),box(306,212,39,23)],
 51:[box(160,49,109,66),[[155,142],[185,142],[184,169],[151,169]],[[194,142],[226,142],[225,169],[190,169]],[[234,142],[263,142],[263,169],[230,169]],[[271,142],[306,142],[304,169],[269,169]],[[144,178],[181,178],[179,206],[140,206]],[[187,178],[222,178],[221,206],[184,206]],[[230,178],[264,178],[263,206],[226,206]],[[271,178],[308,178],[307,206],[269,206]],[[136,216],[171,216],[170,244],[132,244]],[[180,216],[210,216],[209,244],[177,244]],[[219,216],[254,216],[253,244],[215,244]],[[263,216],[309,216],[307,244],[259,244]]]
};
function memorySelection(v){
 const n=MEMORY_SLOTS[v.count]?.length||0,arr=v.cards;
 if(v.count===51){const rest=arr.slice(0,-1);return [arr[arr.length-1],...Array.from({length:n-1},(_,i)=>rest[Math.round(i*(rest.length-1)/Math.max(n-2,1))])];}
 if(n===1)return [arr[arr.length-1]];
 return Array.from({length:Math.min(n,arr.length)},(_,i)=>arr[Math.round(i*(arr.length-1)/Math.max(n-1,1))]);
}
function svgText(text,y,size=12,weight=400){return '<text x="180" y="'+y+'" text-anchor="middle" font-size="'+size+'" font-weight="'+weight+'" fill="#674b32">'+esc(text)+'</text>';}
function memorySVG(v,compact=false){
 if(v.type==='category')return categorySVG(v,compact);
 if(v.type==='anniversary'){const title=memoryTitle(v),msg=Array.from(memoryText(v));const lines=[msg.slice(0,24).join(''),msg.slice(24,48).join('')];return '<svg class="keepsake" viewBox="0 0 360 450" role="img" aria-label="'+esc(title)+'" xmlns="http://www.w3.org/2000/svg"><rect width="360" height="450" fill="#f8efdf"/><image href="'+(compact?previewAsset(memoryAsset(v)):memoryAsset(v))+'" x="0" y="0" width="360" height="360"/>'+svgText(title,380,18,700)+svgText(memoryDate(v),397,11)+svgText(lines[0],419,10)+svgText(lines[1],434,10)+'</svg>';}

 const uid='mem'+(++memorySequence),title=memoryTitle(v),slots=v.type==='milestone'?MEMORY_SLOTS[v.count]||[]:[],selected=v.type==='milestone'?memorySelection(v):[];
 let inside='<image href="'+(compact?previewAsset(memoryAsset(v)):memoryAsset(v))+'" x="0" y="0" width="360" height="450" preserveAspectRatio="none"/>';
 for(let i=0;i<selected.length;i++){
  const pts=slots[i],xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,id=uid+'-'+i;
  inside+='<defs><clipPath id="'+id+'"><polygon points="'+pts.map(p=>p.join(',')).join(' ')+'"/></clipPath></defs><image href="'+(compact?albumPreview(selected[i]):albumImage(selected[i]))+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="xMidYMid slice" clip-path="url(#'+id+')"/>';
 }
 const subtitle=v.type==='milestone'?(v.count===51?'51枚 コンプリート':v.count+'枚記念'):v.role==='dog'&&v.age!==null?v.age+'歳のお祝い':'お誕生日記念';
 function shrink(t,n){return Array.from(t).length>n?Array.from(t).slice(0,n-1).join('')+'…':t;}
 inside+=svgText(shrink(title,19),377,20,700)+svgText(subtitle+'　'+memoryDate(v),399,11,500)+svgText(shrink(memoryText(v),36),421,9.5);
 return '<svg class="keepsake" viewBox="0 0 360 450" role="img" aria-label="'+esc(title)+'" xmlns="http://www.w3.org/2000/svg">'+inside+'</svg>';
}
function displayDiscovery(kind){
 discoveryKey=kind;
 const v=memoryRecords[kind],img=$('newArtImage'),box=$('newArtMemory');
 $('newArtName').textContent=v?memoryTitle(v):ALBUM_ITEMS.get(kind)||'新しいイラスト';
 $('newArtHeading').textContent=v?'思い出カードを獲得！':'✧ 新しいイラストを発見！ ✧';
 img.hidden=!!v;box.hidden=!v;
 if(v){box.innerHTML=memorySVG(v);img.removeAttribute('src');}
 else{box.replaceChildren();img.src=albumImage(kind);img.alt=ALBUM_ITEMS.get(kind)||'';}
 preparePhotoSave('newArtSave',kind);
}
function openAlbumCard(k,fromHome=false){
 const v=memoryRecords[k],img=$('albumDetailImage'),box=$('albumDetailMemory');
 if(!v&&!albumRecords[k]&&!fromHome)return;
 detailKey=k;detailFromHome=fromHome;markViewed(k);
 const title=v?memoryTitle(v):ALBUM_ITEMS.get(k)||({undiscovered:'未入手イラスト',offline:'通信できません',dataerror:'天気を取得できません'})[k]||'今日のイラスト';
 $('albumDetailName').textContent=title;$('albumDetailRarity').innerHTML=v?'':albumRarity(k);
 img.hidden=!!v;box.hidden=!v;
 if(v){box.innerHTML=memorySVG(v);img.removeAttribute('src');$('albumDetailDate').textContent='獲得日：'+memoryDate(v);}
 else{box.replaceChildren();img.src=albumImage(k);img.alt=title;$('albumDetailDate').textContent=albumRecords[k]?'初めて出会った日：'+albumDate(albumRecords[k])+(albumMeta.places[k]?' ／ '+albumMeta.places[k]:''):'';}
 updateFavorite(); const canSave=!!v||!!albumRecords[k]||fromHome&&!['undiscovered','offline','dataerror'].includes(k);$('albumSave').hidden=!canSave;if(canSave)preparePhotoSave('albumSave',k);
 if(!$('albumDetail').open)$('albumDetail').showModal();if(albumActive())renderAlbum();
}
function profileEditor(){
 const p=appSettings.profiles,root=$('profileDogs');root.replaceChildren();
 $('ownerName').value=p.owner.name;$('ownerBirthday').value=p.owner.birthday;
 const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 for(const dog of p.dogs){
  const el=document.createElement('section');el.className='profile-dog';
  el.innerHTML='<div class="row"><h3>うちの子</h3><button type="button" data-remove="'+esc(dog.id)+'" class="small-btn">削除</button></div><label>名前<input data-dog="'+esc(dog.id)+'" data-field="name" maxlength="40" placeholder="名前" value="'+esc(dog.name)+'"></label><label>誕生日<input type="date" data-dog="'+esc(dog.id)+'" data-field="birthday" value="'+esc(dog.birthday)+'"></label><label>年齢（歳）<input type="number" min="0" max="40" step="1" data-dog="'+esc(dog.id)+'" data-field="age" '+(dog.birthday?'readonly':'')+' value="'+esc(profileAge(dog,date)??'')+'"></label><small class="muted">'+(dog.birthday?'誕生日から自動計算します。':'誕生日が不明な場合は年齢を入力できます。')+'</small>';
  root.append(el);
 }
}
function profileChanged(){
 appSettings.profiles=normalizeProfiles(appSettings.profiles);saveSettings();profileEditor();if(itoLastData){itoRefreshArt(true);requestAnimationFrame(discoverVisibleHero);}
 $('profileWidgetNote').textContent='プロフィールを保存しました。ウィジェットでも使う場合はウィジェット設定から「反映」を押してください。';
}
function bindProfiles(){
 $('ownerName').onchange=e=>{appSettings.profiles.owner.name=e.target.value;profileChanged();};
 $('ownerBirthday').onchange=e=>{appSettings.profiles.owner.birthday=e.target.value;profileChanged();};
 $('addDog').onclick=()=>{if(appSettings.profiles.dogs.length>=30)return;appSettings.profiles.dogs.push({id:'dog-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name:'',birthday:'',age:null});profileChanged();};
 $('profileDogs').onchange=e=>{const p=appSettings.profiles.dogs.find(x=>x.id===e.target.dataset.dog);if(p){p[e.target.dataset.field]=e.target.value;profileChanged();}};
 $('profileDogs').onclick=e=>{const id=e.target.closest('[data-remove]')?.dataset.remove;if(id&&confirm('このプロフィールを削除しますか？ 獲得済みカードは残ります。')){appSettings.profiles.dogs=appSettings.profiles.dogs.filter(d=>d.id!==id);profileChanged();}};
}
