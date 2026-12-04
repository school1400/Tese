const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { fork } = require('node:child_process');
const path = require('node:path');
let backend, win, cachedHardwareId=null;
const REG_KEY='HKCU\\Software\\Schoolyar';
function readRegistryValue(name){try{const out=execFileSync('reg',['query',REG_KEY,'/v',name],{encoding:'utf8',timeout:3000,windowsHide:true});const m=out.match(new RegExp(name+'\\s+REG_SZ\\s+(\\d+)','i'));return m?Number(m[1]):0}catch(_){return 0}}
function writeRegistryValue(name,value){try{execFileSync('reg',['add',REG_KEY,'/v',name,'/t','REG_SZ','/d',String(value),'/f'],{stdio:'ignore',timeout:3000,windowsHide:true})}catch(_){}}
function readWmi(alias, property){try{const out=execFileSync('wmic',[alias,'get',property,'/value'],{encoding:'utf8',timeout:5000,windowsHide:true});const m=out.match(new RegExp('^'+property+'\\s*=\\s*(.+)$','im'));return m?m[1].trim():''}catch(_){return ''}}
function hardwareId(){if(cachedHardwareId!==null)return cachedHardwareId;if(process.platform!=='win32')return '';const values=[readWmi('baseboard','SerialNumber'),readWmi('bios','SerialNumber'),readWmi('csproduct','UUID'),readWmi('cpu','ProcessorId')].map(x=>String(x||'').trim()).filter(x=>x&&!/^(to be filled by o\.e\.m\.|default string|none|unknown|not specified|system serial number|0+)$/i.test(x));if(values.length<2){cachedHardwareId='';return cachedHardwareId}cachedHardwareId=crypto.createHash('sha256').update(values.join('|').toUpperCase()).digest('hex').slice(0,24).toUpperCase();return cachedHardwareId}
function licenseFile(){return path.join(app.getPath('userData'),'schoolyar-license.json')}
function readLicenseState(){const file=licenseFile();let s={};try{s=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch(_){}const now=Date.now(),regStart=readRegistryValue('TrialStart'),regSeen=readRegistryValue('LastSeen');if(!s.trialStart){s.trialStart=regStart||now;s.v=1}if(!s.lastSeen)s.lastSeen=regSeen||now;if(s.lastSeen&&now<s.lastSeen-300000)s.clockRollback=true;if(readRegistryValue('ClockRollback')===1)s.clockRollback=true;s.lastSeen=Math.max(now,s.lastSeen||now);writeLicenseState(s);writeRegistryValue('TrialStart',s.trialStart);writeRegistryValue('LastSeen',s.lastSeen);if(s.clockRollback)writeRegistryValue('ClockRollback',1);return s}
function writeLicenseState(s){try{fs.mkdirSync(path.dirname(licenseFile()),{recursive:true});fs.writeFileSync(licenseFile(),JSON.stringify(s),'utf8')}catch(e){console.error('Could not persist license state',e)}}
function verifyLicenseCode(code){try{const p=String(code||'').trim().split('.');if(p.length!==2)return null;const payloadBytes=Buffer.from(p[0].replace(/-/g,'+').replace(/_/g,'/'),'base64'),sig=Buffer.from(p[1].replace(/-/g,'+').replace(/_/g,'/'),'base64'),payload=JSON.parse(payloadBytes.toString('utf8'));const key=crypto.createPublicKey({key:{"kty":"RSA","n":"tWJZ4TqwHMCc6p80QoHbtCFYHosh1uvgOTdDHsk0VjVoI-gCyWHJLPYG6iyOe1u2DaNrgPTryGrlQmKai3KmLHdS18CsFT0Bi3-PXzBuCZMoTittE4REC5f7sk-bYP2GktNHalHULXvn97QsFvnl0GBmgxNU5Z0qawbNl0b3QEQNu_Q7mAk6OIfN94JggbQiw87vsXnf8soLj5Y4Nw8Qfm9hwbms3BDcCS51lDVyDWRCCWoKuo0H9kxbIVxcdgQ7bLWbD4Ez77AVCJNpSJsx8jPz2vMtyXgu3kO5WDbTYve8vPIReX-2lVmma_6AtEihGkTMGaUcMnB4c0Rlyn7-yw","e":"AQAB"},format:'jwk'});if(!crypto.verify('RSA-SHA256',payloadBytes,key,sig))return null;if(payload.product!=='schoolyar'||payload.v!==1||String(payload.deviceId||'').toUpperCase()!==hardwareId())return null;const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.from)||!/^\d{4}-\d{2}-\d{2}$/.test(payload.to)||payload.from>payload.to||today<payload.from||today>payload.to)return null;return payload}catch(_){return null}}
ipcMain.handle('schoolyar:hardware-id',()=>hardwareId());
ipcMain.handle('schoolyar:license-state',()=>{const s=readLicenseState();return {trialStart:s.trialStart,trialEnd:s.trialStart+3*24*60*60*1000,lastSeen:s.lastSeen,lastNoticeDate:s.lastNoticeDate||'',clockRollback:!!s.clockRollback,licenseCode:s.licenseCode||''}});
ipcMain.handle('schoolyar:verify-license',(_,code)=>verifyLicenseCode(code));
ipcMain.handle('schoolyar:set-license-code',(_,code)=>{const payload=verifyLicenseCode(code);if(!payload)return false;const s=readLicenseState();s.licenseCode=String(code||'').trim();writeLicenseState(s);return true});
ipcMain.handle('schoolyar:mark-license-notice',(_,day)=>{const s=readLicenseState();s.lastNoticeDate=String(day||'');writeLicenseState(s);return true});
let serverPort=0;
function appOrigin(){return serverPort?`http://127.0.0.1:${serverPort}`:''}
function parsedUrl(value){try{return new URL(value)}catch(_){return null}}
function isAppUrl(value){const u=parsedUrl(value);return !!u&&u.origin===appOrigin()}
function deepLink(u){const id=u.pathname.replace(/^\//,'');if(/(^|\.)ble\.ir$/.test(u.hostname)&&id)return 'bale://resolve?domain='+encodeURIComponent(id);if(/(^|\.)eitaa\.com$/.test(u.hostname)&&id)return 'eitaa://resolve?domain='+encodeURIComponent(id);return ''}
async function openExt(value){const u=parsedUrl(value);if(!u||!['http:','https:','mailto:','tel:'].includes(u.protocol))return;const d=(u.protocol==='http:'||u.protocol==='https:')?deepLink(u):'';if(d){try{await shell.openExternal(d);return}catch(_){}}try{await shell.openExternal(u.href)}catch(_){}}
function waitForServer(child,timeoutMs=15000){return new Promise((resolve,reject)=>{let settled=false;const timer=setTimeout(()=>finish(new Error('Setia local server did not start')),timeoutMs);function cleanup(){clearTimeout(timer);child.removeListener('message',onMessage);child.removeListener('error',onError);child.removeListener('exit',onExit)}function finish(error,port){if(settled)return;settled=true;cleanup();if(error)reject(error);else{serverPort=port;resolve(port)}}function onMessage(message){const p=Number(message&&message.port);if(message&&message.type==='setia:ready'&&Number.isInteger(p)&&p>0&&p<=65535)finish(null,p)}function onError(error){finish(error)}function onExit(code,signal){finish(new Error(`Setia local server exited before readiness (${signal||code})`))}child.on('message',onMessage);child.once('error',onError);child.once('exit',onExit)})}
async function createWindow(){
 const serverFile=app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','server.js'):path.join(__dirname,'server.js');
 const dbPath=path.join(app.getPath('userData'),'schoolyar.sqlite');
 backend=fork(serverFile,[],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',SETIA_WEB_ROOT:app.getAppPath(),SCHOOLYAR_DB_PATH:dbPath,SETIA_PROVIDER:process.env.SETIA_PROVIDER||'auto'},stdio:['inherit','inherit','inherit','ipc']});
 await waitForServer(backend);
 win=new BrowserWindow({width:1280,height:850,minWidth:900,minHeight:650,webPreferences:{preload:path.join(app.getAppPath(),'electron-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,devTools:!app.isPackaged}});
 win.webContents.session.setPermissionRequestHandler((requestingWebContents,permission,callback,details)=>{const requestingUrl=details&&details.requestingUrl;const mediaTypes=details&&details.mediaTypes;const allowed=requestingWebContents===win.webContents&&permission==='media'&&Array.isArray(mediaTypes)&&mediaTypes.includes('audio')&&!mediaTypes.includes('video')&&isAppUrl(requestingUrl);callback(allowed)});
 await win.webContents.session.clearStorageData({storages:['serviceworkers','cachestorage']});
 win.webContents.setWindowOpenHandler(({url})=>{if(!isAppUrl(url))openExt(url);return {action:'deny'}});
 win.webContents.on('will-navigate',(e,url)=>{if(!isAppUrl(url)){e.preventDefault();openExt(url)}});
 await win.loadURL(appOrigin());
 win.webContents.on('before-input-event',(event,input)=>{if(app.isPackaged&&((input.control&&input.shift&&input.key.toLowerCase()==='i')||input.key==='F12'))event.preventDefault()});
 win.removeMenu();win.setMenuBarVisibility(false);
 win.on('closed',()=>win=null);
}
ipcMain.handle('schoolyar:close-app',event=>{if(!win||event.sender!==win.webContents||!isAppUrl(event.sender.getURL()))return false;setImmediate(()=>app.quit());return true});
app.whenReady().then(()=>{Menu.setApplicationMenu(null);return createWindow()}).catch(err=>{console.error(err);app.quit()});
app.on('window-all-closed',()=>{if(backend)backend.kill();if(process.platform!=='darwin')app.quit()});
app.on('before-quit',()=>{if(backend)backend.kill()});
