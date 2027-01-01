// A bare window of Electron with what desk/app.mjs gives a window of the desk, for browser.mjs with ELECTRON=<Electron.app>. Never on the owner's screen; its profile is the caller's.
import { app, BrowserWindow } from 'electron';
app.setPath('userData', app.commandLine.getSwitchValue('user-data-dir')); app.dock?.hide();
app.whenReady().then(() => { const w = new BrowserWindow({ width: 1920, height: 1080, show: false, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } }); w.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); void w.loadURL('about:blank'); });
