// A deliberately tiny model of how a component's hooks are matched to stored
// state by call order. It is not React's code; it only keeps the one idea
// that matters here: a hook has no name, only a position.

export function createToyComponent(renderFn) {
  const slots = []; // persists between renders, like a fiber's hook list
  let cursor = 0;
  const log = [];

  function useToyState(initial, label) {
    const index = cursor;
    cursor += 1;
    const isMount = index >= slots.length;
    if (isMount) slots.push(initial);
    log.push(
      `  hook #${index} (${label}) ${isMount ? 'created with' : 'reads'} ${JSON.stringify(slots[index])}`,
    );
    const set = (value) => {
      slots[index] = value;
    };
    return [slots[index], set];
  }

  return {
    render(props) {
      cursor = 0;
      log.push(`render with ${JSON.stringify(props)}`);
      const output = renderFn(props, useToyState);
      log.push(`  -> ${output}`);
      return output;
    },
    log,
  };
}

// Breaks the rule: the "nickname" hook only runs when showNickname is true.
export function brokenProfile({ showNickname }, useToyState) {
  const [name] = useToyState('Ada', 'name');
  let nickname = '';
  if (showNickname) {
    [nickname] = useToyState('Ace', 'nickname');
  }
  const [city] = useToyState('Pune', 'city');
  return `name=${name} nickname=${nickname || '-'} city=${city}`;
}

export function runToyDemo() {
  const profile = createToyComponent(brokenProfile);
  profile.render({ showNickname: true });
  profile.render({ showNickname: false });
  return profile.log.join('\n');
}
