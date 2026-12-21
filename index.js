'use strict';

/**
 * Super Bot — entrada principal.
 * `npm start` abre el panel de control de la terminal (estilo DenjiBot).
 * Para iniciar solo el bot sin panel: npm run bot
 */

require('./src/panel/panel').start().catch((err) => {
  console.error('Error fatal en el panel:', err);
  process.exit(1);
});
