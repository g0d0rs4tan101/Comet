const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getDirectoryContents: (dirPath) => ipcRenderer.invoke('get-directory-contents', dirPath),
  openItem: (itemPath) => ipcRenderer.invoke('open-item', itemPath),
  bulkDelete: (itemPaths) => ipcRenderer.invoke('bulk-delete', itemPaths),
  createFolder: (dirPath, folderName) => ipcRenderer.invoke('create-folder', { dirPath, folderName }),
  createFile: (dirPath, fileName) => ipcRenderer.invoke('create-file', { dirPath, fileName }),
  renameItem: (oldPath, newName) => ipcRenderer.invoke('rename-item', { oldPath, newName }),
  getSystemPaths: () => ipcRenderer.invoke('get-system-paths'),
  onInitPaths: (callback) => ipcRenderer.once('init-paths', callback),
  onLoadDirectory: (callback) => ipcRenderer.once('load-directory', (event, dirPath) => callback(dirPath))
});