// Blog automático: repaso cada hora (minuto 20) y botón «Revisar ahora» en la página «Escuchar artículo».
import cron from 'node-cron';
import { config } from '../config.js';
import { settings } from './rules.js';
import { tick, state, readLog } from './worker.js';

/** Lo que enseña el panel. */
export async function autoStatus() {
  return { cfg: settings(), state, log: (await readLog()).slice(-8).reverse(), dryRun: config.dryRun };
}

export function mountBlogAuto(app, auth) {
  app.post('/audio-blog/auto', auth, (_req, res) => {
    tick({ force: true }).catch((e) => console.error('Blog automático:', e.message));
    setTimeout(() => res.redirect('/audio-blog'), 1200);
  });
  cron.schedule(process.env.BLOG_AUTO_CRON || '20 * * * *', () => tick().catch((e) => console.error('Blog automático:', e.message)), { timezone: config.timezone });
}
