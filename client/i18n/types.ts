/**
 * Shape of a translation that must mirror the English resource key for key.
 * English (`en`) is the source of truth; French and Korean are checked against it.
 */
export type Translation<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : Translation<T[K]>;
};
