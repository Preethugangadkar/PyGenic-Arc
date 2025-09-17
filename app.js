// Seed data
const seedTasks = [
  { id: 't1', title: 'Design hero section', assignees: [1,2], priority: 'high', tags: ['design', 'urgent'], column: 'todo', comments: 4, attachments: 2, mentions: 1 },
  { id: 't2', title: 'Implement auth flow', assignees: [3], priority: 'med', tags: ['feature'], column: 'inprogress', comments: 2, attachments: 1, mentions: 0 },
  { id: 't3', title: 'Fix mobile nav bug', assignees: [4], priority: 'high', tags: ['bug', 'urgent'], column: 'inprogress', comments: 1, attachments: 0, mentions: 2 },
  { id: 't4', title: 'Write API docs', assignees: [2], priority: 'low', tags: ['feature'], column: 'review', comments: 3, attachments: 1, mentions: 1 },
  { id: 't5', title: 'QA payment integration', assignees: [1,4], priority: 'med', tags: ['bug'], column: 'todo', comments: 0, attachments: 3, mentions: 0 },
  { id: 't6', title: 'Refactor Kanban store', assignees: [3], priority: 'low', tags: ['feature'], column: 'review', comments: 1, attachments: 0, mentions: 0 },
  { id: 't7', title: 'Deploy staging', assignees: [2], priority: 'med', tags: ['urgent'], column: 'done', comments: 2, attachments: 0, mentions: 0 },
  { id: 't8', title: 'Content audit', assignees: [4], priority: 'low', tags: ['design'], column: 'done', comments: 1, attachments: 0, mentions: 0 },
];

const avatars = {
  1: 'https://i.pravatar.cc/100?img=1',
  2: 'https://i.pravatar.cc/100?img=2',
  3: 'https://i.pravatar.cc/100?img=3',
  4: 'https://i.pravatar.cc/100?img=4',
};

const STORAGE_KEY = 'taskflow_tasks_v1';
const state = {
  tasks: [],
  filters: { tags: new Set(), users: new Set(), label: 'all' },
  modalTargetColumn: null,
  editingId: null,
  wipLimits: { todo: 9, inprogress: 5, review: 4, done: 0 },
  theme: localStorage.getItem('taskflow_theme') || 'light',
  view: 'board', // board, timeline, analytics
  timers: {}, // taskId -> { start: timestamp, elapsed: ms }
  notifications: [],
  isOnline: navigator.onLine,
};

function loadState(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        state.tasks = parsed;
        return;
      }
    }
  } catch {}
  state.tasks = [...seedTasks];
  // Apply theme on load
  document.documentElement.setAttribute('data-theme', state.theme);
}

function saveState(){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks)); } catch {}
}

function qs(sel, el=document){ return el.querySelector(sel); }
function qsa(sel, el=document){ return Array.from(el.querySelectorAll(sel)); }

function renderBoard(){
  const zones = {
    todo: qs('[data-dropzone="todo"]'),
    inprogress: qs('[data-dropzone="inprogress"]'),
    review: qs('[data-dropzone="review"]'),
    done: qs('[data-dropzone="done"]'),
  };
  Object.values(zones).forEach(z => z.innerHTML = '');

  const searchTerm = (qs('#searchInput')?.value || '').toLowerCase();
  const quick = qs('#quickFilter')?.value || 'all';
  const labelFilter = qs('#labelFilter')?.value || 'all';
  const filtered = state.tasks.filter(t => {
    const tagOk = state.filters.tags.size === 0 || t.tags.some(tag => state.filters.tags.has(tag));
    const userOk = state.filters.users.size === 0 || t.assignees.some(u => state.filters.users.has(String(u)));
    const textOk = !searchTerm || t.title.toLowerCase().includes(searchTerm);
    const quickOk = quick === 'all' ||
      (quick === 'high' && t.priority === 'high') ||
      (quick === 'mine' && t.assignees.includes(1)); // demo: user 1 is "me"
    const labelOk = labelFilter === 'all' || (t.tags || []).includes(labelFilter);
    return tagOk && userOk && textOk && quickOk && labelOk;
  });

  for (const task of filtered){
    const card = document.createElement('div');
    card.className = 'card';
    card.draggable = true;
    card.dataset.id = task.id;
    const labelsHtml = (task.tags || []).map(lbl => `<span class="label-pill ${lbl}">${lbl}</span>`).join('');
    const dueHtml = task.dueDate ? `<span class=\"pill\"><i class=\"ph ph-calendar\"></i>${task.dueDate}</span>` : '';
    card.innerHTML = `
      <div class="card-header">
        <div class="card-title">${task.title}</div>
        <span class="priority ${task.priority}"></span>
      </div>
      <div class="labels">${labelsHtml}</div>
      <div class="card-footer">
        <span class="card-meta">
          <span class="pill"><i class="ph ph-chat-circle"></i>${task.comments}</span>
          <span class="pill"><i class="ph ph-paperclip"></i>${task.attachments}</span>
          ${dueHtml}
        </span>
        <span class="assignees">${task.assignees.map(id => `<img src="${avatars[id]}" alt="A${id}">`).join('')}</span>
      </div>
    `;
    card.addEventListener('click', () => openModal(task.column, task.id));
    zones[task.column].appendChild(card);
  }

  updateCounts();
  initDnD();
  updateWipBadges();
}

function updateCounts(){
  const counts = { todo:0, inprogress:0, review:0, done:0 };
  for (const t of state.tasks){ counts[t.column]++; }
  qs('#count-todo').textContent = counts.todo;
  qs('#count-inprogress').textContent = counts.inprogress;
  qs('#count-review').textContent = counts.review;
  qs('#count-done').textContent = counts.done;
}

function updateWipBadges(){
  const counts = { todo:0, inprogress:0, review:0, done:0 };
  for (const t of state.tasks){ counts[t.column]++; }
  ['todo','inprogress','review','done'].forEach(col => {
    const limit = state.wipLimits[col] || 0;
    const el = qs(`[data-wip="${col}"]`);
    if (!el) return;
    el.textContent = limit > 0 ? `${counts[col]}/${limit}` : `${counts[col]}`;
    el.style.background = counts[col] > limit && limit > 0 ? '#fee2e2' : '#f3f4f6';
    el.style.color = counts[col] > limit && limit > 0 ? '#7f1d1d' : '#6b7280';
  });
}

function initFilters(){
  const tagChips = qsa('.tag-chips .chip');
  const assigneeChips = qsa('.assignee-chips .chip');
  if (tagChips.length === 0 && assigneeChips.length === 0) return; // not present in light layout
  tagChips.forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (btn.classList.toggle('active')) state.filters.tags.add(tag); else state.filters.tags.delete(tag);
      renderBoard();
    });
  });
  assigneeChips.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const userId = String(idx+1);
      if (btn.classList.toggle('active')) state.filters.users.add(userId); else state.filters.users.delete(userId);
      renderBoard();
    });
  });
}

function initSidebarToggle(){
  const btn = qs('#sidebarToggle');
  const sidebar = qs('.sidebar');
  btn.addEventListener('click', () => sidebar.classList.toggle('open'));
}

function initDnD(){
  const cards = qsa('.card');
  const zones = qsa('[data-dropzone]');

  cards.forEach(card => {
    card.addEventListener('dragstart', (e) => {
      card.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
  });

  zones.forEach(zone => {
    zone.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      const task = state.tasks.find(t => t.id === id);
      if (!task) return;
      const col = zone.dataset.dropzone;
      const limit = state.wipLimits[col] || 0;
      if (limit > 0) {
        const current = state.tasks.filter(t => t.column === col).length;
        if (current >= limit) { alert('WIP limit reached for ' + col); return; }
      }
      task.column = col;
      saveState();
      renderBoard();
    });
  });
}

function initAddTask(){
  qsa('[data-add]').forEach(btn => {
    btn.addEventListener('click', () => openModal(btn.getAttribute('data-add')));
  });

  const modal = qs('#taskModal');
  const close = () => { modal.classList.remove('open'); state.modalTargetColumn = null; state.editingId = null; qs('#taskTitle').value = ''; qs('#taskLabels').value=''; qs('#taskDue').value=''; qs('#modalDelete').style.display='none'; qs('#modalSave').innerHTML = '<i class="ph ph-check"></i>Create'; };
  qs('#modalClose').addEventListener('click', close);
  qs('#modalCancel').addEventListener('click', close);
  qs('#modalSave').addEventListener('click', () => {
    const titleEl = qs('#taskTitle');
    const priorityEl = qs('#taskPriority');
    const dueEl = qs('#taskDue');
    const labelsEl = qs('#taskLabels');
    const sprintEl = qs('#taskSprint');
    const pointsEl = qs('#taskPoints');
    const title = titleEl.value.trim();
    if (!title) return;
    const tags = (labelsEl.value || '').split(',').map(s=>s.trim()).filter(Boolean);
    if (state.editingId){
      const task = state.tasks.find(t => t.id === state.editingId);
      if (!task) return;
      task.title = title;
      task.priority = priorityEl.value || 'med';
      task.tags = tags;
      task.dueDate = dueEl.value || '';
      task.sprint = sprintEl.value || '';
      task.storyPoints = parseInt(pointsEl.value) || 0;
      task.updatedAt = new Date().toISOString();
    } else {
      if (!state.modalTargetColumn) return;
      const col = state.modalTargetColumn;
      const limit = state.wipLimits[col] || 0;
      if (limit > 0) {
        const current = state.tasks.filter(t => t.column === col).length;
        if (current >= limit) { 
          showToast('WIP limit reached for ' + col, 'error');
          return; 
        }
      }
      const newTask = createEnhancedTask({
        title,
        priority: priorityEl.value || 'med',
        tags,
        column: col,
        dueDate: dueEl.value || '',
        sprint: sprintEl.value || '',
        storyPoints: parseInt(pointsEl.value) || 0
      });
      state.tasks.push(newTask);
    }
    saveState();
    close();
    renderBoard();
    showToast(state.editingId ? 'Task updated' : 'Task created', 'success');
  });

  qs('#modalDelete').addEventListener('click', () => {
    if (!state.editingId) return;
    state.tasks = state.tasks.filter(t => t.id !== state.editingId);
    saveState();
    close();
    renderBoard();
  });
}

function openModal(column, taskId){
  state.modalTargetColumn = column || null;
  const modal = qs('#taskModal');
  modal.classList.add('open');
  if (taskId){
    state.editingId = taskId;
    const t = state.tasks.find(x => x.id === taskId);
    if (t){
      qs('#taskTitle').value = t.title || '';
      qs('#taskPriority').value = t.priority || 'med';
      qs('#taskLabels').value = (t.tags || []).join(', ');
      qs('#taskDue').value = t.dueDate || '';
      qs('#modalDelete').style.display='inline-flex';
      qs('#modalSave').innerHTML = '<i class="ph ph-check"></i>Save';
    }
  }
  setTimeout(() => qs('#taskTitle').focus(), 0);
}

function initCharts(){
  const ctx1 = qs('#chartCompleted');
  const ctx2 = qs('#chartAvgTime');
  const ctx3 = qs('#chartProductivity');
  if (!ctx1 && !ctx2 && !ctx3) return; // charts removed in board view

  const grid = { color: 'rgba(186, 198, 233, 0.08)' };
  const ticks = { color: 'rgba(230, 236, 255, 0.7)' };
  const border = { color: 'rgba(110, 168, 254, 0.35)' };

  new Chart(ctx1, {
    type: 'line',
    data: {
      labels: Array.from({length:12}, (_,i)=>`W${i+1}`),
      datasets: [{
        label: 'Completed',
        data: [8,12,10,14,9,15,18,16,20,22,19,24],
        borderColor: '#6ea8fe',
        backgroundColor: 'rgba(110,168,254,0.2)',
        fill: true,
        tension: 0.35,
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: { grid }, y: { grid, ticks } },
    }
  });

  new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
      datasets: [{
        label: 'Avg days',
        data: [2.8,2.2,2.6,2.1,2.4,3.0,2.7],
        backgroundColor: '#8a9eff',
        borderRadius: 6,
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: { grid: { display: false }, ticks }, y: { grid, ticks } },
    }
  });

  new Chart(ctx3, {
    type: 'line',
    data: {
      labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
      datasets: [{
        label: 'Velocity',
        data: [40,42,45,44,48,52,55,54,56,58,60,63],
        borderColor: '#46d39a',
        backgroundColor: 'rgba(70,211,154,0.2)',
        fill: true,
        tension: 0.35,
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { x: { grid }, y: { grid, ticks } },
    }
  });
}

function initWeeklySummary(){
  const list = qs('#weeklySummary');
  if (!list) return;
  const items = [
    { label: 'New tasks created', value: 56 },
    { label: 'Tasks completed', value: 44 },
    { label: 'Avg. cycle time', value: '2.4 days' },
    { label: 'On-time completion', value: '87%' },
  ];
  list.innerHTML = items.map(i => `<li><span>${i.label}</span><strong>${i.value}</strong></li>`).join('');
}

// Advanced Features
function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('taskflow_theme', state.theme);
  showToast('Theme switched to ' + state.theme, 'success');
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 100);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => document.body.removeChild(toast), 300);
  }, 3000);
}

function toggleTimer(taskId) {
  if (state.timers[taskId]) {
    if (state.timers[taskId].running) {
      // Stop timer
      state.timers[taskId].elapsed += Date.now() - state.timers[taskId].start;
      state.timers[taskId].running = false;
    } else {
      // Resume timer
      state.timers[taskId].start = Date.now();
      state.timers[taskId].running = true;
    }
  } else {
    // Start new timer
    state.timers[taskId] = {
      start: Date.now(),
      elapsed: 0,
      running: true
    };
  }
  renderBoard();
}

function updateTimers() {
  Object.keys(state.timers).forEach(taskId => {
    if (state.timers[taskId].running) {
      const timer = state.timers[taskId];
      const elapsed = timer.elapsed + (Date.now() - timer.start);
      const hours = Math.floor(elapsed / 3600000);
      const minutes = Math.floor((elapsed % 3600000) / 60000);
      const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
      
      const timerEl = document.querySelector(`[data-task-id="${taskId}"] .timer`);
      if (timerEl) {
        timerEl.innerHTML = `<i class="ph ph-clock"></i>${timeStr}`;
      }
    }
  });
}

function toggleSubtask(taskId, subtaskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task || !task.subtasks) return;
  
  const subtask = task.subtasks.find(st => st.id === subtaskId);
  if (subtask) {
    subtask.completed = !subtask.completed;
    saveState();
    renderBoard();
    showToast(`Subtask ${subtask.completed ? 'completed' : 'reopened'}`, 'success');
  }
}

function addSubtask(taskId, title) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  
  if (!task.subtasks) task.subtasks = [];
  const subtaskId = 'st' + Date.now().toString(36);
  task.subtasks.push({
    id: subtaskId,
    title: title.trim(),
    completed: false
  });
  saveState();
  renderBoard();
  showToast('Subtask added', 'success');
}

function simulateCollaboration() {
  // Simulate real-time updates
  setInterval(() => {
    if (Math.random() < 0.1) { // 10% chance every 5 seconds
      const randomTask = state.tasks[Math.floor(Math.random() * state.tasks.length)];
      if (randomTask) {
        showToast(`${randomTask.title} was updated by a team member`, 'success');
      }
    }
  }, 5000);
}

function initAdvancedFeatures() {
  // Theme toggle
  const themeBtn = qs('#themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
    themeBtn.innerHTML = state.theme === 'light' ? '<i class="ph ph-moon"></i>' : '<i class="ph ph-sun"></i>';
  }
  
  // View toggle
  const viewBtn = qs('#viewToggle');
  if (viewBtn) {
    viewBtn.addEventListener('click', () => {
      state.view = state.view === 'board' ? 'timeline' : 'board';
      showToast(`Switched to ${state.view} view`, 'success');
    });
  }
  
  // Navigation
  initNavigation();
  
  // Timer updates
  setInterval(updateTimers, 1000);
  
  // Simulate collaboration
  simulateCollaboration();
  
  // Online/offline detection
  window.addEventListener('online', () => {
    state.isOnline = true;
    showToast('Back online', 'success');
  });
  
  window.addEventListener('offline', () => {
    state.isOnline = false;
    showToast('Gone offline', 'error');
  });
}

function initNavigation() {
  const navItems = qsa('.nav-item');
  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const view = item.dataset.view;
      switchView(view);
      
      // Update active nav item
      navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');
    });
  });
}

function switchView(viewName) {
  // Hide all views
  qsa('.view-content').forEach(view => {
    view.style.display = 'none';
    view.classList.remove('active');
  });
  
  // Show selected view
  const targetView = qs(`#${viewName}-view`);
  if (targetView) {
    targetView.style.display = 'block';
    targetView.classList.add('active');
    
    // Load view-specific data
    if (viewName === 'reports') {
      loadReportsData();
    } else if (viewName === 'dashboard') {
      loadDashboardData();
    } else if (viewName === 'settings') {
      loadSettingsData();
    }
  }
}

function loadReportsData() {
  // Calculate metrics
  const completed = state.tasks.filter(t => t.column === 'done').length;
  const total = state.tasks.length;
  const active = state.tasks.filter(t => ['todo', 'inprogress', 'review'].includes(t.column)).length;
  
  // Update metric cards
  qs('#totalCompleted').textContent = completed;
  qs('#avgCycleTime').textContent = '2.4d';
  qs('#velocity').textContent = state.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
  qs('#teamEfficiency').textContent = '87%';
  
  // Update change indicators
  qs('#completedChange').textContent = '+12%';
  qs('#completedChange').className = 'metric-change positive';
  qs('#cycleTimeChange').textContent = '-8%';
  qs('#cycleTimeChange').className = 'metric-change positive';
  qs('#velocityChange').textContent = '+15%';
  qs('#velocityChange').className = 'metric-change positive';
  qs('#efficiencyChange').textContent = '+5%';
  qs('#efficiencyChange').className = 'metric-change positive';
  
  // Initialize charts
  initReportsCharts();
  
  // Load team performance
  loadTeamPerformance();
  
  // Load sprint analysis
  loadSprintAnalysis();
}

function initReportsCharts() {
  const grid = { color: 'rgba(186, 198, 233, 0.08)' };
  const ticks = { color: 'rgba(230, 236, 255, 0.7)' };
  
  // Burndown Chart
  const burndownCtx = qs('#burndownChart');
  if (burndownCtx) {
    new Chart(burndownCtx, {
      type: 'line',
      data: {
        labels: ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'],
        datasets: [{
          label: 'Ideal',
          data: [100, 85, 70, 55, 40, 25, 10],
          borderColor: '#e5e7eb',
          backgroundColor: 'transparent',
          borderDash: [5, 5],
          tension: 0
        }, {
          label: 'Actual',
          data: [100, 90, 75, 65, 50, 35, 20],
          borderColor: '#2f6fed',
          backgroundColor: 'rgba(47, 111, 237, 0.1)',
          fill: true,
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { x: { grid }, y: { grid, ticks } }
      }
    });
  }
  
  // Velocity Chart
  const velocityCtx = qs('#velocityChart');
  if (velocityCtx) {
    new Chart(velocityCtx, {
      type: 'bar',
      data: {
        labels: ['Sprint 1', 'Sprint 2', 'Sprint 3', 'Sprint 4', 'Sprint 5'],
        datasets: [{
          label: 'Story Points',
          data: [45, 52, 48, 61, 55],
          backgroundColor: '#2f6fed',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false }, ticks }, y: { grid, ticks } }
      }
    });
  }
  
  // Cumulative Flow
  const cumulativeCtx = qs('#cumulativeFlowChart');
  if (cumulativeCtx) {
    new Chart(cumulativeCtx, {
      type: 'line',
      data: {
        labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
        datasets: [{
          label: 'To Do',
          data: [20, 25, 30, 35],
          borderColor: '#6b7280',
          backgroundColor: 'rgba(107, 114, 128, 0.1)',
          fill: true
        }, {
          label: 'In Progress',
          data: [15, 18, 22, 25],
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true
        }, {
          label: 'Done',
          data: [10, 20, 35, 50],
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          fill: true
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { position: 'top' } },
        scales: { x: { grid }, y: { grid, ticks } }
      }
    });
  }
  
  // Lead Time Distribution
  const leadTimeCtx = qs('#leadTimeChart');
  if (leadTimeCtx) {
    new Chart(leadTimeCtx, {
      type: 'bar',
      data: {
        labels: ['1-2 days', '3-5 days', '6-10 days', '11-20 days', '20+ days'],
        datasets: [{
          label: 'Tasks',
          data: [12, 25, 18, 8, 3],
          backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#6b7280'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false }, ticks }, y: { grid, ticks } }
      }
    });
  }
}

function loadTeamPerformance() {
  const container = qs('#teamPerformance');
  if (!container) return;
  
  const teamData = [
    { name: 'Amy Chen', completed: 15, points: 45, efficiency: 92 },
    { name: 'Dan Wilson', completed: 12, points: 38, efficiency: 88 },
    { name: 'Lee Martinez', completed: 18, points: 52, efficiency: 95 },
    { name: 'Zoe Kim', completed: 14, points: 41, efficiency: 89 }
  ];
  
  container.innerHTML = teamData.map(member => `
    <div class="performance-item">
      <div class="name">${member.name}</div>
      <div class="stats">${member.completed} tasks • ${member.points} SP • ${member.efficiency}%</div>
    </div>
  `).join('');
}

function loadSprintAnalysis() {
  const container = qs('#sprintAnalysis');
  if (!container) return;
  
  const sprintData = [
    { name: 'Sprint 1', planned: 50, completed: 45, efficiency: 90 },
    { name: 'Sprint 2', planned: 55, completed: 52, efficiency: 95 },
    { name: 'Sprint 3', planned: 48, completed: 48, efficiency: 100 }
  ];
  
  container.innerHTML = sprintData.map(sprint => `
    <div class="performance-item">
      <div class="name">${sprint.name}</div>
      <div class="stats">${sprint.completed}/${sprint.planned} SP • ${sprint.efficiency}% efficiency</div>
    </div>
  `).join('');
}

function loadDashboardData() {
  const total = state.tasks.length;
  const active = state.tasks.filter(t => ['todo', 'inprogress', 'review'].includes(t.column)).length;
  const completedToday = state.tasks.filter(t => {
    if (t.column !== 'done') return false;
    const today = new Date().toDateString();
    const taskDate = new Date(t.updatedAt || t.createdAt).toDateString();
    return taskDate === today;
  }).length;
  
  qs('#dashboardTotalTasks').textContent = total;
  qs('#dashboardActiveTasks').textContent = active;
  qs('#dashboardCompletedToday').textContent = completedToday;
  
  // Load recent activity
  loadRecentActivity();
}

function loadRecentActivity() {
  const container = qs('#recentActivity');
  if (!container) return;
  
  const activities = [
    { icon: 'ph-plus', text: 'New task "Fix login bug" created', time: '2 minutes ago' },
    { icon: 'ph-check', text: 'Task "Update documentation" completed', time: '15 minutes ago' },
    { icon: 'ph-arrow-right', text: 'Task "Design mockups" moved to Review', time: '1 hour ago' },
    { icon: 'ph-user-plus', text: 'Amy assigned to "API integration"', time: '2 hours ago' },
    { icon: 'ph-clock', text: 'Timer started on "Database optimization"', time: '3 hours ago' }
  ];
  
  container.innerHTML = activities.map(activity => `
    <div class="activity-item">
      <div class="icon"><i class="ph ${activity.icon}"></i></div>
      <div class="content">
        <div class="text">${activity.text}</div>
        <div class="time">${activity.time}</div>
      </div>
    </div>
  `).join('');
}

function loadSettingsData() {
  // Load WIP limits
  qs('#wipTodo').value = state.wipLimits.todo;
  qs('#wipInProgress').value = state.wipLimits.inprogress;
  qs('#wipReview').value = state.wipLimits.review;
  
  // Load theme preference
  qs('#defaultTheme').value = state.theme;
  
  // Add event listeners
  qsa('#settings-view input, #settings-view select').forEach(input => {
    input.addEventListener('change', () => {
      if (input.id.startsWith('wip')) {
        const column = input.id.replace('wip', '').toLowerCase();
        state.wipLimits[column] = parseInt(input.value);
        saveState();
        updateWipBadges();
        showToast('WIP limits updated', 'success');
      } else if (input.id === 'defaultTheme') {
        state.theme = input.value;
        document.documentElement.setAttribute('data-theme', state.theme);
        localStorage.setItem('taskflow_theme', state.theme);
        showToast('Theme preference saved', 'success');
      }
    });
  });
}

// Enhanced task creation with new fields
function createEnhancedTask(formData) {
  const id = 't' + Date.now().toString(36);
  const newTask = {
    id,
    title: formData.title,
    assignees: [],
    priority: formData.priority || 'med',
    tags: formData.tags || [],
    column: formData.column,
    comments: 0,
    attachments: 0,
    mentions: 0,
    dueDate: formData.dueDate || '',
    sprint: formData.sprint || '',
    storyPoints: parseInt(formData.storyPoints) || 0,
    subtasks: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  return newTask;
}

window.addEventListener('DOMContentLoaded', () => {
  loadState();
  initSidebarToggle();
  initFilters();
  initAddTask();
  initAdvancedFeatures();
  renderBoard();
  initCharts();
  initWeeklySummary();
  const search = qs('#searchInput');
  const quick = qs('#quickFilter');
  const labelFilter = qs('#labelFilter');
  const exportBtn = qs('#exportBtn');
  const importInput = qs('#importInput');
  if (search) search.addEventListener('input', renderBoard);
  if (quick) quick.addEventListener('change', renderBoard);
  if (labelFilter) labelFilter.addEventListener('change', renderBoard);
  if (exportBtn) exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.tasks, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'taskflow-board.json'; a.click();
    URL.revokeObjectURL(url);
    showToast('Board exported successfully', 'success');
  });
  if (importInput) importInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { 
        const data = JSON.parse(reader.result); 
        if (Array.isArray(data)) { 
          state.tasks = data; 
          saveState(); 
          renderBoard(); 
          showToast('Board imported successfully', 'success');
        }
      } catch {
        showToast('Invalid file format', 'error');
      }
    };
    reader.readAsText(file);
  });

  // Enhanced keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if (e.key.toLowerCase() === 'n'){ openModal('todo'); e.preventDefault(); }
    if (e.key.toLowerCase() === 'f'){ const si = qs('#searchInput'); if (si){ si.focus(); si.select(); e.preventDefault(); } }
    if (e.key === 'Escape'){ const modal = qs('#taskModal'); if (modal.classList.contains('open')){ modal.classList.remove('open'); } }
    if (e.ctrlKey && e.key === 's'){ e.preventDefault(); showToast('Auto-saved', 'success'); }
    if (e.ctrlKey && e.key === 't'){ e.preventDefault(); toggleTheme(); }
  });
});


