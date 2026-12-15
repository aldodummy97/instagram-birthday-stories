// Instagram Birthday Stories • Apps Script V8 • 4.2.1
// Configure Script Properties as described in README.md before activation.
const ZONE='Asia/Jakarta', HOUR=10, VERSION='v25.0';
const props=PropertiesService.getScriptProperties();
function get_(key){
  const v=(props.getProperty(key)||'').trim();
  if(!v) throw Error('Isi Script Property '+key);
  return v;
}
function brand_(){return (props.getProperty('BRAND_NAME')||'Birthday Stories').trim()}
function testDate_(){
  const value=get_('TEST_MMDD');
  if(!/^\d{4}$/.test(value))throw Error('TEST_MMDD perlu empat digit MMDD');
  const iso='2000-'+value.slice(0,2)+'-'+value.slice(2);
  const date=new Date(iso+'T12:00:00Z');
  if(!isFinite(date.getTime())||date.toISOString().slice(0,10)!==iso)throw Error('TEST_MMDD tidak valid');
  return iso;
}
function today_(){return Utilities.formatDate(new Date(),ZONE,'yyyy-MM-dd')}
// Format MMDD_Nama.png atau JPG. Format lama MM-DD juga diterima.
function matches_(name,date){
  const m=name.match(/^(\d{2})-?(\d{2})_(.+)\.(png|jpe?g)$/i);
  return !!(m && m[3].trim() && m[1]+'-'+m[2]===date.slice(5));
}
function jpeg_(f){
  const b=f.getBlob();
  const jpg=f.getMimeType()==='image/png'?b.getAs('image/jpeg'):b;
  const size=jpg.getBytes().length;
  if(!size||size>8000000) throw Error('Cek ukuran JPEG '+f.getName());
  return jpg.setName('story.jpg');
}
// Hanya membaca Drive dan menguji konversi. Tidak mengirim ke Instagram atau Cloudinary.
function simulasiTanggal(){
  const mmdd=get_('TEST_MMDD');
  const files=files_(testDate_());
  console.log(mmdd+' | '+files.length+' file');
  for(const f of files) console.log('Konversi '+jpeg_(f).getContentType()+' OK');
}
function files_(date){
  const it=DriveApp.getFolderById(get_('FOLDER_ID')).getFiles(), list=[], seen=new Set();
  while(it.hasNext()){
    const f=it.next(), n=f.getName();
    if(!matches_(n,date)) continue;
    if(seen.has(n.toLowerCase())) throw Error('Nama ganda '+n);
    if(!['image/jpeg','image/png'].includes(f.getMimeType())||!f.getSize()) throw Error('Cek PNG/JPEG dan ukuran '+n);
    seen.add(n.toLowerCase()); list.push(f);
  }
  return list.sort((a,b)=>a.getName().localeCompare(b.getName()));
}
function pratinjau(){
  const d=today_(), list=files_(d);
  console.log(d+' | '+list.length+' file');
}
function request_(url,opt,label){
  let r,j;
  try{
    r=UrlFetchApp.fetch(url,Object.assign({muteHttpExceptions:true,followRedirects:false},opt));
    j=JSON.parse(r.getContentText());
  }catch(e){throw Error(label+' gagal, cek jaringan dan respons API')}
  if(r.getResponseCode()>=300||j.error) throw Error(label+' HTTP '+r.getResponseCode()+' kode '+(j.error && j.error.code||'-')+' subkode '+(j.error && j.error.error_subcode||'-'));
  return j;
}
function ig_(path,data){
  const opt={headers:{Authorization:'Bearer '+get_('IG_TOKEN')}};
  if(data) Object.assign(opt,{method:'post',payload:data});
  return request_('https://graph.facebook.com/'+VERSION+'/'+path,opt,'Instagram '+path.split('?')[0]);
}
function cekAkun(){
  const id=get_('IG_ID');
  if(!/^\d+$/.test(id)) throw Error('IG_ID harus berisi angka ID Instagram di bawah username.');
  const a=ig_(id+'?fields=id,username');
  if(String(a.id)!==id || !a.username || a.username.toLowerCase()!==get_('IG_USERNAME').toLowerCase())
    throw Error('ID atau username tidak cocok. Periksa IG_ID dan IG_USERNAME.');
  console.log('ID cocok | akses baca OK');
  return id;
}
function cloud_(id,file,kind){
  kind=kind||'image';
  const p={public_id:id,timestamp:String(Math.floor(Date.now()/1000))};
  if(!file) p.invalidate='true';
  const raw=Object.keys(p).sort().map(k=>k+'='+p[k]).join('&')+get_('CLOUD_SECRET');
  p.signature=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,raw,Utilities.Charset.UTF_8)
    .map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
  p.api_key=get_('CLOUD_KEY');
  if(file) p.file=kind==='video'?file:jpeg_(file);
  const op=file?'upload':'destroy';
  const r=request_('https://api.cloudinary.com/v1_1/'+encodeURIComponent(get_('CLOUD_NAME'))+'/'+kind+'/'+op,{method:'post',payload:p},'Cloudinary '+op);
  if(file&&!r.secure_url) throw Error('URL gambar kosong');
  if(!file&&!['ok','not found'].includes(r.result)) throw Error('Cek penghapusan '+id);
  return r.secure_url;
}
function prepare_(uid,file){
  const id='birthday_'+Utilities.getUuid();
  const url=cloud_(id,file);
  try{
    const c=ig_(uid+'/media',{media_type:'STORIES',image_url:url});
    if(!c.id) throw Error('Container kosong');
    for(let i=0;i<5;i++){
      Utilities.sleep(3000);
      const s=ig_(c.id+'?fields=status_code').status_code;
      if(s==='FINISHED') return c.id;
      if(['ERROR','EXPIRED'].includes(s)) throw Error('Media '+s);
    }
    throw Error('Media belum siap setelah 15 detik');
  }finally{
    try{cloud_(id,null)}catch(e){alert_('Hapus manual di Cloudinary '+id)}
  }
}
function ujiMedia(){
  const f=files_(testDate_())[0];
  if(!f) throw Error('Siapkan satu PNG/JPG tanggal uji');
  console.log('Uji gambar');
  prepare_(cekAkun(),f);
  console.log('FINISHED | Belum diterbitkan');
}
// Unified Login: cek masa berlaku di Meta. Tidak menggunakan refresh_token Instagram Login.
const GAP=600000;
function book_(){return SpreadsheetApp.getActiveSpreadsheet()}
function sheet_(n){return book_().getSheetByName(n)||book_().insertSheet(n)}
function clock_(d){return Utilities.formatDate(d,ZONE,'HH:mm:ss')}
function wa_(msg){
  const r=request_('https://api.fonnte.com/send',{method:'post',headers:{Authorization:get_('FONNTE_TOKEN')},payload:{target:get_('WA_TARGET'),message:'*'+brand_()+' • IG STORY*\n'+today_()+'  '+clock_(new Date())+' WIB\n'+msg}},'Fonnte');
  if(r.status!==true&&r.status!=='true') throw Error('Fonnte menolak pesan. Cek perangkat, target dan kuota.');
}
function tesWA(){wa_('✅ Uji notifikasi berhasil. Tidak ada Story yang diterbitkan.')}
function alert_(msg){
  console.error(msg);
  try{wa_('⚠️ '+msg)}catch(e){console.error(e.message)}
}
function onOpen(){
  SpreadsheetApp.getUi().createMenu(brand_()).addItem('Sinkronkan Drive','setup').addItem('Simulasi uji','simulasiTanggal').addItem('Kirim WhatsApp uji','tesWA').addItem('Hentikan otomatisasi','hentikan').addToUi();
}
function table_(sh,head,widths){
  if(!sh.getLastRow())sh.appendRow(head);
  sh.setFrozenRows(1);
  sh.getRange(1,1,1,head.length).setBackground('#132d46').setFontColor('#ffffff').setFontWeight('bold');
  sh.setRowHeight(1,34);
  widths.forEach((w,i)=>sh.setColumnWidth(i+1,w));
}
function log_(){
  const sh=sheet_('LogStory');
  if(!sh.getLastRow())table_(sh,['Kunci','Waktu WIB','File','Status','ID / catatan','WhatsApp'],[170,165,310,105,330,155]);
  sh.getRange('F1').setValue('WhatsApp');
  return sh;
}
function scan_(){
  const it=DriveApp.getFolderById(get_('FOLDER_ID')).getFiles(), rows=[], seen=new Map();
  while(it.hasNext()){
    const f=it.next(), n=f.getName(), m=n.match(/^(\d{2})-?(\d{2})_(.+)\.(png|jpe?g)$/i);
    let md='',issue='Cek nama / tanggal';
    if(m&&m[3].trim()){
      const d=new Date(Date.UTC(2000,+m[1]-1,+m[2]));
      if(d.getUTCMonth()===+m[1]-1&&d.getUTCDate()===+m[2]){
        md=m[1]+m[2];
        issue=['image/jpeg','image/png'].includes(f.getMimeType())&&f.getSize()?'OK':'Cek gambar';
        const key=md+'_'+m[3].trim().toLowerCase();
        if(seen.has(key)){rows[seen.get(key)][2]='Duplikat';issue='Duplikat'}
        seen.set(key,rows.length);
      }
    }
    rows.push([md,/^[=+@-]/.test(n)?"'"+n:n,issue,f.getId()]);
  }
  return rows.sort((a,b)=>(a[0]+a[1]).localeCompare(b[0]+b[1]));
}
function sync_(){
  const rows=scan_(), sh=sheet_('DATABASE');
  if(!rows.length)throw Error('Folder kosong atau akses Drive bermasalah');
  table_(sh,['MMDD','Nama file','Validasi','Drive ID'],[90,350,180,330]);
  if(sh.getMaxRows()<=rows.length)sh.insertRowsAfter(sh.getMaxRows(),rows.length+1-sh.getMaxRows());
  if(sh.getLastRow()>1)sh.getRange(2,1,sh.getLastRow()-1,4).clearContent();
  sh.getRange(2,1,rows.length,4).setNumberFormat('@').setValues(rows);
  return rows;
}
function agenda_(rows,d,history){
  const md=d.slice(5).replace('-',''), states=new Map();
  for(const r of history){
    if(!String(r[0]).startsWith(d+'|'))continue;
    const k=String(r[2]).toLowerCase();
    if(!['TERBIT','CEK'].includes(states.get(k)))states.set(k,r[3]);
  }
  var agenda = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row[0] !== md) continue;
    var status = states.get(String(row[1]).toLowerCase());
    if (!status) status = row[2] === 'OK' ? 'ANTRE' : row[2];
    agenda.push({file: row[1], id: row[3], status: status});
  }
  return agenda;
}
function draw_(rows,d){
  const sh=sheet_('DASHBOARD'), history=log_().getDataRange().getValues().slice(1), q=agenda_(rows,d,history);
  const count=s=>q.filter(x=>x.status===s).length;
  const body=[
    [brand_(),'STORY ULANG TAHUN',d,'WIB'],
    ['Mulai','10.00 • jeda ≥ 10 menit','Pembaruan',clock_(new Date())],
    ['File Drive','Perlu diperiksa','Bulan ini','Hari ini'],
    [rows.length,rows.filter(r=>r[2]!=='OK').length,rows.filter(r=>r[0].startsWith(d.slice(5,7))).length,q.length],
    ['Terbit hari ini','Antre','Gagal / cek','WA gagal hari ini'],
    [count('TERBIT'),count('ANTRE'),q.length-count('TERBIT')-count('ANTRE'),history.filter(r=>String(r[0]).startsWith(d+'|')&&r[5]==='GAGAL').length],
    ['Kredit terakhir',props.getProperty('USAGE4')||'Belum dicek','Mode',props.getProperty('MUSIC')==='YES'?'Musik':'Foto'],
    ['Story terakhir',String((history.filter(r=>r[3]==='TERBIT').pop()||[])[4]||'—').split(' • ')[0],'',''],
    ['Urutan','Agenda hari ini','Status','Waktu paling awal']
  ];
  let waktu = Date.parse(d + 'T10:00:00+07:00');
  let urutan = 1;
  for (const item of q) {
    const jam = Utilities.formatDate(new Date(waktu), ZONE, 'HH:mm');
    body.push([urutan++, item.file, item.status, jam]);
    waktu += GAP;
  }
  if(!q.length)body.push(['','Tidak ada jadwal hari ini','','']);
  sh.clearContents();sh.setHiddenGridlines(true);
  [155,330,165,185].forEach((w,i)=>sh.setColumnWidth(i+1,w));
  sh.getRange(1,1,body.length,4).setValues(body).setBackground('#f2f7fa').setFontColor('#163048').setVerticalAlignment('middle');
  sh.setRowHeights(1,body.length,34);
  [1,3,5,7,9].forEach(i=>sh.getRange(i,1,1,4).setBackground(i===1?'#102942':'#11695e').setFontColor('white').setFontWeight('bold'));
  [4,6].forEach(i=>sh.getRange(i,1,1,4).setFontSize(16).setFontWeight('bold').setHorizontalAlignment('left'));
  return q;
}
function setup(){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    book_().setSpreadsheetTimeZone(ZONE);
    const dash=sheet_('DASHBOARD');book_().setActiveSheet(dash);
    draw_(sync_(),today_());props.deleteProperty('DONE');
  }finally{lock.releaseLock()}
}
function ready_(now,until){
  return Number(Utilities.formatDate(now,ZONE,'HH'))>=HOUR&&now.getTime()>=Number(until||0);
}
const MUSIC=['Lo-Fi Keys','Cafe Jazz','Acoustic Guitar','Modern Piano','Bossa Nova','Marimba Pop','Indie Acoustic','City Funk','Soft Rock','Vibraphone Pop'];
function bag_(){
  let a=JSON.parse(props.getProperty('BAG4')||'[]');
  if(!a.length){
    a=MUSIC.map((v,i)=>i+1);
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random() * (i+1)), t=a[i];a[i]=a[j];a[j]=t;
    }
    if(String(a[0])===props.getProperty('LAST4'))a.push(a.shift());
    props.setProperty('BAG4',JSON.stringify(a));
  }
  return a;
}
function consume_(n){
  const a=bag_();
  if(a[0]===n)props.setProperties({LAST4:String(n),BAG4:JSON.stringify(a.slice(1))});
}

function indeks42_(){
  const ZIP42=get_('MUSIC_ZIP_ID');
  const zip=DriveApp.getFileById(ZIP42);
  const rev=ZIP42+'-'+zip.getLastUpdated().getTime();
  let folder;
  try{folder=DriveApp.getFolderById(get_('CACHE_FOLDER42'));if(folder.isTrashed())folder=null}catch(e){}
  if(!folder){
    folder=DriveApp.createFolder(brand_()+' - Musik otomatis');
    props.setProperty('CACHE_FOLDER42',folder.getId());
  }
  let blobs;
  const ids=MUSIC.map((name,i)=>{
    const file=(props.getProperty('MUSIC_PREFIX')||'track_')+(i+1)+'.mp4';
    const cached=folder.getFilesByName(rev+'-'+file);
    if(cached.hasNext())return cached.next().getId();
    if(!blobs)blobs=Utilities.unzip(zip.getBlob().setContentType('application/zip'));
    const part=blobs.find(b=>b.getName()===file);
    if(!part)throw Error('ZIP tidak memuat '+file);
    return folder.createFile(part.setContentType('video/mp4').setName(rev+'-'+file)).getId();
  });
  props.setProperties({IDS42:JSON.stringify(ids),MUSIC_ZIP_ID:ZIP42,REV42:rev});
}
function audio42_(n){
  const id=JSON.parse(get_('IDS42'))[n-1];
  if(!id)throw Error('Jalankan siapkanMusik');
  return DriveApp.getFileById(id).getBlob().setContentType('video/mp4');
}
function cekKuota(){
  const auth=Utilities.base64Encode(get_('CLOUD_KEY')+':'+get_('CLOUD_SECRET'));
  const data=request_('https://api.cloudinary.com/v1_1/'+encodeURIComponent(get_('CLOUD_NAME'))+'/usage',{headers:{Authorization:'Basic '+auth}},'Kuota Cloudinary');
  const c=data.credits||{};
  const pct=Number(c.limit)>0?100 * Number(c.usage)/Number(c.limit):parseFloat(c.used_percent);
  if(!isFinite(pct)||pct<0)throw Error('Persentase kredit tidak tersedia');
  props.setProperty('USAGE4',pct.toFixed(1)+'% • '+today_());
  console.log('Cloudinary '+pct.toFixed(1)+'%');
  if(pct>=70&&props.getProperty('WARN4')!==today_()){
    props.setProperty('WARN4',today_());alert_('Kredit Cloudinary terpakai '+pct.toFixed(1)+'%');
  }
  return pct;
}
function render4_(uid,file,n,preview){
  const key='vs'+Utilities.getUuid().replace(/-/g,'');
  const video=audio42_(n), img=key+'pic';
  let imageOK=false,videoOK=false;
  try{
    cloud_(img,file);imageOK=true;
    const src=cloud_(key,video,'video');videoOK=true;
    const tx='l_'+img+'/c_pad,w_1080,h_1920,b_black/fl_layer_apply/vc_h264,ac_aac,f_mp4';
    if(src.indexOf('/video/upload/')<0)throw Error('URL video Cloudinary tidak sesuai');
    const url=src.replace('/video/upload/','/video/upload/'+tx+'/');
    let ready=false;
    for(let i=0;i<8;i++){
      const r=UrlFetchApp.fetch(url,{muteHttpExceptions:true});
      if(r.getResponseCode()===200&&r.getBlob().getContentType().indexOf('video/')===0){
        ready=true;
        if(preview){
          const saved=DriveApp.createFile(r.getBlob().setName('Preview-Story-'+n+'-'+Date.now()+'.mp4'));
          console.log('Preview tersedia di My Drive: '+saved.getName());
        }
        break;
      }
      if(![420,423,202,503].includes(r.getResponseCode()))throw Error('Render HTTP '+r.getResponseCode());
      Utilities.sleep(4500);
    }
    if(!ready)throw Error('Render melewati batas waktu');
    const c=ig_(uid+'/media',{media_type:'STORIES',video_url:url});
    if(!c.id)throw Error('ID video kosong');
    for(let i=0;i<12;i++){
      Utilities.sleep(8000);
      const s=ig_(c.id+'?fields=status_code').status_code;
      if(s==='FINISHED')return c.id;
      if(s==='ERROR'||s==='EXPIRED')throw Error('Video Instagram '+s);
    }
    throw Error('Instagram belum siap setelah 96 detik');
  }finally{
    if(videoOK)try{cloud_(key,null,'video')}catch(e){alert_('Cek video sementara '+key)}
    if(imageOK)try{cloud_(img,null)}catch(e){alert_('Cek gambar sementara '+img)}
  }
}
function ujiVideo(){

  props.deleteProperty('TEST4');
  const uid=cekAkun(), f=files_(testDate_())[0];
  if(!f)throw Error('Tidak ada file pada tanggal uji');
  if(cekKuota()>=85)throw Error('Kuota tinggi, uji video dibatalkan');
  const n=bag_()[0];
  render4_(uid,f,n,true);
  props.setProperty('TEST4',uid+'|'+get_('REV42'));
  console.log('FINISHED • '+MUSIC[n-1]+' • tidak diterbitkan');
}
function pilihMedia_(uid,f,info){
  if(props.getProperty('MUSIC')==='YES'){
    try{
      if(props.getProperty('TEST4')!==uid+'|'+get_('REV42'))throw Error('Jalankan ujiVideo');
      if(cekKuota()>=85)throw Error('Kredit terpakai ≥85%');
      const n=bag_()[0], id=render4_(uid,f,n,false);
      info.n=n;info.label=MUSIC[n-1];return id;
    }catch(e){
      info.label='Foto • '+String(e.message).replace(/https?:\S+/g,'[URL]').slice(0,120);
      console.warn(info.label);
    }
  }
  return prepare_(uid,f);
}
function sendOne_(x,d,uid){
  const sh=log_(), key=[d,uid,x.file.toLowerCase()].join('|');
  const info={n:0,label:'Foto'};
  let state='GAGAL', detail='', row=0;
  try{
    const f=DriveApp.getFileById(x.id);
    if(f.getName()!==x.file||!matches_(x.file,d))throw Error('Nama berubah, sinkronkan ulang');
    const cid=pilihMedia_(uid,f,info);
    if(today_()!==d||props.getProperty('LIVE')!=='YES')return;
    state='CEK';detail=info.label+' • Container '+cid;
    sh.appendRow([key,new Date(),x.file,state,detail,'MENUNGGU']);row=sh.getLastRow();
    SpreadsheetApp.flush();
    const result=ig_(uid+'/media_publish',{creation_id:String(cid)});
    if(!result.id)throw Error('ID publikasi kosong');
    state='TERBIT';detail=info.label+' • IG '+result.id;
  }catch(e){detail=(detail||info.label)+' '+e.message}
  if(state!=='GAGAL')props.setProperty('NEXT',String(Date.now()+GAP));
  if(!row){sh.appendRow([key,new Date(),x.file,state,detail,'MENUNGGU']);row=sh.getLastRow()}
  sh.getRange(row,2,1,4).setValues([[new Date(),x.file,state,detail]]);
  sh.getRange(row,2).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  SpreadsheetApp.flush();
  if(info.n && state==='TERBIT')consume_(info.n);
  try{
    wa_((state==='TERBIT'?'✅ TERBIT':state==='CEK'?'⚠️ CEK INSTAGRAM sebelum mencoba ulang':'❌ GAGAL')+'\n@'+get_('IG_USERNAME')+'\n'+x.file+'\n'+detail);
    sh.getRange(row,6).setValue('DITERIMA API');
  }catch(e){sh.getRange(row,6).setValue('GAGAL');console.error(e.message)}
  return state;
}
function siapkanMusik(){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{indeks42_();ujiVideo()}finally{lock.releaseLock()}
}
function remove41_(names){
  ScriptApp.getProjectTriggers().forEach(t=>{
    if(names.includes(t.getHandlerFunction()))ScriptApp.deleteTrigger(t);
  });
}
function hentikan(){
  props.setProperty('LIVE','NO');
  remove41_(['pagi','jalankan','kirim41','ulangPagi41','perbaruiToken']);
}
function at41_(fn,ms,d){
  const when=new Date(Math.max(Date.now()+30000,ms));
  if(Utilities.formatDate(when,ZONE,'yyyy-MM-dd')!==d)throw Error('Waktu antrean melewati hari ini');
  remove41_([fn]);
  ScriptApp.newTrigger(fn).timeBased().at(when).create();
  props.setProperty('DATE41',d);
}
function start41_(d){return Date.parse(d+'T10:00:00+07:00')}
function summary41_(q,d){
  const valid=q.filter(x=>x.status==='ANTRE');
  if(!valid.length||props.getProperty('SUMMARY41')===d)return;
  const names=valid.map((x,i)=>(i+1)+'. '+x.file.replace(/^\d\d-?\d\d_/,'').replace(/\.(png|jpe?g)$/i,''));
  wa_('🎂 ULANG TAHUN '+brand_()+'\n'+valid.length+' ucapan dalam antrean\n'+names.join('\n')+'\nMulai 10.00 WIB • jeda minimal 10 menit\n'+(props.getProperty('MUSIC')==='YES'?'🎵 Musik acak aktif':'Mode foto'));
  props.setProperty('SUMMARY41',d);
}
function pagi(){plan41_(true)}
function ulangPagi41(){if(props.getProperty('DATE41')===today_())pagi()}
function plan41_(morning){
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  const d=today_();
  try{
    if(props.getProperty('LIVE')!=='YES')return;
    const q=draw_(sync_(),d);
    remove41_(['ulangPagi41','kirim41']);
    if(q.some(x=>x.status==='ANTRE'))at41_('kirim41',Math.max(start41_(d),Number(props.getProperty('NEXT')||0)),d);
    props.deleteProperty('PFAIL41');props.deleteProperty('FAIL41');
    if(q.some(x=>!['ANTRE','CEK','TERBIT','GAGAL'].includes(x.status)))alert_('Cek file hari ini di DATABASE');
    if(morning)try{summary41_(q,d)}catch(e){console.error('WA ringkasan gagal '+e.message);throw Error('WA ringkasan gagal, jadwal tetap aktif')}
  }catch(e){
    if(!e.message.startsWith('WA ringkasan')){
      const n=Number(props.getProperty('PFAIL41')||0)+1;
      props.setProperty('PFAIL41',String(n));
      if(n<=2)at41_('ulangPagi41',Date.now()+300000,d);
      alert_('Jadwal pagi • '+e.message);
    }
    throw e;
  }finally{lock.releaseLock()}
}
function kirim41(){
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  const d=today_();
  try{
    if(props.getProperty('LIVE')!=='YES'||props.getProperty('DATE41')!==d)return;
    const min=Math.max(start41_(d),Number(props.getProperty('NEXT')||0));
    if(Date.now()<min)return at41_('kirim41',min,d);
    const rows=sheet_('DATABASE').getDataRange().getDisplayValues().slice(1);
    const q=draw_(rows,d);
    const retry=props.getProperty('RETRY41');
    let x=q.find(v=>v.status==='GAGAL'&&retry===d+'|'+v.id);
    if(!x)x=q.find(v=>v.status==='ANTRE');
    if(!x)return;
    const state=sendOne_(x,d,cekAkun());
    props.deleteProperty('FAIL41');
    if(!state)return;
    if(state==='GAGAL'){
      const n=retry===d+'|'+x.id?Number(props.getProperty('N41')||0):0;
      if(n<2){
        props.setProperties({RETRY41:d+'|'+x.id,N41:String(n+1)});
        at41_('kirim41',Date.now()+300000,d);
        draw_(rows,d);return;
      }
    }
    props.deleteProperty('RETRY41');props.deleteProperty('N41');
    const rest=draw_(rows,d);
    if(rest.some(v=>v.status==='ANTRE'))at41_('kirim41',Date.now()+GAP,d);
  }catch(e){
    const cnt=Number(props.getProperty('FAIL41')||0)+1;
    props.setProperty('FAIL41',String(cnt));
    if(cnt<=2)at41_('kirim41',Date.now()+GAP,d);
    alert_('Antrean • '+e.message);throw e;
  }finally{lock.releaseLock()}
}
function aktifkanV42(){
  const uid=cekAkun();
  if(props.getProperty('TEST4')!==uid+'|'+get_('REV42'))throw Error('Jalankan siapkanMusik dulu');
  ['FONNTE_TOKEN','WA_TARGET','CLOUD_NAME','CLOUD_KEY','CLOUD_SECRET'].forEach(get_);
  setup();
  const t=ScriptApp.newTrigger('pagi').timeBased().atHour(6).nearMinute(15).everyDays(1).inTimezone(ZONE).create();
  ScriptApp.getProjectTriggers().forEach(x=>{
    if(x.getUniqueId()!==t.getUniqueId()&&['jalankan','pagi','kirim41','ulangPagi41','perbaruiToken'].includes(x.getHandlerFunction()))ScriptApp.deleteTrigger(x);
  });
  props.setProperties({MUSIC:'YES',LIVE:'YES',PFAIL41:'0',FAIL41:'0',ACTIVE41:'YES'});
  const now=Number(Utilities.formatDate(new Date(),ZONE,'HH'));
  if(now>=6)plan41_(now<10);
  console.log('V4.2 aktif | musik YES | jadwal pagi WIB');
}
function pasangJadwal(){aktifkanV42()}
function jalankan(){console.log('V4.2 menggunakan pagi dan kirim41. Jalankan aktifkanV42 untuk mengganti trigger lama.');}
