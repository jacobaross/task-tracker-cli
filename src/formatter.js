const Table = require('cli-table3');
const chalk = require('chalk');

/**
 * Format a date string to be more readable
 * @param {string} dateString - ISO date string from SQLite
 * @returns {string} Formatted date string
 */
function formatDate(dateString) {
  if (!dateString) return 'N/A';

  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  // If today, show time
  if (days === 0) {
    return `Today at ${date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  }

  // If yesterday
  if (days === 1) {
    return 'Yesterday';
  }

  // If within a week
  if (days < 7) {
    return `${days} days ago`;
  }

  // Otherwise show full date
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

/**
 * Get color for priority level
 * @param {number} priority - Priority level (1-5)
 * @returns {Function} Chalk color function
 */
function getPriorityColor(priority) {
  if (priority >= 4) return chalk.red;      // High priority (4-5)
  if (priority === 3) return chalk.yellow;  // Medium priority (3)
  return chalk.green;                       // Low priority (1-2)
}

/**
 * Get priority label with color
 * @param {number} priority - Priority level (1-5)
 * @returns {string} Colored priority label
 */
function formatPriority(priority) {
  const color = getPriorityColor(priority);
  const labels = {
    5: '🔴 Critical',
    4: '🟠 High',
    3: '🟡 Medium',
    2: '🟢 Low',
    1: '🔵 Very Low'
  };
  return color(labels[priority] || `Level ${priority}`);
}

/**
 * Format status with appropriate styling
 * @param {string} status - Task status
 * @returns {string} Formatted status
 */
function formatStatus(status) {
  if (status === 'completed') {
    return chalk.green('✓ Completed');
  }
  return chalk.yellow('○ Pending');
}

/**
 * Format task title based on status
 * @param {string} title - Task title
 * @param {string} status - Task status
 * @returns {string} Formatted title
 */
function formatTitle(title, status) {
  if (status === 'completed') {
    return chalk.gray.strikethrough(title);
  }
  return chalk.bold.white(title);
}

/**
 * Truncate text to specified length
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
function truncate(text, maxLength) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

/**
 * Display tasks in a formatted table
 * @param {Array} tasks - Array of task objects
 * @param {Object} options - Display options
 */
function displayTasksTable(tasks, options = {}) {
  if (!tasks || tasks.length === 0) {
    console.log(chalk.yellow('\n📋 No tasks found.\n'));
    return;
  }

  const showCompleted = options.showCompleted !== false;
  const compact = options.compact || false;

  // Create table with custom styling
  const table = new Table({
    head: [
      chalk.cyan.bold('ID'),
      chalk.cyan.bold('Title'),
      chalk.cyan.bold('Category'),
      chalk.cyan.bold('Priority'),
      chalk.cyan.bold('Status'),
      chalk.cyan.bold('Created')
    ],
    style: {
      head: [],
      border: ['gray']
    },
    colWidths: compact ? [5, 30, 15, 15, 15, 15] : [5, 40, 15, 15, 15, 20],
    wordWrap: true
  });

  // Add rows
  tasks.forEach(task => {
    // Skip completed tasks if option is set
    if (!showCompleted && task.status === 'completed') {
      return;
    }

    const row = [
      chalk.cyan(task.id),
      formatTitle(truncate(task.title, compact ? 28 : 38), task.status),
      task.category ? chalk.blue(truncate(task.category, 13)) : chalk.gray('-'),
      formatPriority(task.priority),
      formatStatus(task.status),
      chalk.gray(formatDate(task.created_at))
    ];

    table.push(row);
  });

  // Display table with header
  const totalTasks = tasks.length;
  const pendingTasks = tasks.filter(t => t.status === 'pending').length;
  const completedTasks = tasks.filter(t => t.status === 'completed').length;

  console.log(chalk.bold.white(`\n📋 Task List`));
  console.log(chalk.gray(`Total: ${totalTasks} | Pending: ${pendingTasks} | Completed: ${completedTasks}\n`));
  console.log(table.toString());
  console.log('');
}

/**
 * Display a single task with all details
 * @param {Object} task - Task object
 */
function displayTaskDetails(task) {
  if (!task) {
    console.log(chalk.yellow('\n📋 Task not found.\n'));
    return;
  }

  console.log(chalk.bold.white('\n═══════════════════════════════════════════'));
  console.log(chalk.cyan.bold('  TASK DETAILS'));
  console.log(chalk.bold.white('═══════════════════════════════════════════\n'));

  console.log(chalk.gray('ID:          ') + chalk.cyan.bold(task.id));
  console.log(chalk.gray('Title:       ') + formatTitle(task.title, task.status));

  if (task.description) {
    console.log(chalk.gray('Description: ') + chalk.white(task.description));
  }

  if (task.category) {
    console.log(chalk.gray('Category:    ') + chalk.blue(task.category));
  }

  console.log(chalk.gray('Priority:    ') + formatPriority(task.priority));
  console.log(chalk.gray('Status:      ') + formatStatus(task.status));
  console.log(chalk.gray('Created:     ') + chalk.white(formatDate(task.created_at)));

  if (task.completed_at) {
    console.log(chalk.gray('Completed:   ') + chalk.green(formatDate(task.completed_at)));
  }

  console.log(chalk.bold.white('\n═══════════════════════════════════════════\n'));
}

/**
 * Display summary statistics
 * @param {Array} tasks - Array of task objects
 */
function displaySummary(tasks) {
  if (!tasks || tasks.length === 0) {
    console.log(chalk.yellow('\n📊 No tasks to summarize.\n'));
    return;
  }

  const total = tasks.length;
  const pending = tasks.filter(t => t.status === 'pending').length;
  const completed = tasks.filter(t => t.status === 'completed').length;
  const highPriority = tasks.filter(t => t.priority >= 4 && t.status === 'pending').length;

  const table = new Table({
    head: [chalk.cyan.bold('Metric'), chalk.cyan.bold('Count')],
    style: {
      head: [],
      border: ['gray']
    }
  });

  table.push(
    [chalk.white('Total Tasks'), chalk.bold(total)],
    [chalk.yellow('Pending Tasks'), chalk.yellow.bold(pending)],
    [chalk.green('Completed Tasks'), chalk.green.bold(completed)],
    [chalk.red('High Priority (Pending)'), chalk.red.bold(highPriority)]
  );

  console.log(chalk.bold.white('\n📊 Task Summary\n'));
  console.log(table.toString());
  console.log('');
}

module.exports = {
  formatDate,
  formatPriority,
  formatStatus,
  formatTitle,
  getPriorityColor,
  truncate,
  displayTasksTable,
  displayTaskDetails,
  displaySummary
};
