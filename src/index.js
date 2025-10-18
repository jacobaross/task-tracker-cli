#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const { initDatabase, getDatabase, closeDatabase } = require('./database');

const program = new Command();

program
  .name('task')
  .description('A CLI task management application')
  .version('1.0.0');

/**
 * Add a new task
 */
program
  .command('add <title>')
  .description('Add a new task')
  .option('-d, --description <description>', '[optional] Task description')
  .option('-c, --category <category>', '[optional] Task category')
  .option('-p, --priority <priority>', '[optional] Task priority (1-5, default: 3)', '3')
  .addHelpText('after', `

Examples:
  $ task add "Buy groceries"
  $ task add "Finish report" -d "Complete Q4 sales report" -p 5
  $ task add "Call dentist" -c "Personal" -p 2
  $ task add "Deploy app" -d "Deploy to production" -c "Work" -p 4
`)
  .action(async (title, options) => {
    try {

      await initDatabase();
      const db = getDatabase();

      const priority = parseInt(options.priority);
      if (isNaN(priority) || priority < 1 || priority > 5) {
        console.error(chalk.red('Error: Priority must be a number between 1 and 5'));
        await closeDatabase();
        process.exit(1);
      }

      const sql = `INSERT INTO tasks (title, description, category, priority) VALUES (?, ?, ?, ?)`;

      db.run(sql, [title, options.description || null, options.category || null, priority], function(err) {
        if (err) {
          console.error(chalk.red('Error adding task:'), err.message);
        } else {
          console.log(chalk.green(`✓ Task added successfully with ID: ${this.lastID}`));
        }
        closeDatabase();
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error.message);
      process.exit(1);
    }
  });

/**
 * List all tasks
 */
program
  .command('list')
  .description('List all tasks')
  .option('-s, --status <status>', '[optional] Filter by status (pending/completed)')
  .option('-c, --category <category>', '[optional] Filter by category')
  .option('-C, --compact', '[optional] Show compact view (ID and title only)')
  .addHelpText('after', `

Examples:
  $ task list
  $ task list -s pending
  $ task list -s completed
  $ task list -c Work
  $ task list -s pending -c Personal
  $ task list --compact
  $ task list -C -s pending
`)
  .action(async (options) => {
    try {
      await initDatabase();
      const db = getDatabase();

      let sql = 'SELECT * FROM tasks WHERE 1=1';
      const params = [];

      if (options.status) {
        if (options.status !== 'pending' && options.status !== 'completed') {
          console.error(chalk.red('Error: Status must be either "pending" or "completed"'));
          await closeDatabase();
          process.exit(1);
        }
        sql += ' AND status = ?';
        params.push(options.status);
      }

      if (options.category) {
        sql += ' AND category = ?';
        params.push(options.category);
      }

      // For compact view, we want to group by status, so order by status first, then priority
      if (options.compact) {
        sql += ' ORDER BY status ASC, priority DESC, created_at DESC';
      } else {
        sql += ' ORDER BY priority DESC, created_at DESC';
      }

      db.all(sql, params, async (err, rows) => {
        if (err) {
          console.error(chalk.red('Error listing tasks:'), err.message);
        } else {
          if (rows.length === 0) {
            console.log(chalk.yellow('No tasks found.'));
          } else {
            if (options.compact) {
              // Compact view: group by status and show minimal format
              const pendingTasks = rows.filter(task => task.status === 'pending');
              const completedTasks = rows.filter(task => task.status === 'completed');

              console.log(''); // blank line for spacing

              if (pendingTasks.length > 0) {
                console.log(chalk.bold.yellow('Pending:'));
                pendingTasks.forEach(task => {
                  console.log(chalk.yellow('  - ') + chalk.cyan(`[${task.id}] `) + task.title);
                });
              }

              if (completedTasks.length > 0) {
                if (pendingTasks.length > 0) console.log(''); // spacing between groups
                console.log(chalk.bold.green('Completed:'));
                completedTasks.forEach(task => {
                  console.log(chalk.green('  ✓ ') + chalk.cyan(`[${task.id}] `) + chalk.gray(task.title));
                });
              }

              console.log(''); // blank line for spacing
            } else {
              // Default detailed view
              console.log(chalk.bold(`\nFound ${rows.length} task(s):\n`));
              rows.forEach(task => {
                const statusColor = task.status === 'completed' ? chalk.green : chalk.yellow;
                const priorityColor = task.priority >= 4 ? chalk.red : task.priority >= 3 ? chalk.yellow : chalk.blue;

                console.log(chalk.cyan(`ID: ${task.id}`));
                console.log(`Title: ${chalk.bold(task.title)}`);
                if (task.description) console.log(`Description: ${task.description}`);
                if (task.category) console.log(`Category: ${task.category}`);
                console.log(`Priority: ${priorityColor(task.priority)}`);
                console.log(`Status: ${statusColor(task.status)}`);
                console.log(`Created: ${task.created_at}`);
                if (task.completed_at) console.log(`Completed: ${task.completed_at}`);
                console.log(chalk.gray('─'.repeat(50)));
              });
            }
          }
        }
        await closeDatabase();
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error.message);
      process.exit(1);
    }
  });

/**
 * Mark a task as complete
 */
program
  .command('complete <id>')
  .description('Mark a task as completed')
  .addHelpText('after', `

Arguments:
  id                Task ID (required)

Examples:
  $ task complete 1
  $ task complete 42
`)
  .action(async (id) => {
    try {
      await initDatabase();
      const db = getDatabase();

      const taskId = parseInt(id);
      if (isNaN(taskId)) {
        console.error(chalk.red('Error: Task ID must be a number'));
        await closeDatabase();
        process.exit(1);
      }

      const sql = `UPDATE tasks SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?`;

      db.run(sql, [taskId], function(err) {
        if (err) {
          console.error(chalk.red('Error completing task:'), err.message);
        } else if (this.changes === 0) {
          console.log(chalk.yellow(`No task found with ID: ${taskId}`));
        } else {
          console.log(chalk.green(`✓ Task ${taskId} marked as completed`));
        }
        closeDatabase();
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error.message);
      process.exit(1);
    }
  });

/**
 * Update a task
 */
program
  .command('update <id>')
  .description('Update an existing task')
  .option('-t, --title <title>', '[optional] New task title')
  .option('-d, --description <description>', '[optional] New task description')
  .option('-c, --category <category>', '[optional] New task category')
  .option('-p, --priority <priority>', '[optional] New task priority (1-5)')
  .option('-s, --status <status>', '[optional] New task status (pending/completed)')
  .addHelpText('after', `

Arguments:
  id                Task ID (required)

Examples:
  $ task update 1 -t "Updated title"
  $ task update 2 -d "New description" -p 4
  $ task update 3 -c "Work" -s completed
  $ task update 5 -t "Buy milk" -d "From the store" -c "Shopping" -p 2
`)
  .action(async (id, options) => {
    try {
      await initDatabase();
      const db = getDatabase();

      const taskId = parseInt(id);
      if (isNaN(taskId)) {
        console.error(chalk.red('Error: Task ID must be a number'));
        await closeDatabase();
        process.exit(1);
      }

      // Check if task exists first
      db.get('SELECT * FROM tasks WHERE id = ?', [taskId], async (err, task) => {
        if (err) {
          console.error(chalk.red('Error checking task:'), err.message);
          await closeDatabase();
          process.exit(1);
        }

        if (!task) {
          console.log(chalk.yellow(`No task found with ID: ${taskId}`));
          await closeDatabase();
          process.exit(1);
        }

        // Build update query dynamically based on provided options
        const updates = [];
        const params = [];

        if (options.title !== undefined) {
          updates.push('title = ?');
          params.push(options.title);
        }

        if (options.description !== undefined) {
          updates.push('description = ?');
          params.push(options.description);
        }

        if (options.category !== undefined) {
          updates.push('category = ?');
          params.push(options.category);
        }

        if (options.priority !== undefined) {
          const priority = parseInt(options.priority);
          if (isNaN(priority) || priority < 1 || priority > 5) {
            console.error(chalk.red('Error: Priority must be a number between 1 and 5'));
            await closeDatabase();
            process.exit(1);
          }
          updates.push('priority = ?');
          params.push(priority);
        }

        if (options.status !== undefined) {
          if (options.status !== 'pending' && options.status !== 'completed') {
            console.error(chalk.red('Error: Status must be either "pending" or "completed"'));
            await closeDatabase();
            process.exit(1);
          }
          updates.push('status = ?');
          params.push(options.status);

          // If marking as completed, update completed_at timestamp
          if (options.status === 'completed') {
            updates.push('completed_at = CURRENT_TIMESTAMP');
          } else if (options.status === 'pending') {
            // If marking as pending, clear completed_at
            updates.push('completed_at = NULL');
          }
        }

        // Check if any updates were provided
        if (updates.length === 0) {
          console.log(chalk.yellow('No updates provided. Use --title, --description, --category, --priority, or --status'));
          await closeDatabase();
          return;
        }

        // Add task ID to params for WHERE clause
        params.push(taskId);

        const sql = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`;

        db.run(sql, params, function(err) {
          if (err) {
            console.error(chalk.red('Error updating task:'), err.message);
          } else {
            console.log(chalk.green(`✓ Task ${taskId} updated successfully`));

            // Show what was updated
            const updatedFields = [];
            if (options.title !== undefined) updatedFields.push('title');
            if (options.description !== undefined) updatedFields.push('description');
            if (options.category !== undefined) updatedFields.push('category');
            if (options.priority !== undefined) updatedFields.push('priority');
            if (options.status !== undefined) updatedFields.push('status');

            console.log(chalk.gray(`Updated fields: ${updatedFields.join(', ')}`));
          }
          closeDatabase();
        });
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error.message);
      process.exit(1);
    }
  });

/**
 * Delete a task
 */
program
  .command('delete <id>')
  .description('Delete a task')
  .addHelpText('after', `

Arguments:
  id                Task ID (required)

Examples:
  $ task delete 1
  $ task delete 99
`)
  .action(async (id) => {
    try {
      await initDatabase();
      const db = getDatabase();

      const taskId = parseInt(id);
      if (isNaN(taskId)) {
        console.error(chalk.red('Error: Task ID must be a number'));
        await closeDatabase();
        process.exit(1);
      }

      const sql = `DELETE FROM tasks WHERE id = ?`;

      db.run(sql, [taskId], function(err) {
        if (err) {
          console.error(chalk.red('Error deleting task:'), err.message);
        } else if (this.changes === 0) {
          console.log(chalk.yellow(`No task found with ID: ${taskId}`));
        } else {
          console.log(chalk.green(`✓ Task ${taskId} deleted successfully`));
        }
        closeDatabase();
      });
    } catch (error) {
      console.error(chalk.red('Error:'), error.message);
      process.exit(1);
    }
  });

// Parse command line arguments
program.parse(process.argv);

// If no command provided, show help
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
