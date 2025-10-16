const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const os = require('os');

let mainWindow;

function createWindow() {
  const iconPath = path.join(__dirname, 'comet.ico');
  
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: fsSync.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
    },
    backgroundColor: '#0f0f23',
    title: 'Comet',
    show: false,
  });

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.show();
    
    const paths = {
      home: os.homedir().replace(/\//g, '\\'),
      desktop: path.join(os.homedir(), 'Desktop').replace(/\//g, '\\'),
      documents: path.join(os.homedir(), 'Documents').replace(/\//g, '\\'),
      downloads: path.join(os.homedir(), 'Downloads').replace(/\//g, '\\'),
      driveC: 'C:\\'
    };
    
    mainWindow.webContents.send('init-paths', paths);
    mainWindow.webContents.send('load-directory', paths.downloads);
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if ((input.control && input.shift && input.key.toLowerCase() === 'i') || input.code === 'F12') {
      event.preventDefault();
    }
  });
  mainWindow.webContents.on('context-menu', (event) => {
    event.preventDefault();
  });

  mainWindow.loadFile('index.html');
  mainWindow.setMenu(null);
}

ipcMain.handle('get-system-paths', () => {
  const userHome = os.homedir().replace(/\//g, '\\');
  return {
    home: userHome,
    desktop: path.join(userHome, 'Desktop').replace(/\//g, '\\'),
    documents: path.join(userHome, 'Documents').replace(/\//g, '\\'),
    downloads: path.join(userHome, 'Downloads').replace(/\//g, '\\'),
    driveC: 'C:\\'
  };
});

ipcMain.handle('bulk-delete', async (event, itemPaths) => {
  try {
    const results = await Promise.all(itemPaths.map(async (itemPath) => {
      if (!fsSync.existsSync(itemPath)) {
        return { path: itemPath, success: false, error: 'Item not found' };
      }
      const stats = fsSync.statSync(itemPath);
      if (stats.isDirectory()) {
        await fs.rm(itemPath, { recursive: true, force: true });
      } else {
        await fs.unlink(itemPath);
      }
      return { path: itemPath, success: true };
    }));
    return { success: true, details: results };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('get-directory-contents', async (event, dirPath) => {
  try {
    if (!fsSync.existsSync(dirPath)) {
      return { error: 'Directory does not exist' };
    }
    const files = await fs.readdir(dirPath, { withFileTypes: true });
    const fileInfos = await Promise.all(files.map(async (file) => {
      const filePath = path.join(dirPath, file.name);
      const stats = await fs.stat(filePath).catch(() => ({ mtime: new Date(0), size: 0 }));
      return {
        name: file.name,
        isDirectory: file.isDirectory(),
        path: filePath.replace(/\//g, '\\'),
        mtime: stats.mtime.getTime(),
        size: stats.size,
        modified: stats.mtime.toLocaleString()
      };
    }));
    return fileInfos.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return b.mtime - a.mtime;
    });
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('open-item', async (event, itemPath) => {
  try {
    if (!fsSync.existsSync(itemPath)) {
      return { success: false, error: 'Item not found' };
    }
    const stats = fsSync.statSync(itemPath);
    if (stats.isDirectory()) {
      return { success: true, isDirectory: true };
    }
    await shell.openPath(itemPath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('create-folder', async (event, { dirPath, folderName }) => {
  try {
    if (!folderName?.trim()) {
      return { success: false, error: 'Empty folder name' };
    }
    const cleanName = folderName.trim();
    const newPath = path.join(dirPath, cleanName);
    if (fsSync.existsSync(newPath)) {
      return { success: false, error: 'Folder already exists' };
    }
    await fs.mkdir(newPath);
    return { success: true, newPath: newPath.replace(/\//g, '\\') };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('create-file', async (event, { dirPath, fileName }) => {
  try {
    if (!fileName?.trim()) {
      return { success: false, error: 'Empty file name' };
    }
    const cleanName = fileName.trim();
    const newPath = path.join(dirPath, cleanName);
    if (fsSync.existsSync(newPath)) {
      return { success: false, error: 'File already exists' };
    }
    await fs.writeFile(newPath, '');
    return { success: true, newPath: newPath.replace(/\//g, '\\') };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('rename-item', async (event, { oldPath, newName }) => {
  try {
    if (!newName?.trim()) {
      return { success: false, error: 'Empty name' };
    }
    const cleanName = newName.trim();
    if (cleanName === path.basename(oldPath)) {
      return { success: false, error: 'Same name' };
    }
    const dir = path.dirname(oldPath);
    const newPath = path.join(dir, cleanName);
    if (fsSync.existsSync(newPath)) {
      return { success: false, error: 'Name already exists' };
    }
    await fs.rename(oldPath, newPath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => { 
  if (process.platform !== 'darwin') app.quit(); 
});

app.on('activate', () => { 
  if (BrowserWindow.getAllWindows().length === 0) createWindow(); 
});