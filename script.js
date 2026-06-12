/**
 * Taskflow — To-Do List Pro Core Script
 * Uses a state-driven reconciliation approach for smooth animations
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- State Configuration ---
  const state = {
    tasks: [],
    filter: 'all',
    theme: 'dark'
  };

  // --- DOM Elements ---
  const todoForm = document.getElementById('todo-form');
  const taskInput = document.getElementById('task-input');
  const taskList = document.getElementById('task-list');
  const themeToggle = document.getElementById('theme-toggle');
  const progressCounter = document.getElementById('progress-counter');
  const progressBarFill = document.getElementById('progress-bar-fill');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');
  const emptyState = document.getElementById('empty-state');

  // --- XSS Helper ---
  function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
      tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
      }[tag] || tag)
    );
  }

  // --- LocalStorage Integration ---
  function loadState() {
    try {
      const savedTasks = localStorage.getItem('taskflow_tasks');
      state.tasks = savedTasks ? JSON.parse(savedTasks) : [];
      
      const savedTheme = localStorage.getItem('taskflow_theme');
      if (savedTheme) {
        state.theme = savedTheme;
      } else {
        // Fallback to system preference
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        state.theme = prefersDark ? 'dark' : 'light';
      }
    } catch (e) {
      console.error('Error loading state from localStorage:', e);
      state.tasks = [];
      state.theme = 'dark';
    }
  }

  function saveState() {
    try {
      localStorage.setItem('taskflow_tasks', JSON.stringify(state.tasks));
      localStorage.setItem('taskflow_theme', state.theme);
    } catch (e) {
      console.error('Error saving state to localStorage:', e);
    }
  }

  // --- Theme Controller ---
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    saveState();
  }

  themeToggle.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
  });

  // --- Helper: Get Filtered Tasks ---
  function getFilteredTasks() {
    switch (state.filter) {
      case 'pending':
        return state.tasks.filter(t => !t.completed);
      case 'completed':
        return state.tasks.filter(t => t.completed);
      case 'all':
      default:
        return state.tasks;
    }
  }

  // --- DOM Reconciliation Render Engine ---
  function render() {
    const filteredTasks = getFilteredTasks();
    const existingNodeIds = Array.from(taskList.children).map(node => node.dataset.id);
    const targetIds = filteredTasks.map(t => t.id.toString());

    // 1. Update existing nodes or Add new ones
    filteredTasks.forEach((task, index) => {
      let li = taskList.querySelector(`[data-id="${task.id}"]`);
      
      if (!li) {
        // Create new item
        li = createTaskNode(task);
        li.classList.add('entering');
        
        // Insert at correct chronological index
        if (index < taskList.children.length) {
          taskList.insertBefore(li, taskList.children[index]);
        } else {
          taskList.appendChild(li);
        }
        
        // Trigger reflow to initialize entry transition
        li.offsetHeight;
        li.classList.remove('entering');
      } else {
        // Reconciliation updates
        const isCompleted = li.classList.contains('completed');
        if (task.completed !== isCompleted) {
          if (task.completed) {
            li.classList.add('completed');
          } else {
            li.classList.remove('completed');
          }
          const checkbox = li.querySelector('.checkbox-wrapper input');
          if (checkbox) checkbox.checked = task.completed;
        }

        const textSpan = li.querySelector('.task-text');
        if (textSpan && textSpan.textContent !== task.text && !li.classList.contains('editing')) {
          textSpan.textContent = task.text;
        }
      }
    });

    // 2. Animate out and remove deleted/filtered-out nodes
    Array.from(taskList.children).forEach(node => {
      const id = node.dataset.id;
      if (!targetIds.includes(id)) {
        if (!node.classList.contains('exiting')) {
          node.classList.add('exiting');
          node.addEventListener('animationend', () => {
            node.remove();
            checkEmptyState();
          });
        }
      }
    });

    // 3. Initialize dynamic SVG icons (Lucide)
    lucide.createIcons();

    // 4. Update Counters, Progress Bar & Empty State
    updateProgress();
    checkEmptyState();
  }

  // --- Create Single Task Item DOM Structure ---
  function createTaskNode(task) {
    const li = document.createElement('li');
    li.className = `task-item ${task.completed ? 'completed' : ''}`;
    li.dataset.id = task.id;

    li.innerHTML = `
      <div class="task-left">
        <label class="checkbox-wrapper">
          <input type="checkbox" ${task.completed ? 'checked' : ''}>
          <span class="custom-checkbox">
            <i data-lucide="check"></i>
          </span>
        </label>
        <span class="task-text">${escapeHTML(task.text)}</span>
      </div>
      <div class="task-actions">
        <button type="button" class="action-btn edit-btn-task" aria-label="Edit Task">
          <i data-lucide="edit-3"></i>
        </button>
        <button type="button" class="action-btn delete-btn-task" aria-label="Delete Task">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `;

    // Hook listeners immediately to the new item
    setupTaskEvents(li, task.id);

    return li;
  }

  // --- Individual Task Event Listeners ---
  function setupTaskEvents(li, taskId) {
    const checkbox = li.querySelector('.checkbox-wrapper input');
    const deleteBtn = li.querySelector('.delete-btn-task');
    const editBtn = li.querySelector('.edit-btn-task');
    const taskTextSpan = li.querySelector('.task-text');

    // Toggle Complete Status
    if (checkbox) {
      checkbox.addEventListener('change', () => {
        const task = state.tasks.find(t => t.id === taskId);
        if (task) {
          task.completed = checkbox.checked;
          saveState();
          render();
        }
      });
    }

    // Delete Event
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        state.tasks = state.tasks.filter(t => t.id !== taskId);
        saveState();
        render();
      });
    }

    // Trigger Edit Mode on Edit Button click
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        enterEditMode(li, taskId);
      });
    }

    // Trigger Edit Mode on Double Click
    if (taskTextSpan) {
      taskTextSpan.addEventListener('dblclick', () => {
        enterEditMode(li, taskId);
      });
    }
  }

  // --- Inline Edit Mode Action ---
  function enterEditMode(li, taskId) {
    if (li.classList.contains('editing')) return;

    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;

    li.classList.add('editing');
    
    const taskLeft = li.querySelector('.task-left');
    const originalText = task.text;

    // Create inline input element
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'edit-input';
    input.value = originalText;
    input.maxLength = 80;

    taskLeft.appendChild(input);
    input.focus();
    input.select();

    let isFinished = false;

    // Helper: Save current edit
    const saveEdit = () => {
      if (isFinished) return;
      
      const newText = input.value.trim();
      
      if (newText === "") {
        // Empty text shake feedback or ignore
        input.classList.add('shake');
        setTimeout(() => input.classList.remove('shake'), 400);
        return;
      }

      isFinished = true;
      task.text = newText;
      saveState();
      li.classList.remove('editing');
      input.remove();
      render();
    };

    // Helper: Cancel current edit
    const cancelEdit = () => {
      if (isFinished) return;
      
      isFinished = true;
      li.classList.remove('editing');
      input.remove();
      render();
    };

    // Keyboard events
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        saveEdit();
      } else if (e.key === 'Escape') {
        cancelEdit();
      }
    });

    // Click outside / Blur events
    input.addEventListener('blur', () => {
      const textVal = input.value.trim();
      if (textVal === "") {
        cancelEdit();
      } else {
        saveEdit();
      }
    });
  }

  // --- Update Counters & Progress Bar ---
  function updateProgress() {
    const total = state.tasks.length;
    const completed = state.tasks.filter(t => t.completed).length;
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

    progressCounter.textContent = `${completed} of ${total} completed`;
    progressBarFill.style.width = `${percentage}%`;
  }

  // --- Dynamic Empty States ---
  function checkEmptyState() {
    const filteredTasksCount = getFilteredTasks().length;
    
    if (filteredTasksCount === 0) {
      emptyState.style.display = 'flex';
      
      const emptyTitle = emptyState.querySelector('.empty-title');
      const emptySubtitle = emptyState.querySelector('.empty-subtitle');
      const emptyIcon = emptyState.querySelector('.empty-icon');

      if (state.filter === 'completed') {
        emptyIcon.setAttribute('data-lucide', 'check-circle-2');
        emptyTitle.textContent = 'No Completed Tasks';
        emptySubtitle.textContent = 'Complete some of your tasks to see them here.';
      } else if (state.filter === 'pending') {
        emptyIcon.setAttribute('data-lucide', 'smile');
        emptyTitle.textContent = 'All Caught Up!';
        emptySubtitle.textContent = "You don't have any pending tasks right now.";
      } else {
        emptyIcon.setAttribute('data-lucide', 'clipboard-list');
        emptyTitle.textContent = 'Your List is Empty';
        emptySubtitle.textContent = 'Create a task above to structure your day.';
      }
      lucide.createIcons();
    } else {
      emptyState.style.display = 'none';
    }
  }

  // --- Input Submission / Add Task ---
  todoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = taskInput.value.trim();
    
    if (text === "") {
      // Empty input visual shake effect
      taskInput.classList.add('shake');
      taskInput.style.borderColor = 'var(--danger-color)';
      taskInput.style.boxShadow = '0 0 0 3px var(--danger-glow)';
      
      setTimeout(() => {
        taskInput.classList.remove('shake');
        taskInput.style.borderColor = '';
        taskInput.style.boxShadow = '';
      }, 500);
      return;
    }

    const newTask = {
      id: Date.now(),
      text: text,
      completed: false
    };

    state.tasks.push(newTask);
    taskInput.value = "";
    saveState();
    render();
  });

  // --- Filters tabs controller ---
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.filter = tab.dataset.filter;
      render();
    });
  });

  // --- Clear Completed Action ---
  clearCompletedBtn.addEventListener('click', () => {
    // Keep pending tasks
    state.tasks = state.tasks.filter(t => !t.completed);
    saveState();
    render();
  });

  // --- Initialize App ---
  loadState();
  applyTheme();
  render();
});
