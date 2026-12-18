// Reading a member of a value the client did not make (a request, a message
// from a worker) without consulting its prototype chain: a polluted
// `Object.prototype.options` or `Array.prototype[0]` must not become part of a
// request, and a message must not be believed for members it does not have.

/** The member `key` of `target` when `target` has it as its own (a data member's value, or what its getter returns); `undefined` otherwise. May throw what a getter or a proxy throws. */
export function ownMember(target: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(target, key);
  if (descriptor === undefined) return undefined;
  if (descriptor.get !== undefined) return Reflect.apply(descriptor.get, target, []);
  return descriptor.value;
}

/** Whether `target` has `key` as its own member. May throw what a proxy throws. */
export function hasOwnMember(target: object, key: string): boolean {
  return Object.getOwnPropertyDescriptor(target, key) !== undefined;
}
