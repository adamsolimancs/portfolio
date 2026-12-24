type Disposable = { dispose: () => void };

/** Remembers GPU resources so one call frees them all. */
export const createBin = () => {
  const items: Disposable[] = [];
  return {
    add<T extends Disposable>(item: T): T {
      items.push(item);
      return item;
    },
    dispose() {
      items.forEach((item) => item.dispose());
      items.length = 0;
    },
  };
};

export type Bin = ReturnType<typeof createBin>;
