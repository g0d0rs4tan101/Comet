(function() {
  'use strict';
  
  let currentPath = '';
  let systemPaths = {};
  let recentPaths = new Set();
  let navigationHistory = [];
  let historyIndex = -1;
  let selectedItems = new Set();
  let apiReady = false;
  let pendingRename = null;
  
  function waitForAPI() {
    if (window.electronAPI && !apiReady) {
      apiReady = true;
      console.log('Renderer: electronAPI ready');
      initializeApp();
    } else if (!apiReady) {
      setTimeout(waitForAPI, 100);
    }
  }
  
  waitForAPI();
  
  async function initializeApp() {
    const api = window.electronAPI;
    
    try {
      systemPaths = await api.getSystemPaths();
      console.log('System paths loaded:', systemPaths);
    } catch (error) {
      console.error('Failed to get system paths:', error);
      systemPaths = { downloads: 'C:\\Users\\Downloads' };
    }
    
    setupQuickAccess();
    setupModals();
    setupNavigation();
    setupContextMenu();
    setupEventListeners();
    
    api.onInitPaths((paths) => {
      systemPaths = { ...systemPaths, ...paths };
      setupQuickAccess();
    });
    if (systemPaths.downloads) {
      loadDirectory(api, systemPaths.downloads);
    }
  }
  
  function setupNavigation() {
    document.getElementById('back-btn').addEventListener('click', goBack);
    document.getElementById('forward-btn').addEventListener('click', goForward);
    document.getElementById('home-btn').addEventListener('click', () => 
      loadDirectory(window.electronAPI, systemPaths.downloads)
    );
    document.getElementById('refresh-btn').addEventListener('click', () => 
      loadDirectory(window.electronAPI, currentPath)
    );
    document.getElementById('delete-selected-btn').addEventListener('click', deleteSelected);
  }
  
  function setupEventListeners() {
    const fileList = document.getElementById('file-list');
    const sidebar = document.getElementById('sidebar');
    
    fileList.addEventListener('mousedown', handleMouseDown);
    fileList.addEventListener('contextmenu', handleContextMenu);
    fileList.addEventListener('dblclick', handleDoubleClick);
    
    sidebar.addEventListener('dblclick', handleSidebarNavigation);
    
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#file-list') && !e.target.closest('#context-menu') && !e.target.closest('#sidebar')) {
        clearSelection();
        hideContextMenu();
      }
    });
    
    document.addEventListener('keydown', handleKeyPress);
  }
  
  function setupModals() {
    document.getElementById('create-folder-btn').addEventListener('click', () => {
      document.getElementById('folder-modal').style.display = 'flex';
      document.getElementById('folder-name').focus();
    });
    document.getElementById('cancel-folder').addEventListener('click', closeFolderModal);
    document.getElementById('confirm-folder').addEventListener('click', confirmFolderModal);
    document.getElementById('create-file-btn').addEventListener('click', () => {
      document.getElementById('file-modal').style.display = 'flex';
      document.getElementById('file-name').focus();
    });
    document.getElementById('cancel-file').addEventListener('click', closeFileModal);
    document.getElementById('confirm-file').addEventListener('click', confirmFileModal);
    document.getElementById('cancel-rename').addEventListener('click', closeRenameModal);
    document.getElementById('confirm-rename').addEventListener('click', confirmRenameModal);
    ['folder-name', 'file-name', 'rename-input'].forEach(id => {
      const input = document.getElementById(id);
      if (input) {
        input.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            if (id === 'folder-name') confirmFolderModal();
            if (id === 'file-name') confirmFileModal();
            if (id === 'rename-input') confirmRenameModal();
          }
        });
      }
    });
  }
  
  function closeFolderModal() {
    document.getElementById('folder-modal').style.display = 'none';
    document.getElementById('folder-name').value = '';
  }
  
  async function confirmFolderModal() {
    const folderName = document.getElementById('folder-name').value.trim();
    if (folderName && currentPath) {
      try {
        const result = await window.electronAPI.createFolder(currentPath, folderName);
        if (result.success) {
          loadDirectory(window.electronAPI, currentPath);
        } else {
          alert('Error: ' + result.error);
        }
      } catch (error) {
        alert('Error: ' + error.message);
      }
    }
    closeFolderModal();
  }
  
  function closeFileModal() {
    document.getElementById('file-modal').style.display = 'none';
    document.getElementById('file-name').value = '';
  }
  
  async function confirmFileModal() {
    const fileName = document.getElementById('file-name').value.trim();
    if (fileName && currentPath) {
      try {
        const result = await window.electronAPI.createFile(currentPath, fileName);
        if (result.success) {
          loadDirectory(window.electronAPI, currentPath);
        } else {
          alert('Error: ' + result.error);
        }
      } catch (error) {
        alert('Error: ' + error.message);
      }
    }
    closeFileModal();
  }
  
  function closeRenameModal() {
    document.getElementById('rename-modal').style.display = 'none';
    document.getElementById('rename-input').value = '';
    pendingRename = null;
  }
  
  async function confirmRenameModal() {
    const newName = document.getElementById('rename-input').value.trim();
    if (pendingRename && newName && newName !== pendingRename.name) {
      try {
        const result = await window.electronAPI.renameItem(pendingRename.path, newName);
        if (result.success) {
          loadDirectory(window.electronAPI, currentPath);
        } else {
          alert('Error: ' + result.error);
        }
      } catch (error) {
        alert('Error: ' + error.message);
      }
    }
    closeRenameModal();
  }
  
  function setupQuickAccess() {
    const quickAccess = document.getElementById('quick-access');
    if (!quickAccess) return;
    
    const items = [
      { name: '📥 Downloads', path: systemPaths.downloads },
      { name: '🖥️ Desktop', path: systemPaths.desktop },
      { name: '📄 Documents', path: systemPaths.documents },
      { name: '🏠 Home', path: systemPaths.home },
      { name: '💻 C:\\', path: systemPaths.driveC }
    ].filter(item => item.path);
    
    quickAccess.innerHTML = items.map(item => 
      `<li data-path="${item.path.replace(/"/g, '&quot;')}">${item.name}</li>`
    ).join('');
    
    setupRecentLocations();
  }
  
  function setupRecentLocations() {
    const recentList = document.getElementById('recent-locations');
    if (!recentList) return;
    
    const recentArray = Array.from(recentPaths).slice(-5).reverse();
    recentList.innerHTML = recentArray.map(path => {
      const name = path.split('\\').pop() || path;
      return `<li data-path="${path.replace(/"/g, '&quot;')}">${name}</li>`;
    }).join('');
  }
  
  function addToRecent(path) {
    recentPaths.add(path);
    if (recentPaths.size > 10) {
      recentPaths.delete(recentPaths.values().next().value);
    }
    setupRecentLocations();
  }
  
  function handleSidebarNavigation(e) {
    const li = e.target.closest('#sidebar li');
    if (li && li.dataset.path) {
      e.preventDefault();
      e.stopPropagation();
      loadDirectory(window.electronAPI, li.dataset.path);
    }
  }
  
  function addToHistory(path) {
    navigationHistory = navigationHistory.slice(0, historyIndex + 1);
    navigationHistory.push(path);
    historyIndex = navigationHistory.length - 1;
    updateNavigationButtons();
  }
  
  function goBack() {
    if (historyIndex > 0) {
      historyIndex--;
      loadDirectory(window.electronAPI, navigationHistory[historyIndex]);
    }
  }
  
  function goForward() {
    if (historyIndex < navigationHistory.length - 1) {
      historyIndex++;
      loadDirectory(window.electronAPI, navigationHistory[historyIndex]);
    }
  }
  
  function updateNavigationButtons() {
    const backBtn = document.getElementById('back-btn');
    const forwardBtn = document.getElementById('forward-btn');
    const deleteBtn = document.getElementById('delete-selected-btn');
    
    if (backBtn) backBtn.disabled = historyIndex <= 0;
    if (forwardBtn) forwardBtn.disabled = historyIndex >= navigationHistory.length - 1;
    if (deleteBtn) deleteBtn.disabled = selectedItems.size === 0;
  }
  
  async function loadDirectory(api, dirPath) {
    try {
      currentPath = dirPath;
      document.getElementById('current-path').textContent = dirPath;
      addToHistory(dirPath);
      addToRecent(dirPath);
      
      const fileList = document.getElementById('file-list');
      fileList.innerHTML = '<li style="color: #888; text-align: center; grid-column: 1;">Loading...</li>';
      
      const result = await api.getDirectoryContents(dirPath);
      
      if (result.error) {
        fileList.innerHTML = `<li style="color: #ff6b6b;">Error: ${result.error}</li>`;
        return;
      }
      
      if (!result || result.length === 0) {
        fileList.innerHTML = '<li style="color: #888;">This folder is empty</li>';
        updateNavigationButtons();
        return;
      }
      
      fileList.innerHTML = result.map(item => `
        <li class="${item.isDirectory ? 'folder' : 'file'}" 
            data-path="${item.path}" 
            data-name="${item.name.replace(/"/g, '&quot;')}">
          <div class="item-info">
            <span class="item-icon">${item.isDirectory ? '📁' : '📄'}</span>
            <div class="item-details">
              <div class="item-name">${item.name}</div>
              <div class="item-meta">
                <span class="item-size">${formatBytes(item.size)}</span>
                <span class="item-time">${item.modified}</span>
              </div>
            </div>
          </div>
        </li>
      `).join('');
      
      clearSelection();
      updateNavigationButtons();
    } catch (error) {
      console.error('Load error:', error);
      document.getElementById('file-list').innerHTML = `<li style="color: #ff6b6b;">Error: ${error.message}</li>`;
    }
  }
  
  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + sizes[i];
  }
  
  function handleDoubleClick(e) {
    const li = e.target.closest('li');
    if (li && !e.target.closest('button')) {
      e.stopPropagation();
      const path = li.dataset.path;
      const isDirectory = li.classList.contains('folder');
      if (isDirectory) {
        loadDirectory(window.electronAPI, path);
      } else {
        openItem(window.electronAPI, path);
      }
    }
  }
  
  function handleMouseDown(e) {
    if (e.button !== 0) return;
    
    const li = e.target.closest('li');
    if (!li) {
      clearSelection();
      return;
    }
    
    e.stopPropagation();
    const path = li.dataset.path;
    
    if (e.ctrlKey || e.metaKey) {
      toggleSelection(li);
    } else if (e.shiftKey && selectedItems.size > 0) {
      selectRange(li);
    } else {
      clearSelection();
      addSelection(li);
    }
  }
  
  function toggleSelection(li) {
    const path = li.dataset.path;
    if (selectedItems.has(path)) {
      selectedItems.delete(path);
      li.classList.remove('selected');
    } else {
      selectedItems.add(path);
      li.classList.add('selected');
    }
    updateNavigationButtons();
  }
  
  function addSelection(li) {
    const path = li.dataset.path;
    if (!selectedItems.has(path)) {
      selectedItems.add(path);
      li.classList.add('selected');
      updateNavigationButtons();
    }
  }
  
  function clearSelection() {
    selectedItems.clear();
    document.querySelectorAll('#file-list li').forEach(li => li.classList.remove('selected'));
    updateNavigationButtons();
  }
  
  function selectRange(li) {
    clearSelection();
    addSelection(li);
  }
  
  async function deleteSelected() {
    if (selectedItems.size === 0) return;
    
    const paths = Array.from(selectedItems);
    if (confirm(`Delete ${paths.length} item(s)? This cannot be undone.`)) {
      try {
        const result = await window.electronAPI.bulkDelete(paths);
        if (result.success) {
          clearSelection();
          loadDirectory(window.electronAPI, currentPath);
        } else {
          alert('Error: ' + (result.error || 'Unknown error'));
        }
      } catch (error) {
        alert('Error: ' + error.message);
      }
    }
  }
  
  function setupContextMenu() {
    document.getElementById('ctx-open').addEventListener('click', () => {
      const selected = document.querySelector('#file-list li.selected');
      if (selected) {
        const path = selected.dataset.path;
        const isDirectory = selected.classList.contains('folder');
        if (isDirectory) {
          loadDirectory(window.electronAPI, path);
        } else {
          openItem(window.electronAPI, path);
        }
      }
      hideContextMenu();
    });
    
    document.getElementById('ctx-rename').addEventListener('click', () => {
      const selected = document.querySelector('#file-list li.selected');
      if (selected) {
        pendingRename = { path: selected.dataset.path, name: selected.dataset.name };
        document.getElementById('rename-input').value = pendingRename.name;
        document.getElementById('rename-modal').style.display = 'flex';
        document.getElementById('rename-input').focus();
      }
      hideContextMenu();
    });
    
    document.getElementById('ctx-delete').addEventListener('click', () => {
      deleteSelected();
      hideContextMenu();
    });
    
    document.getElementById('ctx-select-all').addEventListener('click', () => {
      clearSelection();
      document.querySelectorAll('#file-list li').forEach(li => {
        const path = li.dataset.path;
        selectedItems.add(path);
        li.classList.add('selected');
      });
      updateNavigationButtons();
      hideContextMenu();
    });
  }
  
  function handleContextMenu(e) {
    e.preventDefault();
    const li = e.target.closest('li');
    const menu = document.getElementById('context-menu');
    
    if (li) {
      clearSelection();
      addSelection(li);
      menu.style.display = 'block';
      menu.style.left = e.pageX + 'px';
      menu.style.top = e.pageY + 'px';
    }
    
    document.addEventListener('click', hideContextMenu, { once: true });
  }
  
  function hideContextMenu() {
    document.getElementById('context-menu').style.display = 'none';
  }
  
  function handleKeyPress(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      clearSelection();
      document.querySelectorAll('#file-list li').forEach(li => {
        const path = li.dataset.path;
        selectedItems.add(path);
        li.classList.add('selected');
      });
      updateNavigationButtons();
    }
  }
  
  async function openItem(api, path) {
    try {
      const result = await api.openItem(path);
      if (!result.success && !result.isDirectory) {
        alert('Error opening: ' + (result.error || 'Unknown error'));
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  }
  
  window.loadDirectory = loadDirectory;
})();