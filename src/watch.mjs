import { watch } from 'node:fs';
import { itemKind } from './pass.mjs';

export function createPassWatcher(reload) {
  let current;
  let watcher;
  let timer;

  function close() {
    clearTimeout(timer);
    watcher?.close();
    watcher = undefined;
    current = undefined;
  }

  return {
    set(pass) {
      if (watcher && current?.id === pass?.id) return;
      close();
      if (!pass) return;
      current = pass;
      try {
        watcher = watch(pass.path, { recursive: true }, (_event, name) => {
          const parts = name?.replaceAll('\\', '/').split('/');
          if (parts && parts[0].toLowerCase() !== 'assets' && (parts.length !== 1 || !itemKind(parts[0]))) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            if (current === pass) reload(pass.id);
          }, 300);
        });
        watcher.on('error', error => {
          if (current === pass) close();
          console.error('Could not watch ' + pass.path + ':', error.message);
        });
      } catch (error) {
        close();
        if (error.code !== 'ENOENT') console.error('Could not watch ' + pass.path + ':', error.message);
      }
    },
    close,
  };
}
