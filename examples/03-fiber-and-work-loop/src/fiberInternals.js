// WARNING: this file reads React's private internals so you can look at a
// real fiber tree. None of it is public API. Property names and tag numbers
// match react-dom 19.3 and can change in any release. Never do this in an app.

// A few tag numbers from React's source (ReactWorkTags). Not exhaustive.
const TAG_NAMES = {
  0: 'FunctionComponent',
  1: 'ClassComponent',
  3: 'HostRoot',
  5: 'HostComponent',
  6: 'HostText',
  7: 'Fragment',
  10: 'ContextProvider',
  11: 'ForwardRef',
  13: 'SuspenseComponent',
  14: 'MemoComponent',
  15: 'SimpleMemoComponent',
  27: 'HostSingleton',
};

const objectIds = new WeakMap();
let nextObjectId = 1;

// Gives each fiber object a short stable label so you can see when React
// reuses an object and when it swaps to the alternate.
export function objectLabel(fiber) {
  if (!objectIds.has(fiber)) objectIds.set(fiber, `#${nextObjectId++}`);
  return objectIds.get(fiber);
}

export function getFiberRoot(container) {
  const key = Object.keys(container).find((k) =>
    k.startsWith('__reactContainer$'),
  );
  if (!key) throw new Error('No React root found on this container.');
  // The container points at the first HostRoot fiber ever created. Its
  // stateNode is the FiberRoot, whose `current` is the tree on screen now.
  return container[key].stateNode;
}

export function describeFiber(fiber) {
  const tagName = TAG_NAMES[fiber.tag] ?? `tag ${fiber.tag}`;
  let name;
  if (fiber.tag === 3) name = 'root';
  else if (fiber.tag === 6) name = JSON.stringify(fiber.memoizedProps);
  else if (typeof fiber.type === 'string') name = `<${fiber.type}>`;
  else if (typeof fiber.type === 'function') name = fiber.type.name;
  else name = '';
  const key = fiber.key !== null ? ` key=${fiber.key}` : '';
  return `${name}${key}  (${tagName})`;
}

// Prints the tree by following only child, sibling and return pointers.
export function printTree(rootFiber) {
  const lines = [];
  let fiber = rootFiber;
  let depth = 0;
  while (fiber) {
    lines.push(
      `${'  '.repeat(depth)}${describeFiber(fiber)}  obj ${objectLabel(fiber)}`,
    );
    if (fiber.child) {
      fiber = fiber.child;
      depth += 1;
      continue;
    }
    while (fiber && !fiber.sibling) {
      fiber = fiber.return;
      depth -= 1;
      if (fiber === rootFiber || depth < 0) return lines.join('\n');
    }
    if (fiber) fiber = fiber.sibling;
  }
  return lines.join('\n');
}

// Replays the order in which a full render would visit this tree:
// "begin" on the way down, "complete" on the way back up. This mirrors the
// shape of performUnitOfWork/completeUnitOfWork, simplified: real renders
// skip subtrees that have no pending work.
export function traversalOrder(rootFiber) {
  const steps = [];
  let fiber = rootFiber;
  while (fiber) {
    steps.push(`begin     ${describeFiber(fiber)}`);
    if (fiber.child) {
      fiber = fiber.child;
      continue;
    }
    // No child: complete this fiber, then walk up until a sibling exists.
    let node = fiber;
    while (node) {
      steps.push(`complete  ${describeFiber(node)}`);
      if (node === rootFiber) return steps;
      if (node.sibling) {
        fiber = node.sibling;
        break;
      }
      node = node.return;
    }
    if (!node) break;
  }
  return steps;
}
