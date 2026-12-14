export type Transition<S extends string, C extends string> = {
  readonly from: S | null;
  readonly command: C;
  readonly to: S;
};

export type StateMachineDefinition<S extends string, C extends string> = {
  readonly name: string;
  readonly states: readonly S[];
  readonly commands: readonly C[];
  readonly transitions: readonly Transition<S, C>[];
};

export type StateMachine<
  S extends string,
  C extends string,
> = StateMachineDefinition<S, C> & {
  isState(value: unknown): value is S;
  allowedFrom(command: C): S[];
  targetsOf(from: string | null, command: C): S[];
  targetOf(from: string | null, command: C): S | null;
  canTransition(from: string | null, command: C, to?: string): boolean;
  requireTargetOf(from: string | null, command: C): S;
  requireTransition(from: string | null, command: C, to: S): S;
  commandsFrom(from: string | null): C[];
  creationStates(): S[];
  statePairs(): [S, S][];
  terminalStates(): S[];
};

export class IllegalTransitionError extends Error {
  readonly machine: string;
  readonly from: string | null;
  readonly command: string;
  readonly to: string | null;

  constructor(
    machine: string,
    from: string | null,
    command: string,
    to: string | null,
  ) {
    super(
      `Illegal ${machine} transition: ${command} from ${from ?? "(no state)"}` +
        (to ? ` to ${to}` : ""),
    );
    this.name = "IllegalTransitionError";
    this.machine = machine;
    this.from = from;
    this.command = command;
    this.to = to;
  }
}

export function defineStateMachine<
  const S extends string,
  const C extends string,
>(definition: StateMachineDefinition<S, C>): StateMachine<S, C> {
  const { name, states, commands, transitions } = definition;
  const stateSet = new Set<string>(states);
  const commandSet = new Set<string>(commands);

  if (stateSet.size !== states.length) {
    throw new Error(`${name}: duplicate state`);
  }
  if (commandSet.size !== commands.length) {
    throw new Error(`${name}: duplicate command`);
  }
  const seen = new Set<string>();
  for (const { from, command, to } of transitions) {
    if (from !== null && !stateSet.has(from)) {
      throw new Error(`${name}: unknown state ${from}`);
    }
    if (!stateSet.has(to)) throw new Error(`${name}: unknown state ${to}`);
    if (!commandSet.has(command)) {
      throw new Error(`${name}: unknown command ${command}`);
    }
    const key = `${from ?? ""}|${command}|${to}`;
    if (seen.has(key)) {
      throw new Error(`${name}: duplicate transition ${key}`);
    }
    seen.add(key);
  }
  for (const command of commands) {
    if (!transitions.some((transition) => transition.command === command)) {
      throw new Error(`${name}: command ${command} has no transition`);
    }
  }
  const reachable = new Set<string>();
  const frontier: string[] = [];
  for (const { from, to } of transitions) {
    if (from === null && !reachable.has(to)) {
      reachable.add(to);
      frontier.push(to);
    }
  }
  while (frontier.length > 0) {
    const current = frontier.pop();
    for (const { from, to } of transitions) {
      if (from === current && !reachable.has(to)) {
        reachable.add(to);
        frontier.push(to);
      }
    }
  }
  for (const state of states) {
    if (!reachable.has(state)) {
      throw new Error(`${name}: state ${state} is unreachable`);
    }
  }

  const isState = (value: unknown): value is S =>
    typeof value === "string" && stateSet.has(value);

  const targetsOf = (from: string | null, command: C): S[] => {
    const targets: S[] = [];
    for (const transition of transitions) {
      if (
        transition.command === command &&
        transition.from === from &&
        !targets.includes(transition.to)
      ) {
        targets.push(transition.to);
      }
    }
    return targets;
  };

  const targetOf = (from: string | null, command: C): S | null => {
    const targets = targetsOf(from, command);
    if (targets.length > 1) {
      throw new Error(
        `${name}: ${command} from ${from ?? "(no state)"} has several targets; name the one computed`,
      );
    }
    return targets[0] ?? null;
  };

  const canTransition = (
    from: string | null,
    command: C,
    to?: string,
  ): boolean => {
    const targets = targetsOf(from, command);
    if (to === undefined) return targets.length > 0;
    return targets.some((target) => target === to);
  };

  return {
    name,
    states,
    commands,
    transitions,
    isState,
    allowedFrom(command) {
      const from: S[] = [];
      for (const transition of transitions) {
        if (
          transition.command === command &&
          transition.from !== null &&
          !from.includes(transition.from)
        ) {
          from.push(transition.from);
        }
      }
      return from;
    },
    targetsOf,
    targetOf,
    canTransition,
    requireTargetOf(from, command) {
      const target = targetOf(from, command);
      if (target === null) {
        throw new IllegalTransitionError(name, from, command, null);
      }
      return target;
    },
    requireTransition(from, command, to) {
      if (!canTransition(from, command, to)) {
        throw new IllegalTransitionError(name, from, command, to);
      }
      return to;
    },
    commandsFrom(from) {
      return commands.filter((command) =>
        transitions.some(
          (transition) =>
            transition.command === command && transition.from === from,
        ),
      );
    },
    creationStates() {
      const created: S[] = [];
      for (const { from, to } of transitions) {
        if (from === null && !created.includes(to)) created.push(to);
      }
      return created;
    },
    statePairs() {
      const keys = new Set<string>();
      const pairs: [S, S][] = [];
      for (const { from, to } of transitions) {
        if (from === null || from === to) continue;
        const key = `${from}>${to}`;
        if (keys.has(key)) continue;
        keys.add(key);
        pairs.push([from, to]);
      }
      return pairs;
    },
    terminalStates() {
      return states.filter(
        (state) =>
          !transitions.some(
            (transition) =>
              transition.from === state && transition.to !== state,
          ),
      );
    },
  };
}
