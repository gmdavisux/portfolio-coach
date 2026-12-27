/**
 * Anonymous usage counts for the hosted app, via GoatCounter.
 * No cookies, no stored IP addresses, no answers or copy, ever.
 * Runs only on usersimple.com, so forks and local runs send nothing,
 * and respects Do Not Track. Set the site code from the GoatCounter
 * account to turn counting on; empty means off.
 */
export const GOATCOUNTER_CODE = '';

type GoatCounter = { count: (opts: { path: string; event: boolean }) => void };

const queue: string[] = [];
let ready = false;

export function statsEnabled(hostname: string, doNotTrack: string | null, code = GOATCOUNTER_CODE): boolean {
  return !!code && hostname === 'usersimple.com' && doNotTrack !== '1';
}

export function initStats(): void {
  if (!statsEnabled(location.hostname, navigator.doNotTrack)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  s.onload = () => {
    ready = true;
    for (const name of queue.splice(0)) send(name);
  };
  document.head.appendChild(s);
}

function send(name: string): void {
  const gc = (window as unknown as { goatcounter?: GoatCounter }).goatcounter;
  gc?.count({ path: name, event: true });
}

/** Count one anonymous event, e.g. countEvent('page-drafted'). */
export function countEvent(name: string): void {
  if (!statsEnabled(location.hostname, navigator.doNotTrack)) return;
  if (ready) send(name);
  else queue.push(name);
}
