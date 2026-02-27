const { insertPassword, getPasswords, updatePassword, deletePassword, setMasterPassword, verifyMasterPassword, updateMasterPassword, hasMasterPassword } = require('./db/db');
const inquirer = require('inquirer');
const chalk = require('chalk');
const generator = require('generate-password');
const Table = require('cli-table3');

// Banner
const showBanner = () => {
  console.clear();
  console.log(chalk.blueBright([
    '┌────────────────────────────────┐',
    '│       My Password Manager      │',
    '└────────────────────────────────┘',
  ].join('\n')));
  console.log('');
};

// Table
const showTable = (passwords) => {
  const table = new Table({
    head: [
      chalk.cyan('Id'),
      chalk.cyan('Service'),
      chalk.cyan('Username'),
      chalk.cyan('Password'),
      chalk.cyan('Category'),
      chalk.cyan('CreatedAt'),
      chalk.cyan('UpdatedAt'),
      chalk.cyan('Notes')
    ]
  });

  table.push(...passwords.map(pw => [
    pw.id,
    pw.service,
    pw.credentials.username,
    pw.credentials.password,
    pw.category ?? '-',
    pw.createdAt,
    pw.updatedAt,
    pw.notes ?? '-'
  ]));

  console.log(table.toString());
};

// Init
const init = async () => {
  showBanner();

  if (!hasMasterPassword()) {
    console.log(chalk.yellow('No master password found. Please set one.\n'));

    const { masterPassword } = await inquirer.prompt([
      { type: 'password', name: 'masterPassword', message: 'Set master password:' }
    ]);

    const { confirmPassword } = await inquirer.prompt([
      { type: 'password', name: 'confirmPassword', message: 'Confirm master password:' }
    ]);

    if (masterPassword !== confirmPassword) {
      console.log(chalk.red('Passwords do not match. Exiting.'));
      process.exit(1);
    }

    const result = await setMasterPassword(masterPassword);
    if (result.success) {
      console.log(chalk.green(result.message));
      await main();
    } else {
      console.log(chalk.red(result.message));
      process.exit(1);
    }

  } else {
    const { masterPassword } = await inquirer.prompt([
      { type: 'password', name: 'masterPassword', message: 'Enter master password:' }
    ]);

    const isValid = await verifyMasterPassword(masterPassword);
    if (isValid) {
      console.log(chalk.green('Access granted.\n'));
      await main();
    } else {
      console.log(chalk.red('Incorrect master password. Exiting.'));
      process.exit(1);
    }
  }
};

// Main Menu
const main = async () => {
  showBanner();

  const { action } = await inquirer.prompt([{
    type: 'list',
    name: 'action',
    message: 'What do you want to do?',
    choices: [
      'Insert a password',
      'Get all passwords',
      'Update a password',
      'Delete a password',
      new inquirer.Separator(),
      'Change master password',
      'Exit'
    ]
  }]);

  switch (action) {
    case 'Insert a password':
      await handleInsertPassword();
      break;
    case 'Get all passwords':
      await handleGetPasswords();
      break;
    case 'Update a password':
      await handleUpdatePassword();
      break;
    case 'Delete a password':
      await handleDeletePassword();
      break;
    case 'Change master password':
      await handleChangeMasterPassword();
      break;
    case 'Exit':
      console.log(chalk.blueBright('Goodbye!'));
      process.exit(0);
  }
};

// Handlers
const handleInsertPassword = async () => {
  showBanner();
  console.log(chalk.cyan('[ Insert Password ]\n'));

  const answers = await inquirer.prompt([
    { type: 'input', name: 'service', message: 'Service:',
      validate: (val) => val.trim().length > 0 ? true : 'Service cannot be empty' },
    { type: 'input', name: 'username', message: 'Username:',
      validate: (val) => val.trim().length > 0 ? true : 'Username cannot be empty' },
    { type: 'list', name: 'passwordType', message: 'Password type:', choices: ['Manual', 'Auto-generate'] },
    { type: 'input', name: 'category', message: 'Category (optional):' },
    { type: 'input', name: 'notes', message: 'Notes (optional):' },
  ]);

  let password;

  if (answers.passwordType === 'Manual') {
    const { manualPassword } = await inquirer.prompt([
      { type: 'password', name: 'manualPassword', message: 'Enter password:',
        validate: (val) => val.length >= 6 ? true : 'Minimum 6 characters' }
    ]);
    password = manualPassword;
  } else {
    const { length, options } = await inquirer.prompt([
      { type: 'number', name: 'length', message: 'Password length:', default: 12 },
      { type: 'checkbox', name: 'options', message: 'Include:',
        choices: ['Uppercase', 'Lowercase', 'Numbers', 'Symbols'],
        default: ['Uppercase', 'Lowercase', 'Numbers'] }
    ]);

    password = generator.generate({
      length,
      uppercase: options.includes('Uppercase'),
      lowercase: options.includes('Lowercase'),
      numbers: options.includes('Numbers'),
      symbols: options.includes('Symbols')
    });

    console.log(chalk.yellow(`\nGenerated password: ${chalk.bold(password)}\n`));
  }

  const result = insertPassword(answers.service, answers.username, password, answers.category, answers.notes);

  if (result.success) {
    console.log(chalk.green(`\n${result.message}`));
  } else {
    console.log(chalk.red(`\n${result.message}`));
  }

  await backToMenu();
};

const handleGetPasswords = async () => {
  showBanner();
  console.log(chalk.cyan('[ All Passwords ]\n'));

  const result = getPasswords();

  if (!result.success) {
    console.log(chalk.red(result.message));
  } else if (result.data.length === 0) {
    console.log(chalk.yellow('No passwords found.'));
  } else {
    showTable(result.data);
  }

  await backToMenu();
};

const handleUpdatePassword = async () => {
  showBanner();
  console.log(chalk.cyan('[ Update Password ]\n'));

  const { id, updateType } = await inquirer.prompt([
    { type: 'input', name: 'id', message: 'Enter ID:',
      validate: (val) => val.trim().length > 0 ? true : 'ID cannot be empty' },
    { type: 'list', name: 'updateType', message: 'What to update?',
      choices: ['Service', 'Username', 'Password', 'Category', 'Notes'] }
  ]);

  let updates = {};

  if (updateType === 'Service') {
    const { newService } = await inquirer.prompt([
      { type: 'input', name: 'newService', message: 'New service name:',
        validate: (val) => val.trim().length > 0 ? true : 'Cannot be empty' }
    ]);
    updates.service = newService;

  } else if (updateType === 'Username') {
    const { newUsername } = await inquirer.prompt([
      { type: 'input', name: 'newUsername', message: 'New username:',
        validate: (val) => val.trim().length > 0 ? true : 'Cannot be empty' }
    ]);
    updates.username = newUsername;

  } else if (updateType === 'Password') {
    const { passwordType } = await inquirer.prompt([
      { type: 'list', name: 'passwordType', message: 'Password type:', choices: ['Manual', 'Auto-generate'] }
    ]);

    if (passwordType === 'Manual') {
      const { manualPassword } = await inquirer.prompt([
        { type: 'password', name: 'manualPassword', message: 'New password:',
          validate: (val) => val.length >= 6 ? true : 'Minimum 6 characters' }
      ]);
      updates.password = manualPassword;
    } else {
      const { length, options } = await inquirer.prompt([
        { type: 'number', name: 'length', message: 'Password length:', default: 12 },
        { type: 'checkbox', name: 'options', message: 'Include:',
          choices: ['Uppercase', 'Lowercase', 'Numbers', 'Symbols'],
          default: ['Uppercase', 'Lowercase', 'Numbers'] }
      ]);

      updates.password = generator.generate({
        length,
        uppercase: options.includes('Uppercase'),
        lowercase: options.includes('Lowercase'),
        numbers: options.includes('Numbers'),
        symbols: options.includes('Symbols')
      });

      console.log(chalk.yellow(`\nGenerated password: ${chalk.bold(updates.password)}\n`));
    }

  } else if (updateType === 'Category') {
    const { newCategory } = await inquirer.prompt([
      { type: 'input', name: 'newCategory', message: 'New category:' }
    ]);
    updates.category = newCategory;

  } else if (updateType === 'Notes') {
    const { newNotes } = await inquirer.prompt([
      { type: 'input', name: 'newNotes', message: 'New notes:' }
    ]);
    updates.notes = newNotes;
  }

  const result = updatePassword(id, updates);

  if (result.success) {
    console.log(chalk.green(`\n${result.message}`));
  } else {
    console.log(chalk.red(`\n${result.message}`));
  }

  await backToMenu();
};

const handleDeletePassword = async () => {
  showBanner();
  console.log(chalk.cyan('[ Delete Password ]\n'));

  const { id, confirm, confirmAgain } = await inquirer.prompt([
    { type: 'input', name: 'id', message: 'Enter ID:',
      validate: (val) => val.trim().length > 0 ? true : 'ID cannot be empty' },
    { type: 'confirm', name: 'confirm', message: 'Are you sure?', default: false },
    { type: 'confirm', name: 'confirmAgain', message: 'Really sure?', default: false,
      when: (ans) => ans.confirm }
  ]);

  if (confirm && confirmAgain) {
    const result = deletePassword(id);
    if (result.success) {
      console.log(chalk.green(`\n${result.message}`));
    } else {
      console.log(chalk.red(`\n${result.message}`));
    }
  } else {
    console.log(chalk.yellow('\nDelete cancelled.'));
  }

  await backToMenu();
};

const handleChangeMasterPassword = async () => {
  showBanner();
  console.log(chalk.cyan('[ Change Master Password ]\n'));

  const { oldPassword, newPassword, confirmPassword } = await inquirer.prompt([
    { type: 'password', name: 'oldPassword', message: 'Current master password:' },
    { type: 'password', name: 'newPassword', message: 'New master password:',
      validate: (val) => val.length >= 6 ? true : 'Minimum 6 characters' },
    { type: 'password', name: 'confirmPassword', message: 'Confirm new master password:' }
  ]);

  if (newPassword !== confirmPassword) {
    console.log(chalk.red('\nPasswords do not match.'));
    await backToMenu();
    return;
  }

  const result = await updateMasterPassword(oldPassword, newPassword);
  if (result.success) {
    console.log(chalk.green(`\n${result.message}`));
  } else {
    console.log(chalk.red(`\n${result.message}`));
  }

  await backToMenu();
};

// Back to menu
const backToMenu = async () => {
  const { back } = await inquirer.prompt([
    { type: 'confirm', name: 'back', message: 'Back to menu?', default: true }
  ]);

  if (back) {
    await main();
  } else {
    console.log(chalk.blueBright('Goodbye!'));
    process.exit(0);
  }
};

// Run
init().catch((err) => {
  console.error(chalk.red('Error:'), err.message);
  process.exit(1);
});