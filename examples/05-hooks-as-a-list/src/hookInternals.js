// WARNING: reads React's private internals. Field names match react-dom 19.3
// and can change in any release. Never rely on this in an app.

// Returns the HostRoot fiber of the tree that is on screen now.
function currentRootFiber(container) {
  const key = Object.keys(container).find((k) =>
    k.startsWith('__reactContainer$'),
  );
  if (!key) throw new Error('No React root found on this container.');
  // container[key] is the first HostRoot fiber ever created; its stateNode is
  // the FiberRoot, and FiberRoot.current is the committed tree.
  return container[key].stateNode.current;
}

// Depth-first search of the committed tree for the first fiber of `component`.
function findComponentFiber(rootFiber, component) {
  const stack = [rootFiber.child];
  while (stack.length) {
    const fiber = stack.pop();
    if (!fiber) continue;
    if (fiber.type === component) return fiber;
    stack.push(fiber.sibling, fiber.child);
  }
  throw new Error(`No ${component.name} fiber found.`);
}

function describeHook(state) {
  if (state && typeof state === 'object') {
    if ('create' in state && 'deps' in state) {
      return `effect object, deps=${JSON.stringify(state.deps)}`;
    }
    if (Array.isArray(state) && state.length === 2 && Array.isArray(state[1])) {
      return `[value, deps] = [${JSON.stringify(state[0])}, ${JSON.stringify(state[1])}]`;
    }
    if ('current' in state && Object.keys(state).length === 1) {
      return `ref object { current: ${JSON.stringify(state.current)} }`;
    }
  }
  return `value ${JSON.stringify(state)}`;
}

export function readHookList(container, component) {
  const fiber = findComponentFiber(currentRootFiber(container), component);
  const lines = [`${component.name} fiber`, '  memoizedState ->'];
  let hook = fiber.memoizedState;
  let index = 0;
  while (hook) {
    lines.push(`    hook #${index}: ${describeHook(hook.memoizedState)}`);
    hook = hook.next;
    index += 1;
  }
  lines.push('    null (end of list)');
  return lines.join('\n');
}
