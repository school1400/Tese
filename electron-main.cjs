const { app, BrowserWindow } = require('electron');
const { fork } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
let backend, win;
const port = Number(process.env.PORT || 3187);
function waitForServer(url, tries=60){return new Promise((resolve,reject)=>{let n=0;const tick=()=>{const req=http.get(url,res=>{res.resume();resolve()});req.on('error',()=>{if(++n>=tries)return reject(new Error('Setia local server did not start'));setTimeout(tick,250)});};tick()})}
async function createWindow(){
 const serverFile=app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','server.js'):path.join(__dirname,'server.js');
 backend=fork(serverFile,[],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',SETIA_WEB_ROOT:app.getAppPath(),SETIA_PROVIDER:process.env.SETIA_PROVIDER||'auto'},stdio:'inherit'});
 await waitForServer(`http://127.0.0.1:${port}/api/setia/status`);
 win=new BrowserWindow({width:1280,height:850,minWidth:900,minHeight:650,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
 await win.loadURL(`http://127.0.0.1:${port}`);
 win.on('closed',()=>win=null);
}
app.whenReady().then(createWindow).catch(err=>{console.error(err);app.quit()});
app.on('window-all-closed',()=>{if(backend)backend.kill();if(process.platform!=='darwin')app.quit()});
app.on('before-quit',()=>{if(backend)backend.kill()});
