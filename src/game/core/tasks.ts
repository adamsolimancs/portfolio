/** Longest stretch of loading work, in milliseconds, before the page gets a turn. */
const SLICE = 8;

/** Unlike `setTimeout`, a message does not have to wait 4 ms. */
const nextTask = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

let sliceStart = 0;

/** Lets the page paint and react to input, if loading has kept it busy for a while. Call it often. */
export const breathe = async () => {
  if (performance.now() - sliceStart < SLICE) return;
  await nextTask();
  sliceStart = performance.now();
};
