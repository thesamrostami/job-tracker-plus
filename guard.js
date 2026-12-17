// Runs before LinkedIn's own scripts. While you type inside a Job Tracker+ panel, this stops
// LinkedIn's keyboard shortcuts from seeing (and swallowing) those keys. Because that also hides the
// keys from the panel itself, key presses are handed to the panel as a "jtp-key" event.
(() => {
  const HOSTS = ['jtp-host', 'jtp-panel-host'];
  const inPanel = (e) => e.composedPath().some((n) => n && HOSTS.includes(n.id));
  const guard = (e) => {
    if (!inPanel(e)) return;
    e.stopImmediatePropagation();
    if (e.type === 'keydown') {
      window.dispatchEvent(new CustomEvent('jtp-key', { detail: { key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey } }));
    }
  };
  ['keydown', 'keyup', 'keypress', 'beforeinput'].forEach((t) => window.addEventListener(t, guard, true));
})();
