const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('schoolyarBridge', Object.freeze({
  getHardwareId: () => ipcRenderer.invoke('schoolyar:hardware-id'),
  getLicenseState: () => ipcRenderer.invoke('schoolyar:license-state'),
  verifyLicenseCode: code => ipcRenderer.invoke('schoolyar:verify-license', code),
  setLicenseCode: code => ipcRenderer.invoke('schoolyar:set-license-code', code),
  markLicenseNotice: day => ipcRenderer.invoke('schoolyar:mark-license-notice', day),
  closeApp: () => ipcRenderer.invoke('schoolyar:close-app')
}));

document.addEventListener('click', event => {
  const target = event.target;
  const exitButton = target instanceof Element ? target.closest('[data-a="exit"]') : null;
  if (!exitButton) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (window.confirm('از حساب کاربری خارج شوید؟')) {
    ipcRenderer.invoke('schoolyar:close-app').catch(() => {});
  }
}, true);
