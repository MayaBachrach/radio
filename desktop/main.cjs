const {app,BrowserWindow,Menu,Tray,ipcMain,shell,nativeImage}=require('electron');
const path=require('node:path');
let win,tray,mini=false,pinned=false,bounds,quitting=false;
const asset=name=>path.join(__dirname,'../extension',name);
// Native hit region follows the CSS corner radius on Windows and Linux.
function shapeMiniWindow(){
 if(process.platform==='darwin'||typeof win.setShape!=='function')return;
 if(!mini){win.setShape([]);return;}
 const [width,height]=win.getSize(),radius=27,rows=[];
 for(let y=0;y<height;y++){
   const distance=Math.max(radius-y-.5,y+.5-(height-radius),0);
   const inset=Math.ceil(radius-Math.sqrt(radius*radius-distance*distance));
   rows.push({x:inset,y,width:width-2*inset,height:1});
 }
 win.setShape(rows);
}
function show(){if(!win)return;if(win.isMinimized())win.restore();win.show();win.focus();}
// One player at a time: a second launch focuses the running one.
if(!app.requestSingleInstanceLock())app.quit();
else app.on('second-instance',show);
app.setAppUserModelId('io.github.mayabachrach.radio');
app.whenReady().then(()=>{
 win=new BrowserWindow({width:1080,height:690,minWidth:360,minHeight:208,transparent:true,frame:false,title:'MAYU ET AL.',icon:asset('icon512.png'),
  webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true}});
 win.loadFile(path.join(__dirname,'../index.html'));
 // Links open in the user's browser; the player window never navigates away.
 win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))shell.openExternal(url);return{action:'deny'};});
 win.webContents.on('will-navigate',e=>e.preventDefault());
 // Closing the window keeps the radio playing in the tray, as the README describes.
 win.on('close',e=>{if(!quitting){e.preventDefault();win.hide();}});
 tray=new Tray(nativeImage.createFromPath(asset(process.platform==='darwin'?'icon16.png':'icon32.png')));tray.setToolTip('MAYU ET AL.');
 tray.on('click',show);
 tray.setContextMenu(Menu.buildFromTemplate([{label:'Show player',click:show},{label:'Music desk',click:()=>shell.openExternal('https://mayabachrach.github.io/radio/studio.html')},{type:'separator'},{label:'Quit',click:()=>{quitting=true;app.quit();}}]));
 ipcMain.handle('resize',()=>{mini=!mini;if(mini){bounds=win.getBounds();win.setSize(360,208);win.setResizable(false);}else{win.setResizable(true);if(bounds)win.setBounds(bounds);}shapeMiniWindow();win.setAlwaysOnTop(mini&&pinned);win.webContents.send('mode',mini);});
 ipcMain.handle('pin',()=>{pinned=!pinned;win.setAlwaysOnTop(mini&&pinned);return pinned;});
});
app.on('before-quit',()=>{quitting=true;});
app.on('activate',show);
