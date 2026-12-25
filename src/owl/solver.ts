import { report, resolve, type Method } from './resolve.ts';
/** Works out wing layers away from the page's own thread, so nothing stutters while it does. */
self.onmessage = (e: MessageEvent<{ method: Method; i: number; steps: number }>) => { const { method, i, steps } = e.data, S = resolve(i / steps, method, false).S, hit = report(S).hit; (self as unknown as Worker).postMessage({ key: method + i, h: S.h, r: S.r, hit }, [S.h.buffer, S.r.buffer, hit.buffer]); };
