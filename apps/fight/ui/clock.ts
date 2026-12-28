// The first import of the program, before React. React's clock is a message channel that it never closes, and an open one keeps the
// whole program in memory after a new start in place. So the ones that are made while the program loads are noted here.
const Real = globalThis.MessageChannel,
  mine: MessageChannel[] = [];
if (Real)
  globalThis.MessageChannel = class extends Real {
    constructor() {
      super();
      mine.push(this);
    }
  };
/** Everything is loaded: whoever makes a channel from here on has it to themselves. */
export const wound = (): void => {
  if (Real) globalThis.MessageChannel = Real;
};
/** The last picture of this program is down: its clock stops. */
export const stopClock = (): void => {
  for (const c of mine.splice(0)) {
    c.port1.onmessage = null;
    c.port1.close();
    c.port2.close();
  }
};
