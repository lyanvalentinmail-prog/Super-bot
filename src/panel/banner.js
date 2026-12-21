'use strict';

const chalk = require('chalk');
const { VERSION } = require('../menu');

/** Banner principal estilo DenjiBot (cadenas, sierras 🪚). */
function printBanner() {
  const red = chalk.red.bold;
  const dark = chalk.redBright;
  console.log('');
  console.log(red('  ███████╗██╗   ██╗██████╗ ███████╗██████╗ '));
  console.log(red('  ██╔════╝██║   ██║██╔══██╗██╔════╝██╔══██╗'));
  console.log(dark('  ███████╗██║   ██║██████╔╝█████╗  ██████╔╝'));
  console.log(dark('  ╚════██║██║   ██║██╔═══╝ ██╔══╝  ██╔══██╗'));
  console.log(red('  ███████║╚██████╔╝██║     ███████╗██║  ██║'));
  console.log(red('  ╚══════╝ ╚═════╝ ╚═╝     ╚══════╝╚═╝  ╚═╝'));
  console.log('');
  console.log('   ' + chalk.bgRed.black.bold('  🪚  Ｂ Ｏ Ｔ  🪚  ') + chalk.gray(`  v${VERSION}`));
  console.log(chalk.gray('   WhatsApp Bot para Termux · Baileys · Sin marca de agua'));
  console.log(chalk.red('   ═══════════════════════════════════════════'));
}

module.exports = { printBanner };
