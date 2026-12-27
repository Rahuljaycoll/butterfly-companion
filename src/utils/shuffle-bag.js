export function createShuffleBag(length) {
  let bag = [];
  let last = -1;

  function refill() {
    bag = [];
    for (let i = 0; i < length; i++) bag.push(i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }

    if (bag.length > 1 && bag[bag.length - 1] === last) {
      const tmp = bag[0];
      bag[0] = bag[bag.length - 1];
      bag[bag.length - 1] = tmp;
    }
  }

  return {
    next() {
      if (length <= 0) return 0;
      if (length === 1) return 0;
      if (bag.length === 0) refill();
      last = bag.pop();
      return last;
    },
    get remaining() {
      return bag.length;
    },
    reset() {
      bag = [];
      last = -1;
    }
  };
}
